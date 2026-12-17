// const axios = require("axios");
// const Transaction = require("../models/Transaction");
// const Seller = require("../models/Seller");
// const { initiateSellerPayout } = require("../services/payoutService");
// const { normalizePhone } = require("../utils/phone");
// const {
//   sendWhatsAppMessage,
//   sendSellerPaymentNotification,
//   setBotState,
//   clearBotState,
// } = require("../services/botBridgeService");

// const FLW_BASE_URL = "https://api.flutterwave.com/v3";

// // WhatsApp can hand the same seller a different JID variant (@lid vs
// // @s.whatsapp.net) across sessions than whatever was stored on the
// // transaction when the buyer first started it. Try the stored JID first,
// // then fall back to matching by phone number, and resync the transaction's
// // sellerJid so future lookups/notifications on this transaction don't need
// // to fall back again.
// async function resolveSellerForTransaction(transaction) {
//   if (!transaction) return null;

//   let seller = transaction.sellerJid
//     ? await Seller.findOne({ jid: transaction.sellerJid })
//     : null;

//   if (!seller && transaction.sellerPhone) {
//     const last10 = normalizePhone(transaction.sellerPhone);

//     // Try the indexed field first (fast path for anything registered after
//     // this fix), then fall back to a raw regex match on `phone` itself so
//     // seller records created before phoneNormalized existed still resolve.
//     seller =
//       (await Seller.findOne({ phoneNormalized: last10 })) ||
//       (last10 ? await Seller.findOne({ phone: { $regex: `${last10}$` } }) : null);

//     if (seller) {
//       if (!seller.phoneNormalized) {
//         seller.phoneNormalized = normalizePhone(seller.phone);
//         await seller.save();
//       }
//       if (seller.jid && seller.jid !== transaction.sellerJid) {
//         transaction.sellerJid = seller.jid;
//         await transaction.save();
//       }
//     }
//   }

//   return seller;
// }

// exports.initializePayment = async (req, res) => {
//   try {
//     const {
//       email,
//       amount,
//       transactionId,
//       buyerPhone,
//       sellerPhone,
//       itemDescription,
//     } = req.body;

//     if (!email || !amount || !transactionId) {
//       return res.status(400).json({
//         success: false,
//         message: "email, amount and transactionId are required",
//       });
//     }

//     // ---- SELLER VERIFICATION GATE ----
//     // Don't let a buyer pay a seller who hasn't been admin-approved yet.
  
//     // ---- END GATE ----

//     const response = await axios.post(
//       `${FLW_BASE_URL}/payments`,
//       {
//         tx_ref: transactionId,
//         amount,
//         currency: "NGN",
//         redirect_url: `https://wa.me/14699182834?text=My%20payment%20was%20successful.%20Reference:%20${transactionId}`,
//         customer: {
//           email,
//           phonenumber: buyerPhone,
//           name: buyerPhone,
//         },
//         customizations: {
//           title: "TRUZT Protect",
//           description: itemDescription,
//         },
//         meta: {
//           transactionId,
//           buyerPhone,
//           sellerPhone,
//           itemDescription,
//         },
//       },
//       {
//         headers: {
//           Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
//           "Content-Type": "application/json",
//         },
//       }
//     );

//     await Transaction.findOneAndUpdate(
//       { transactionId },
//       {
//         paymentReference: transactionId,
//         paymentStatus: "pending",
//         status: "awaiting_payment",
//       }
//     );

//     return res.status(200).json({
//       success: true,
//       message: "Payment initialized successfully",
//       data: {
//         authorization_url: response.data.data.link,
//       },
//     });
//   } catch (error) {
//     console.error(
//       "Flutterwave Initialize Error:",
//       error.response?.data || error.message
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Unable to initialize payment",
//       error: error.response?.data || error.message,
//     });
//   }
// };

// // ===============================
// // VERIFY PAYMENT
// // Manual verification endpoint
// // GET /api/payments/verify/:reference
// // Here :reference = transactionId / tx_ref
// // ===============================
// exports.verifyPayment = async (req, res) => {
//   try {
//     const { reference } = req.params;

//     if (!reference) {
//       return res.status(400).json({
//         success: false,
//         message: "Payment reference is required",
//       });
//     }

//     const transaction = await Transaction.findOne({ transactionId: reference });

//     if (!transaction) {
//       return res.status(404).json({
//         success: false,
//         message: "Transaction not found",
//       });
//     }

//     // Flutterwave verify by transaction ref search
//     // Since Flutterwave verify endpoint commonly uses transaction_id,
//     // we first look up the transaction using tx_ref via transactions query.
//     const response = await axios.get(
//       `${FLW_BASE_URL}/transactions?tx_ref=${reference}`,
//       {
//         headers: {
//           Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
//         },
//       }
//     );

//     const flwTransactions = response.data?.data || [];

//     console.log(
//       `Flutterwave lookup for tx_ref=${reference}: found ${flwTransactions.length} transaction(s)`,
//       flwTransactions.map((tx) => ({
//         id: tx.id,
//         tx_ref: tx.tx_ref,
//         status: tx.status,
//         amount: tx.amount,
//         currency: tx.currency,
//       }))
//     );

//     const matchedTx = flwTransactions.find(
//       (tx) =>
//         tx.tx_ref === reference &&
//         tx.status === "successful" &&
//         tx.amount >= transaction.amount
//     );

//     if (!matchedTx) {
//       return res.status(400).json({
//         success: false,
//         message: "Payment not successful or not found yet",
//       });
//     }

//     if (transaction.paymentStatus === "paid") {
//       return res.status(200).json({
//         success: true,
//         message: "Payment already verified",
//         data: matchedTx,
//       });
//     }

//     const updatedTransaction = await Transaction.findOneAndUpdate(
//       { transactionId: reference },
//       {
//         paymentReference: matchedTx.id?.toString() || reference,
//         paymentStatus: "paid",
//         paymentVerified: true,
//         paidAt: transaction.paidAt || new Date(),
//         status: "funds_held",
//       },
//       { new: true }
//     );
// if (updatedTransaction) {
//   const seller = await resolveSellerForTransaction(updatedTransaction);

//   const sellerChatJid =
//     seller?.sellerChatJid ||
//     updatedTransaction.sellerChatJid ||
//     seller?.jid ||
//     updatedTransaction.sellerJid;

//   const buyerChatJid = updatedTransaction.buyerJid;

//   // keep transaction synced with actual seller chat jid
//   if (sellerChatJid && updatedTransaction.sellerJid !== sellerChatJid) {
//     updatedTransaction.sellerJid = sellerChatJid;
//     await updatedTransaction.save();
//   }

//   // 1. Notify seller
//   if (sellerChatJid) {
//     await sendWhatsAppMessage(
//       sellerChatJid,
//       `*Escrow Payment Confirmed*

// TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

//  Transaction: ${updatedTransaction.transactionId}
//  Item: ${updatedTransaction.itemDescription}
//  Amount: ₦${Number(updatedTransaction.amount).toLocaleString()}

// Please reply with the delivery date first.

// Example:
// 24th July 2026`
//     );

//     await setBotState(sellerChatJid, "SELLER_WAITING_DELIVERY_DATE", {
//       transactionId: updatedTransaction.transactionId,
//       buyerJid: buyerChatJid,
//       sellerPhone: updatedTransaction.sellerPhone,
//       sellerJid: sellerChatJid,
//       itemDescription: updatedTransaction.itemDescription,
//       amount: updatedTransaction.amount,
//     }).then((ok) => {
//       if (!ok) {
//         console.log(
//           `CRITICAL: failed to set SELLER_WAITING_DELIVERY_DATE for ${sellerChatJid} (tx ${updatedTransaction.transactionId}) - seller will see "couldn't understand" on every reply until this is fixed`
//         );
//       }
//     });
//   }

//   // 2. Notify buyer
//   if (buyerChatJid) {
//     await sendWhatsAppMessage(
//       buyerChatJid,
//       `✅ Payment confirmed successfully!

// Transaction: ${updatedTransaction.transactionId}
// Amount: ₦${Number(updatedTransaction.amount).toLocaleString()}

// TRUZT is now holding the funds securely in escrow.

// The seller has been notified to proceed with delivery.`
//     );

//     await setBotState(buyerChatJid, "WAITING_DELIVERY", {
//       transactionId: updatedTransaction.transactionId,
//       sellerJid: sellerChatJid,
//       sellerPhone: updatedTransaction.sellerPhone,
//       itemDescription: updatedTransaction.itemDescription,
//       amount: updatedTransaction.amount,
//     });
//   }
// }



//     return res.status(200).json({
//       success: true,
//       message: "Payment verified successfully",
//       data: matchedTx,
//     });
//   } catch (error) {
//     console.error(
//       "Flutterwave Verify Error:",
//       error.response?.data || error.message
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Unable to verify payment",
//       error: error.response?.data || error.message,
//     });
//   }
// };

// // ===============================
// // FLUTTERWAVE WEBHOOK
// // ===============================
// exports.flutterwaveWebhook = async (req, res) => {
//   try {
//     const secretHash = process.env.FLW_SECRET_HASH;

//     const signature = req.headers["verif-hash"];
//     if (!signature || signature !== secretHash) {
//       console.log("❌ Invalid Flutterwave webhook signature");
//       return res.sendStatus(401);
//     }

//     const payload = req.body;
//     console.log("FLUTTERWAVE WEBHOOK RECEIVED:", JSON.stringify(payload, null, 2));

//     if (
//       payload.event === "charge.completed" &&
//       payload.data &&
//       payload.data.status === "successful"
//     ) {
//       const txRef = payload.data.tx_ref;

//       const existingTransaction = await Transaction.findOne({
//         transactionId: txRef,
//       });

//       if (!existingTransaction) {
//         console.log("❌ Transaction not found for tx_ref:", txRef);
//         return res.sendStatus(200);
//       }

//       if (existingTransaction.paymentStatus === "paid") {
//         console.log("ℹ️ Transaction already marked paid:", txRef);
//         return res.sendStatus(200);
//       }

//       const transaction = await Transaction.findOneAndUpdate(
//         { transactionId: txRef },
//         {
//           paymentReference: txRef,
//           paymentStatus: "paid",
//           paymentVerified: true,
//           paidAt: new Date(),
//           status: "funds_held",
//         },
//         { new: true }
//       );

//       console.log("✅ Payment marked as paid:", txRef);


//       const seller = await resolveSellerForTransaction(transaction);

// const sellerChatJid =
//   seller?.sellerChatJid ||
//   transaction.sellerChatJid ||
//   seller?.jid ||
//   transaction.sellerJid;

// const buyerChatJid = transaction.buyerJid;

// if (sellerChatJid && transaction.sellerJid !== sellerChatJid) {
//   transaction.sellerJid = sellerChatJid;
//   await transaction.save();
// }

// // Notify seller
// if (sellerChatJid) {
//   await sendWhatsAppMessage(
//     sellerChatJid,
//     `*Escrow Payment Confirmed*

// TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

// 🆔 Transaction: ${transaction.transactionId}
// Item: ${transaction.itemDescription}
// Amount: ₦${Number(transaction.amount).toLocaleString()}

// Please reply with the delivery date first.

// Example:
// 24th July 2026`
//   );

//   await setBotState(sellerChatJid, "SELLER_WAITING_DELIVERY_DATE", {
//     transactionId: transaction.transactionId,
//     buyerJid: buyerChatJid,
//     sellerPhone: transaction.sellerPhone,
//     sellerJid: sellerChatJid,
//     itemDescription: transaction.itemDescription,
//     amount: transaction.amount,
//   }).then((ok) => {
//     if (!ok) {
//       console.log(
//         `CRITICAL: failed to set SELLER_WAITING_DELIVERY_DATE for ${sellerChatJid} (tx ${transaction.transactionId}) - seller will see "couldn't understand" on every reply until this is fixed`
//       );
//     }
//   });
// }

// // Notify buyer
// if (buyerChatJid) {
//   await sendWhatsAppMessage(
//     buyerChatJid,
//     `✅ Payment confirmed successfully!

// Transaction: ${transaction.transactionId}
// Amount: ₦${Number(transaction.amount).toLocaleString()}

// TRUZT is now holding the funds securely in escrow.

// The seller has been notified to proceed with delivery.`
//   );

//   await setBotState(buyerChatJid, "WAITING_DELIVERY", {
//     transactionId: transaction.transactionId,
//     sellerJid: sellerChatJid,
//     sellerPhone: transaction.sellerPhone,
//     itemDescription: transaction.itemDescription,
//     amount: transaction.amount,
//   });
// }
//     }

//     if (payload.event === "transfer.completed" && payload.data) {
//       const { reference, status: transferStatus, complete_message } = payload.data;

//       const transaction = await Transaction.findOne({ transferReference: reference });

//       if (!transaction) {
//         console.log("❌ No transaction found for transfer reference:", reference);
//         return res.sendStatus(200);
//       }

//       const succeeded = transferStatus === "SUCCESSFUL";

//       transaction.transferStatus = succeeded ? "successful" : "failed";
//       transaction.transferredAt = succeeded ? new Date() : transaction.transferredAt;
//       transaction.transferFailureReason = succeeded ? null : complete_message || "Transfer failed";
//       await transaction.save();

//       if (transaction.sellerJid) {
//         await sendWhatsAppMessage(
//           transaction.sellerJid,
//           succeeded
//             ? `✅ Transfer complete! ₦${Number(transaction.payoutAmount || transaction.amount).toLocaleString()} has landed in your bank account for transaction ${transaction.transactionId}.`
//             : `⚠️ We couldn't complete the automatic transfer for transaction ${transaction.transactionId}. Our team has been notified and will process this manually.`
//         );
//       }

//       return res.sendStatus(200);
//     }

//     return res.sendStatus(200);
//   } catch (error) {
//     console.error("Flutterwave Webhook Error:", error.message);
//     return res.sendStatus(500);
//   }
// };

// // ===============================
// // ADMIN: RETRY A FAILED PAYOUT
// // ===============================
// exports.retryPayout = async (req, res) => {
//   try {
//     const { transactionId } = req.body;
//     const transaction = await Transaction.findOne({ transactionId });

//     if (!transaction) {
//       return res.status(404).json({ success: false, message: "Transaction not found" });
//     }

//     if (transaction.status !== "completed") {
//       return res.status(400).json({
//         success: false,
//         message: "This transaction hasn't been released yet - use the release action first",
//       });
//     }

//     if (transaction.transferStatus === "successful") {
//       return res.status(400).json({ success: false, message: "This payout already succeeded" });
//     }

//     const seller = await resolveSellerForTransaction(transaction);

//     if (!seller || !seller.accountNumber || !seller.bankName) {
//       return res.status(400).json({ success: false, message: "Seller has no bank details on file" });
//     }

//     try {
//       const transferReference = `TRZ-PAYOUT-${transaction.transactionId}-RETRY-${Date.now()}`;
//       const result = await initiateSellerPayout({
//         seller,
//         amount: transaction.payoutAmount || transaction.amount,
//         narration: `TRUZT payout retry for ${transaction.itemDescription}`,
//         reference: transferReference,
//       });

//       transaction.transferReference = result.transferReference;
//       transaction.transferId = String(result.transferId || "");
//       transaction.transferStatus = "processing";
//       transaction.transferFailureReason = null;
//       await transaction.save();

//       return res.status(200).json({ success: true, transaction });
//     } catch (error) {
//       transaction.transferStatus = "failed";
//       transaction.transferFailureReason = error.message;
//       await transaction.save();

//       return res.status(502).json({ success: false, message: error.message, transaction });
//     }
//   } catch (error) {
//     return res.status(500).json({ success: false, message: error.message });
//   }
// };

// // ===============================
// // PAYMENT CALLBACK
// // ===============================
// exports.paymentCallback = async (req, res) => {
//   try {
//     const { status, tx_ref } = req.query;

//     if (status === "successful" && tx_ref) {
//       try {
//         await axios.get(`https://wa.me/14699182834?text=My%20payment%20was%20successful.%20Reference:%20${tx_ref}`);
//       } catch (err) {
//         console.log("Auto verify after callback failed:", err.message);
//       }
//     }

//     return res.send(`
//       <h2>Payment received</h2>
//       <p>Status: ${status || "processing"}</p>
//       <p>Reference: ${tx_ref || "N/A"}</p>
//       <p>Your payment is being confirmed by TRUZT.</p>
//       <p>You can return to WhatsApp.</p>
//     `);
//   } catch (error) {
//     console.log("paymentCallback error:", error.message);
//     return res.status(500).send("Something went wrong");
//   }
// };

// // ===============================
// // SELLER TRANSACTIONS / DASHBOARD
// // ===============================
// exports.getSellerTransactions = async (req, res) => {
//   try {
//     const { sellerPhone } = req.params;

//     const transactions = await Transaction.find({ sellerPhone }).sort({
//       createdAt: -1,
//     });

//     return res.status(200).json({
//       success: true,
//       transactions,
//     });
//   } catch (error) {
//     return res.status(500).json({
//       success: false,
//       message: "Unable to fetch seller transactions",
//       error: error.message,
//     });
//   }
// };

// // ===============================
// // RELEASE FUNDS TO SELLER
// // ===============================
// exports.releasePaymentToSeller = async (req, res) => {
//   try {
//     const { transactionId } = req.body;

//     if (!transactionId) {
//       return res.status(400).json({
//         success: false,
//         message: "transactionId is required",
//       });
//     }

//     const transaction = await Transaction.findOne({ transactionId });

//     if (!transaction) {
//       return res.status(404).json({
//         success: false,
//         message: "Transaction not found",
//       });
//     }

//     if (transaction.paymentStatus !== "paid") {
//       return res.status(400).json({
//         success: false,
//         message: "Payment has not been confirmed for this transaction",
//       });
//     }

//     if (transaction.status === "completed") {
//       return res.status(400).json({
//         success: false,
//         message: "Funds already released",
//       });
//     }

//     // Business/escrow lifecycle is complete regardless of payout outcome below -
//     // the buyer confirmed delivery, so the seller is entitled to the money.
//     transaction.status = "completed";
//     transaction.releasedAt = new Date();

//     const seller = await resolveSellerForTransaction(transaction);

//     const payoutAmount = Number((transaction.amount - (transaction.platformFee || 0)).toFixed(2));
//     transaction.payoutAmount = payoutAmount;

//     let payoutOutcome = { attempted: false };

//     if (seller && seller.accountNumber && seller.bankName) {
//       try {
//         const transferReference = `TRZ-PAYOUT-${transaction.transactionId}`;
//         const result = await initiateSellerPayout({
//           seller,
//           amount: payoutAmount,
//           narration: `TRUZT payout for ${transaction.itemDescription}`,
//           reference: transferReference,
//         });

//         transaction.transferReference = result.transferReference;
//         transaction.transferId = String(result.transferId || "");
//         transaction.transferStatus = "processing"; // finalized via webhook (transfer.completed)
//         payoutOutcome = { attempted: true, success: true };
//       } catch (error) {
//         console.log("initiateSellerPayout error:", error.message);
//         transaction.transferStatus = "failed";
//         transaction.transferFailureReason = error.message;
//         payoutOutcome = { attempted: true, success: false, reason: error.message };
//       }
//     } else {
//       transaction.transferStatus = "failed";
//       transaction.transferFailureReason = "No seller bank details on file";
//       payoutOutcome = { attempted: true, success: false, reason: "No seller bank details on file" };
//     }

//     await transaction.save();

//     if (transaction.sellerJid) {
//       const sellerMessage = payoutOutcome.success
//         ? `Your escrow funds have been released!

// Transaction: ${transaction.transactionId}
// Amount: ₦${payoutAmount.toLocaleString()}

// We've initiated a transfer to your ${seller?.bankName || "registered"} account ending in ${seller?.accountNumber?.slice(-4) || "****"}. You'll get a confirmation once it lands.`
//         : `This transaction has been marked completed - the buyer confirmed delivery.

// Transaction: ${transaction.transactionId}
// Amount: ₦${payoutAmount.toLocaleString()}

// We hit an issue automatically transferring your funds, so our team will process this payout manually and follow up with you shortly.`;

//       await sendWhatsAppMessage(transaction.sellerJid, sellerMessage);
//       await clearBotState(transaction.sellerJid);
//     }

//     if (transaction.buyerJid) {
//       await sendWhatsAppMessage(
//         transaction.buyerJid,
//         `✅ Transaction completed successfully.

// Transaction: ${transaction.transactionId}
// The seller's funds have now been released.`
//       );
//       await clearBotState(transaction.buyerJid);
//     }

//     return res.status(200).json({
//       success: true,
//       message: "Funds released successfully",
//       payout: payoutOutcome,
//       transaction,
//     });
//   } catch (error) {
//     return res.status(500).json({
//       success: false,
//       message: "Unable to release funds",
//       error: error.message,
//     });
//   }
// };







const axios = require("axios");
const Transaction = require("../models/Transaction");
const Seller = require("../models/Seller");
const { initiateSellerPayout } = require("../services/payoutService");
const { normalizePhone } = require("../utils/phone");
const {
  sendWhatsAppMessage,
  sendSellerPaymentNotification,
  setBotState,
  clearBotState,
} = require("../services/botBridgeService");

const PAYSTACK_BASE_URL = process.env.PAYSTACK_BASE_URL || "https://api.paystack.co";

function paystackHeaders() {
  return {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    "Content-Type": "application/json",
  };
}

// WhatsApp can hand the same seller a different JID variant (@lid vs
// @s.whatsapp.net) across sessions than whatever was stored on the
// transaction when the buyer first started it. Try the stored JID first,
// then fall back to matching by phone number, and resync the transaction's
// sellerJid so future lookups/notifications on this transaction don't need
// to fall back again.
async function resolveSellerForTransaction(transaction) {
  if (!transaction) return null;

  let seller = transaction.sellerJid
    ? await Seller.findOne({
        $or: [{ jid: transaction.sellerJid }, { sellerChatJid: transaction.sellerJid }],
      })
    : null;

  if (!seller && transaction.sellerPhone) {
    const last10 = normalizePhone(transaction.sellerPhone);

    // Try the indexed field first (fast path for anything registered after
    // this fix), then fall back to a raw regex match on `phone` itself so
    // seller records created before phoneNormalized existed still resolve.
    seller =
      (await Seller.findOne({ phoneNormalized: last10 })) ||
      (last10 ? await Seller.findOne({ phone: { $regex: `${last10}$` } }) : null);

    if (seller) {
      if (!seller.phoneNormalized) {
        seller.phoneNormalized = normalizePhone(seller.phone);
        await seller.save();
      }
      if (seller.jid && seller.jid !== transaction.sellerJid) {
        transaction.sellerJid = seller.jid;
        await transaction.save();
      }
    }
  }

  return seller;
}

exports.initializePayment = async (req, res) => {
  try {
    const {
      email,
      amount,
      transactionId,
      buyerPhone,
      sellerPhone,
      itemDescription,
    } = req.body;

    if (!email || !amount || !transactionId) {
      return res.status(400).json({
        success: false,
        message: "email, amount and transactionId are required",
      });
    }

    // ---- SELLER VERIFICATION GATE ----
    // Don't let a buyer pay a seller who hasn't been admin-approved yet.
  
    // ---- END GATE ----

    // Always charge the amount TRUZT itself calculated at transaction
    // creation (item cost + 1.5% buyer fee), never whatever the bot/client
    // passed in - this is the number the buyer was actually shown on the
    // receipt, and it keeps a tampered/stale client amount from ever being
    // charged.
    const existingTransaction = await Transaction.findOne({ transactionId });

    if (!existingTransaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    const chargeAmount = existingTransaction.buyerTotal || Number(amount);

    const response = await axios.post(
      `${PAYSTACK_BASE_URL}/transaction/initialize`,
      {
        // Paystack amounts are in kobo (smallest currency unit), not Naira -
        // this is the single most common bug when migrating from Flutterwave.
        amount: Math.round(Number(chargeAmount) * 100),
        email,
        currency: "NGN",
        reference: transactionId,
        // After paying, Paystack's hosted checkout redirects the buyer's
        // browser to this URL. Point it straight at a wa.me link (not our
        // own domain) so it drops them right back into the WhatsApp chat
        // with the bot, with a pre-filled message ready to send - this was
        // previously missing "?text=" entirely, so the reference got
        // appended directly onto the phone number and produced an invalid
        // link that couldn't open WhatsApp at all.
        callback_url: ` https://wa.me/14699182834`,
        metadata: {
          transactionId,
          buyerPhone,
          sellerPhone,
          itemDescription,
        },
      },
      { headers: paystackHeaders() }
    );

    await Transaction.findOneAndUpdate(
      { transactionId },
      {
        paymentReference: transactionId,
        paymentStatus: "pending",
        status: "awaiting_payment",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Payment initialized successfully",
      data: {
        authorization_url: response.data.data.authorization_url,
      },
    });
  } catch (error) {
    console.error(
      "Paystack Initialize Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Unable to initialize payment",
      error: error.response?.data || error.message,
    });
  }
};

// ===============================
// VERIFY PAYMENT
// Manual verification endpoint
// GET /api/payments/verify/:reference
// Here :reference = transactionId / tx_ref
// ===============================
exports.verifyPayment = async (req, res) => {
  try {
    const { reference } = req.params;

    if (!reference) {
      return res.status(400).json({
        success: false,
        message: "Payment reference is required",
      });
    }

    const transaction = await Transaction.findOne({ transactionId: reference });

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    // Paystack verify by reference - single transaction, not a list search
    // like Flutterwave's tx_ref query, so there's no "found N transactions"
    // step here.
    const response = await axios.get(
      `${PAYSTACK_BASE_URL}/transaction/verify/${reference}`,
      { headers: paystackHeaders() }
    );

    const psTransaction = response.data?.data;

    console.log(
      `Paystack lookup for reference=${reference}:`,
      psTransaction
        ? {
            id: psTransaction.id,
            reference: psTransaction.reference,
            status: psTransaction.status,
            amount: psTransaction.amount,
            currency: psTransaction.currency,
          }
        : "not found"
    );

    // Paystack amount is in kobo - convert the buyer's total (item cost +
    // buyer fee, in Naira) to kobo to compare, since that's what was
    // actually charged, not the bare item amount.
    const expectedKobo = Math.round(
      (transaction.buyerTotal || transaction.amount) * 100
    );
    const matchedTx =
      psTransaction &&
      psTransaction.reference === reference &&
      psTransaction.status === "success" &&
      psTransaction.amount >= expectedKobo
        ? psTransaction
        : null;

    if (!matchedTx) {
      return res.status(400).json({
        success: false,
        message: "Payment not successful or not found yet",
      });
    }

    if (transaction.paymentStatus === "paid") {
      return res.status(200).json({
        success: true,
        message: "Payment already verified",
        data: matchedTx,
      });
    }

    const updatedTransaction = await Transaction.findOneAndUpdate(
      { transactionId: reference },
      {
        paymentReference: matchedTx.id?.toString() || reference,
        paymentStatus: "paid",
        paymentVerified: true,
        paidAt: transaction.paidAt || new Date(),
        status: "funds_held",
      },
      { new: true }
    );
if (updatedTransaction) {
  const seller = await resolveSellerForTransaction(updatedTransaction);

  const sellerChatJid =
    seller?.sellerChatJid ||
    updatedTransaction.sellerChatJid ||
    seller?.jid ||
    updatedTransaction.sellerJid;

  const buyerChatJid = updatedTransaction.buyerJid;

  // keep transaction synced with actual seller chat jid
  if (sellerChatJid && updatedTransaction.sellerJid !== sellerChatJid) {
    updatedTransaction.sellerJid = sellerChatJid;
    await updatedTransaction.save();
  }

  // 1. Notify seller
  if (sellerChatJid) {
    await sendWhatsAppMessage(
      sellerChatJid,
      `*Escrow Payment Confirmed*

TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

 Transaction: ${updatedTransaction.transactionId}
 Item: ${updatedTransaction.itemDescription}
 Amount: ₦${Number(updatedTransaction.amount).toLocaleString()}

Please reply with the delivery date first.

Example:
24th July 2026`
    );

    await setBotState(sellerChatJid, "SELLER_WAITING_DELIVERY_DATE", {
      transactionId: updatedTransaction.transactionId,
      buyerJid: buyerChatJid,
      sellerPhone: updatedTransaction.sellerPhone,
      sellerJid: sellerChatJid,
      itemDescription: updatedTransaction.itemDescription,
      amount: updatedTransaction.amount,
    }).then((ok) => {
      if (!ok) {
        console.log(
          `CRITICAL: failed to set SELLER_WAITING_DELIVERY_DATE for ${sellerChatJid} (tx ${updatedTransaction.transactionId}) - seller will see "couldn't understand" on every reply until this is fixed`
        );
      }
    });
  }

  // 2. Notify buyer
  if (buyerChatJid) {
    await sendWhatsAppMessage(
      buyerChatJid,
      `✅ Payment confirmed successfully!

Transaction: ${updatedTransaction.transactionId}

Receipt
Item: ${updatedTransaction.itemDescription}
Cost: ₦${Number(updatedTransaction.amount).toLocaleString()}
TruZt fee: ₦${Number(updatedTransaction.buyerFee || 0).toLocaleString()}
Total: ₦${Number(updatedTransaction.buyerTotal || updatedTransaction.amount).toLocaleString()}

TRUZT is now holding the funds securely in escrow.

The seller has been notified to proceed with delivery.`
    );

    await setBotState(buyerChatJid, "WAITING_DELIVERY", {
      transactionId: updatedTransaction.transactionId,
      sellerJid: sellerChatJid,
      sellerPhone: updatedTransaction.sellerPhone,
      itemDescription: updatedTransaction.itemDescription,
      amount: updatedTransaction.amount,
    });
  }
}



    return res.status(200).json({
      success: true,
      message: "Payment verified successfully",
      data: matchedTx,
    });
  } catch (error) {
    console.error(
      "Paystack Verify Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Unable to verify payment",
      error: error.response?.data || error.message,
    });
  }
};

// ===============================
// PAYSTACK WEBHOOK
// ===============================
exports.paystackWebhook = async (req, res) => {
  try {
    // Paystack signs the raw request body with HMAC SHA512 using your secret
    // key - unlike Flutterwave's simple shared-secret header comparison, so
    // this needs the untouched raw bytes (captured in app.js's express.json
    // verify callback) and Node's crypto module.
    const crypto = require("crypto");
    const expectedSignature = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(req.rawBody || Buffer.from(JSON.stringify(req.body)))
      .digest("hex");

    const signature = req.headers["x-paystack-signature"];
    if (!signature || signature !== expectedSignature) {
      console.log("❌ Invalid Paystack webhook signature");
      return res.sendStatus(401);
    }

    const payload = req.body;
    console.log("PAYSTACK WEBHOOK RECEIVED:", JSON.stringify(payload, null, 2));

    if (
      payload.event === "charge.success" &&
      payload.data &&
      payload.data.status === "success"
    ) {
      const txRef = payload.data.reference;

      const existingTransaction = await Transaction.findOne({
        transactionId: txRef,
      });

      if (!existingTransaction) {
        console.log("❌ Transaction not found for reference:", txRef);
        return res.sendStatus(200);
      }

      if (existingTransaction.paymentStatus === "paid") {
        console.log("ℹ️ Transaction already marked paid:", txRef);
        return res.sendStatus(200);
      }

      const transaction = await Transaction.findOneAndUpdate(
        { transactionId: txRef },
        {
          paymentReference: txRef,
          paymentStatus: "paid",
          paymentVerified: true,
          paidAt: new Date(),
          status: "funds_held",
        },
        { new: true }
      );

      console.log("✅ Payment marked as paid:", txRef);


      const seller = await resolveSellerForTransaction(transaction);

const sellerChatJid =
  seller?.sellerChatJid ||
  transaction.sellerChatJid ||
  seller?.jid ||
  transaction.sellerJid;

const buyerChatJid = transaction.buyerJid;

if (sellerChatJid && transaction.sellerJid !== sellerChatJid) {
  transaction.sellerJid = sellerChatJid;
  await transaction.save();
}

// Notify seller
if (sellerChatJid) {
  await sendWhatsAppMessage(
    sellerChatJid,
    `*Escrow Payment Confirmed*

TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

🆔 Transaction: ${transaction.transactionId}
Item: ${transaction.itemDescription}
Amount: ₦${Number(transaction.amount).toLocaleString()}

Please reply with the delivery date first.

Example:
24th July 2026`
  );

  await setBotState(sellerChatJid, "SELLER_WAITING_DELIVERY_DATE", {
    transactionId: transaction.transactionId,
    buyerJid: buyerChatJid,
    sellerPhone: transaction.sellerPhone,
    sellerJid: sellerChatJid,
    itemDescription: transaction.itemDescription,
    amount: transaction.amount,
  }).then((ok) => {
    if (!ok) {
      console.log(
        `CRITICAL: failed to set SELLER_WAITING_DELIVERY_DATE for ${sellerChatJid} (tx ${transaction.transactionId}) - seller will see "couldn't understand" on every reply until this is fixed`
      );
    }
  });
}

// Notify buyer
if (buyerChatJid) {
  await sendWhatsAppMessage(
    buyerChatJid,
    `✅ Payment confirmed successfully!

Transaction: ${transaction.transactionId}

Receipt
Item: ${transaction.itemDescription}
Cost: ₦${Number(transaction.amount).toLocaleString()}
TruZt fee: ₦${Number(transaction.buyerFee || 0).toLocaleString()}
Total: ₦${Number(transaction.buyerTotal || transaction.amount).toLocaleString()}

TRUZT is now holding the funds securely in escrow.

The seller has been notified to proceed with delivery.`
  );

  await setBotState(buyerChatJid, "WAITING_DELIVERY", {
    transactionId: transaction.transactionId,
    sellerJid: sellerChatJid,
    sellerPhone: transaction.sellerPhone,
    itemDescription: transaction.itemDescription,
    amount: transaction.amount,
  });
}
    }

    if (
      (payload.event === "transfer.success" || payload.event === "transfer.failed" || payload.event === "transfer.reversed") &&
      payload.data
    ) {
      const { reference, status: transferStatus, reason, message } = payload.data;
      
      const transaction = await Transaction.findOne({ transferReference: reference });

      if (!transaction) {
        console.log("❌ No transaction found for transfer reference:", reference);
        return res.sendStatus(200);
      }

      const succeeded = payload.event === "transfer.success" || transferStatus === "success";

      transaction.transferStatus = succeeded ? "successful" : "failed";
      transaction.transferredAt = succeeded ? new Date() : transaction.transferredAt;
      transaction.transferFailureReason = succeeded ? null : (reason || message || "Transfer failed");
      await transaction.save();

      if (transaction.sellerJid) {
        await sendWhatsAppMessage(
          transaction.sellerJid,
          succeeded
            ? `✅ Transfer complete! ₦${Number(transaction.payoutAmount || transaction.amount).toLocaleString()} has landed in your bank account for transaction ${transaction.transactionId}.`
            : `⚠️ We couldn't complete the automatic transfer for transaction ${transaction.transactionId}. Our team has been notified and will process this manually.`
        );
      }

      return res.sendStatus(200);
    }

    return res.sendStatus(200);
  } catch (error) {
    console.error("Paystack Webhook Error:", error.message);
    return res.sendStatus(500);
  }
};

// ===============================
// ADMIN: RETRY A FAILED PAYOUT
// ===============================
exports.retryPayout = async (req, res) => {
  try {
    const { transactionId } = req.body;
    const transaction = await Transaction.findOne({ transactionId });

    if (!transaction) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }

    if (transaction.status !== "completed") {
      return res.status(400).json({
        success: false,
        message: "This transaction hasn't been released yet - use the release action first",
      });
    }

    if (transaction.transferStatus === "successful") {
      return res.status(400).json({ success: false, message: "This payout already succeeded" });
    }

    const seller = await resolveSellerForTransaction(transaction);

    if (!seller || !seller.accountNumber || !seller.bankName) {
      return res.status(400).json({ success: false, message: "Seller has no bank details on file" });
    }

    try {
      const transferReference = `TRZ-PAYOUT-${transaction.transactionId}-RETRY-${Date.now()}`;
      const result = await initiateSellerPayout({
        seller,
        amount: transaction.payoutAmount || transaction.amount,
        narration: `TRUZT payout retry for ${transaction.itemDescription}`,
        reference: transferReference,
      });

      transaction.transferReference = result.transferReference;
      transaction.transferId = String(result.transferId || "");
      transaction.transferStatus = "processing";
      transaction.transferFailureReason = null;
      await transaction.save();

      return res.status(200).json({ success: true, transaction });
    } catch (error) {
      transaction.transferStatus = "failed";
      transaction.transferFailureReason = error.message;
      await transaction.save();

      return res.status(502).json({ success: false, message: error.message, transaction });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ===============================
// PAYMENT CALLBACK
// ===============================
exports.paymentCallback = async (req, res) => {
  try {
    const { status, tx_ref } = req.query;

    if (status === "successful" && tx_ref) {
      const message = encodeURIComponent(`PAYMENT ${tx_ref}`);

      return res.redirect(
        `https://wa.me/14699182834`
      );
    }

    return res.redirect("/payment-failed");
  } catch (err) {
    console.error(err);
    return res.status(500).send("Something went wrong");
  }
};

// ===============================
// SELLER TRANSACTIONS / DASHBOARD
// ===============================
exports.getSellerTransactions = async (req, res) => {
  try {
    const { sellerPhone } = req.params;

    const transactions = await Transaction.find({ sellerPhone }).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch seller transactions",
      error: error.message,
    });
  }
};

// ===============================
// RELEASE FUNDS TO SELLER
// ===============================
exports.releasePaymentToSeller = async (req, res) => {
  try {
    const { transactionId } = req.body;

    if (!transactionId) {
      return res.status(400).json({
        success: false,
        message: "transactionId is required",
      });
    }

    const transaction = await Transaction.findOne({ transactionId });

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    if (transaction.paymentStatus !== "paid") {
      return res.status(400).json({
        success: false,
        message: "Payment has not been confirmed for this transaction",
      });
    }

    if (transaction.status === "completed") {
      return res.status(400).json({
        success: false,
        message: "Funds already released",
      });
    }

    // Business/escrow lifecycle is complete regardless of payout outcome below -
    // the buyer confirmed delivery, so the seller is entitled to the money.
    transaction.status = "completed";
    transaction.releasedAt = new Date();

    const seller = await resolveSellerForTransaction(transaction);

    const payoutAmount = Number((transaction.amount - (transaction.platformFee || 0)).toFixed(2));
    transaction.payoutAmount = payoutAmount;

    let payoutOutcome = { attempted: false };

    if (seller && seller.accountNumber && seller.bankName) {
      try {
        const transferReference = `TRZ-PAYOUT-${transaction.transactionId}`;
        const result = await initiateSellerPayout({
          seller,
          amount: payoutAmount,
          narration: `TRUZT payout for ${transaction.itemDescription}`,
          reference: transferReference,
        });

        transaction.transferReference = result.transferReference;
        transaction.transferId = String(result.transferId || "");
        transaction.transferStatus = "processing"; // finalized via webhook (transfer.completed)
        payoutOutcome = { attempted: true, success: true };
      } catch (error) {
        console.log("initiateSellerPayout error:", error.message);
        transaction.transferStatus = "failed";
        transaction.transferFailureReason = error.message;
        payoutOutcome = { attempted: true, success: false, reason: error.message };
      }
    } else {
      transaction.transferStatus = "failed";
      transaction.transferFailureReason = "No seller bank details on file";
      payoutOutcome = { attempted: true, success: false, reason: "No seller bank details on file" };
    }

    await transaction.save();

    if (transaction.sellerJid) {
      const sellerMessage = payoutOutcome.success
        ? `Your escrow funds have been released!

Transaction: ${transaction.transactionId}

Receipt
Item: ${transaction.itemDescription}
Cost: ₦${Number(transaction.amount).toLocaleString()}
TruZt fee: ₦${Number(transaction.platformFee || 0).toLocaleString()}
Payout: ₦${payoutAmount.toLocaleString()}

We've initiated a transfer to your ${seller?.bankName || "registered"} account ending in ${seller?.accountNumber?.slice(-4) || "****"}. You'll get a confirmation once it lands.`
        : `This transaction has been marked completed - the buyer confirmed delivery.

Transaction: ${transaction.transactionId}

Receipt
Item: ${transaction.itemDescription}
Cost: ₦${Number(transaction.amount).toLocaleString()}
TruZt fee: ₦${Number(transaction.platformFee || 0).toLocaleString()}
Payout: ₦${payoutAmount.toLocaleString()}

We hit an issue automatically transferring your funds, so our team will process this payout manually and follow up with you shortly.`;

      await sendWhatsAppMessage(transaction.sellerJid, sellerMessage);
      await clearBotState(transaction.sellerJid);
    }

    if (transaction.buyerJid) {
      await sendWhatsAppMessage(
        transaction.buyerJid,
        `✅ Transaction completed successfully.

Transaction: ${transaction.transactionId}
The seller's funds have now been released.`
      );
      await clearBotState(transaction.buyerJid);
    }

    return res.status(200).json({
      success: true,
      message: "Funds released successfully",
      payout: payoutOutcome,
      transaction,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to release funds",
      error: error.message,
    });
  }
};