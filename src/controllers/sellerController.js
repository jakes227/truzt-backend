// const Transaction = require("../models/Transaction");
// const Seller = require("../models/Seller");
// const Admin = require("../models/Admin");
// const { sendWhatsAppMessage } = require("../services/botBridgeService");
// const { normalizePhone, phoneToJid } = require("../utils/phone");

// function maskId(value) {
//   if (!value) return value;
//   const str = String(value);
//   if (str.length <= 4) return "****";
//   return `${"*".repeat(str.length - 4)}${str.slice(-4)}`;
// }

// async function notifyAdminsOfNewSeller(seller) {
//   try {
//     const admins = await Admin.find({ phone: { $exists: true, $ne: null } });

//     const recipients = admins.length
//       ? admins.map((a) => phoneToJid(a.phone))
//       : (process.env.ADMIN_NOTIFY_JID ? [process.env.ADMIN_NOTIFY_JID] : []);

//     const message = `🆕 New seller pending review

// Name: ${seller.fullName}
// Business: ${seller.businessName || "—"}
// Phone: ${seller.phone}
// Email: ${seller.email}

// Review and verify in the admin dashboard before they can receive payments.`;

//     await Promise.all(recipients.map((jid) => sendWhatsAppMessage(jid, message)));
//   } catch (error) {
//     console.log("notifyAdminsOfNewSeller error:", error.message);
//   }
// }

// // REGISTER SELLER (called by the WhatsApp bot at the end of registration)
// exports.registerSeller = async (req, res) => {
//   try {
//     const {
//       jid,
//       sellerChatJid,
//       phone,
//       fullName,
//       email,
//       bankName,
//       accountNumber,
//       accountName,
//       businessName,
//       businessAddress,
//       businessCAC,
//       bvn,
//       nin,
//     } = req.body;

//     if (!jid || !phone || !fullName || !email || !bankName || !accountNumber || !accountName || !bvn || !nin) {
//       return res.status(400).json({ success: false, message: "Missing required seller fields" });
//     }

//     const phoneNormalized = normalizePhone(phone);

//     // Match on phoneNormalized OR jid OR raw phone - not phoneNormalized
//     // alone. Seller records created before this field existed won't have
//     // it set, so matching on phoneNormalized only would miss them, try to
//     // insert a second document with the same (unique) jid, and blow up
//     // with a duplicate-key error. This mirrors the same fallback chain
//     // paymentController.js's resolveSellerForTransaction already uses.
//     let seller = await Seller.findOne({
//       $or: [
//         { phoneNormalized },
//         { jid },
//         { phone },
//       ],
//     });

//     const sellerFields = {
//       jid,
//       // Only overwrite sellerChatJid if the bot actually sent one - don't
//       // clobber an existing, working value with undefined on a re-registration
//       // that omits it.
//       ...(sellerChatJid ? { sellerChatJid } : {}),
//       phone,
//       phoneNormalized,
//       fullName,
//       email,
//       bankName,
//       accountNumber,
//       accountName,
//       businessName,
//       businessAddress,
//       businessCAC,
//       bvn,
//       nin,
//     };

//     try {
//       if (seller) {
//         Object.assign(seller, sellerFields);
//         await seller.save();
//       } else {
//         seller = await Seller.create(sellerFields);
//       }
//     } catch (err) {
//       // Duplicate-key race: something else matched this jid between our
//       // find and our write (e.g. a legacy record with no phoneNormalized
//       // yet). Recover by updating that record instead of failing the
//       // whole registration.
//       if (err.code === 11000) {
//         seller = await Seller.findOneAndUpdate(
//           { jid },
//           sellerFields,
//           { new: true }
//         );
//       } else {
//         throw err;
//       }
//     }

//     console.log(
//       `✅ Seller registered/updated: ${jid} | bvn: ${maskId(bvn)} | nin: ${maskId(nin)}`
//     );

//  if (seller.verificationStatus === "pending") {
//   try {
//     console.log("[registerSeller] about to notify admins");
//     await notifyAdminsOfNewSeller(seller);
//     console.log("[registerSeller] admin notification done");
//   } catch (notifyError) {
//     console.error("[registerSeller] notifyAdminsOfNewSeller failed:");
//     console.error(notifyError);
//     console.error(notifyError.stack);
//     throw notifyError; // keep throwing for now so we can see the real cause
//   }
// }

//     return res.status(200).json({ success: true, sellerId: seller._id });
//   } catch (error) {
//     console.error("registerSeller FULL error:");
// console.error(error);
// console.error(error.stack);
//     return res.status(500).json({ success: false, message: "Could not register seller" });
//   }
// };

// // GET SELLER BY JID (used by the bot to check if already registered)
// exports.getSellerByJid = async (req, res) => {
//   try {
//     const seller = await Seller.findOne({ jid: req.params.jid }).select(
//       "-bvn -nin"
//     );

//     if (!seller) {
//       return res.status(404).json({ success: false, message: "Seller not found" });
//     }

//     return res.status(200).json({ success: true, seller });
//   } catch (error) {
//     return res.status(500).json({ success: false, message: error.message });
//   }
// };

// // LIST SELLERS (admin)
// exports.listSellers = async (req, res) => {
//   try {
//     const { status, search } = req.query;
//     const filter = {};

//     if (status) filter.verificationStatus = status;
//     if (search) {
//       filter.$or = [
//         { fullName: { $regex: search, $options: "i" } },
//         { businessName: { $regex: search, $options: "i" } },
//         { phone: { $regex: search, $options: "i" } },
//         { email: { $regex: search, $options: "i" } },
//       ];
//     }

//     const sellers = await Seller.find(filter).select("-bvn -nin").sort({ createdAt: -1 });

//     return res.status(200).json({ success: true, count: sellers.length, sellers });
//   } catch (error) {
//     return res.status(500).json({ success: false, message: error.message });
//   }
// };

// // Confirm seller name on DB 
// exports.getSellerByPhone = async (req, res) => {
//   try {
//     const rawPhone = req.params.phone;

//     if (!rawPhone) {
//       return res.status(400).json({
//         success: false,
//         message: "Phone is required",
//       });
//     }

//     const phoneNormalized = normalizePhone(rawPhone);

//     const seller = await Seller.findOne({
//       $or: [
//         { phoneNormalized },
//         { phone: rawPhone },
//       ],
//     }).select("-bvn -nin");

//     if (!seller) {
//       return res.status(404).json({
//         success: false,
//         message: "Seller not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       seller,
//     });
//   } catch (error) {
//     console.log("getSellerByPhone error:", error.message);
//     return res.status(500).json({
//       success: false,
//       message: "Could not fetch seller by phone",
//     });
//   }
// };


// exports.getSellerByPhone = async (req, res) => {
//   try {
//     const phoneNormalized = normalizePhone(req.params.phone);

//     const seller = await Seller.findOne({ phoneNormalized }).select("-bvn -nin");

//     if (!seller) {
//       return res.status(404).json({
//         success: false,
//         message: "Seller not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       seller,
//     });
//   } catch (error) {
//     console.error("getSellerByPhone error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Could not fetch seller",
//     });
//   }
// };


// // GET SINGLE SELLER + THEIR TRANSACTIONS (admin)
// exports.getSellerDetail = async (req, res) => {
//   try {
//     const seller = await Seller.findById(req.params.id);

//     if (!seller) {
//       return res.status(404).json({ success: false, message: "Seller not found" });
//     }

//     const transactions = await Transaction.find({
//       $or: [{ sellerJid: seller.jid }, { sellerPhone: seller.phone }],
//     }).sort({ createdAt: -1 });

//     return res.status(200).json({ success: true, seller, transactions });
//   } catch (error) {
//     return res.status(500).json({ success: false, message: error.message });
//   }
// };

// // VERIFY / REJECT SELLER (admin)
// exports.setSellerVerification = async (req, res) => {
//   try {
//     const { status, adminPhone, rejectionReason } = req.body;

//     if (!["verified", "rejected", "pending"].includes(status)) {
//       return res.status(400).json({ success: false, message: "Invalid status" });
//     }

//     const seller = await Seller.findByIdAndUpdate(
//       req.params.id,
//       {
//         verificationStatus: status,
//         verifiedAt: status === "verified" ? new Date() : null,
//         verifiedBy: adminPhone || null,
//         rejectionReason: status === "rejected" ? rejectionReason || null : null,
//       },
//       { new: true }
//     ).select("-bvn -nin");

//     if (!seller) {
//       return res.status(404).json({ success: false, message: "Seller not found" });
//     }

//     if (seller.jid) {
//       if (status === "verified") {
//         await sendWhatsAppMessage(
//           seller.jid,
//           `✅ You're approved!

// TRUZT has verified your seller profile. You can now receive escrow payments from buyers - funds will be transferred to your bank account automatically once each transaction is completed.`
//         );
//       } else if (status === "rejected") {
//         await sendWhatsAppMessage(
//           seller.jid,
//           `❌ Your TRUZT seller registration was not approved.${rejectionReason ? `\n\nReason: ${rejectionReason}` : ""}\n\nContact support if you'd like to appeal or correct any details.`
//         );
//       }
//     }

//     return res.status(200).json({ success: true, seller });
//   } catch (error) {
//     return res.status(500).json({ success: false, message: error.message });
//   }
// };

// // SELLER ACCEPT
// exports.acceptTransaction = async (req, res) => {
//   try {
//     const { transactionId } = req.body;

//     const transaction = await Transaction.findOneAndUpdate(
//       { transactionId },
//       { status: "awaiting_payment" },
//       { new: true }
//     );

//     if (!transaction) {
//       return res.status(404).json({ message: "Transaction not found" });
//     }

//     res.json({
//       message: "Transaction accepted by seller",
//       transaction,
//     });
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

// // SELLER REJECT
// exports.rejectTransaction = async (req, res) => {
//   try {
//     const { transactionId } = req.body;

//     const transaction = await Transaction.findOneAndUpdate(
//       { transactionId },
//       { status: "cancelled" },
//       { new: true }
//     );

//     res.json({
//       message: "Transaction rejected",
//       transaction,
//     });
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };



const Transaction = require("../models/Transaction");
const Seller = require("../models/Seller");
const Admin = require("../models/Admin");
const { sendWhatsAppMessage, setBotState } = require("../services/botBridgeService");
const { normalizePhone, phoneToJid } = require("../utils/phone");

function maskId(value) {
  if (!value) return value;
  const str = String(value);
  if (str.length <= 4) return "****";
  return `${"*".repeat(str.length - 4)}${str.slice(-4)}`;
}

async function notifyAdminsOfNewSeller(seller) {
  try {
    const admins = await Admin.find({ phone: { $exists: true, $ne: null } });

    const recipients = admins.length
      ? admins.map((a) => phoneToJid(a.phone))
      : (process.env.ADMIN_NOTIFY_JID ? [process.env.ADMIN_NOTIFY_JID] : []);

    const message = `🆕 New seller pending review

Name: ${seller.fullName}
Business: ${seller.businessName || "—"}
Phone: ${seller.phone}
Email: ${seller.email}

Review and verify in the admin dashboard before they can receive payments.`;

    await Promise.all(recipients.map((jid) => sendWhatsAppMessage(jid, message)));
  } catch (error) {
    console.log("notifyAdminsOfNewSeller error:", error.message);
  }
}

// REGISTER SELLER (called by the WhatsApp bot at the end of registration)
exports.registerSeller = async (req, res) => {
  try {
    const {
      jid,
      sellerChatJid,
      buyerJid,
      phone,
      fullName,
      email,
      bankName,
      accountNumber,
      accountName,
      businessName,
      businessAddress,
      businessCAC,
      bvn,
      nin,
    } = req.body;

    if (!jid || !phone || !fullName || !email || !bankName || !accountNumber || !accountName || !bvn || !nin) {
      return res.status(400).json({ success: false, message: "Missing required seller fields" });
    }

    const phoneNormalized = normalizePhone(phone);

    // Match on phoneNormalized OR jid OR raw phone - not phoneNormalized
    // alone. Seller records created before this field existed won't have
    // it set, so matching on phoneNormalized only would miss them, try to
    // insert a second document with the same (unique) jid, and blow up
    // with a duplicate-key error. This mirrors the same fallback chain
    // paymentController.js's resolveSellerForTransaction already uses.
    let seller = await Seller.findOne({
      $or: [
        { phoneNormalized },
        { jid },
        { phone },
      ],
    });

    const sellerFields = {
      jid,
      // Only overwrite sellerChatJid if the bot actually sent one - don't
      // clobber an existing, working value with undefined on a re-registration
      // that omits it.
      ...(sellerChatJid ? { sellerChatJid } : {}),
      phone,
      phoneNormalized,
      fullName,
      email,
      bankName,
      accountNumber,
      accountName,
      businessName,
      businessAddress,
      businessCAC,
      bvn,
      nin,
    };

    try {
      if (seller) {
        Object.assign(seller, sellerFields);
        await seller.save();
      } else {
        seller = await Seller.create(sellerFields);
      }
    } catch (err) {
      // Duplicate-key race: something else matched this jid between our
      // find and our write (e.g. a legacy record with no phoneNormalized
      // yet). Recover by updating that record instead of failing the
      // whole registration.
      if (err.code === 11000) {
        seller = await Seller.findOneAndUpdate(
          { jid },
          sellerFields,
          { new: true }
        );
      } else {
        throw err;
      }
    }

    console.log(
      `✅ Seller registered/updated: ${jid} | bvn: ${maskId(bvn)} | nin: ${maskId(nin)}`
    );

    // ---- RECONCILE WITH THE PENDING TRANSACTION VIA buyerJid ----
    // The buyer may have typed a different/mistaken phone number for the
    // seller than what the seller enters for themselves here - phone
    // matching alone can silently fail to link them (which then makes
    // payout resolution fail with "no bank details on file" even though
    // they're on file, just under an unlinked record). buyerJid is set on
    // the seller's conversation the moment they accept the invitation and
    // is always accurate, so use it as the authoritative link back to the
    // specific transaction they're being paid for.
    let catchUpTransaction = null;

    if (buyerJid) {
      const pendingTransaction = await Transaction.findOne({
        buyerJid,
        status: { $ne: "completed" },
      }).sort({ createdAt: -1 });

      if (pendingTransaction && pendingTransaction.sellerJid !== jid) {
        pendingTransaction.sellerJid = jid;
        pendingTransaction.sellerPhone = phone;
        await pendingTransaction.save();
        console.log(
          `Linked seller ${jid} to transaction ${pendingTransaction.transactionId} via buyerJid`
        );
      }

      if (
        pendingTransaction &&
        pendingTransaction.paymentStatus === "paid" &&
        pendingTransaction.status === "funds_held"
      ) {
        catchUpTransaction = pendingTransaction;
      }
    }

    // If the buyer had already paid while this seller was still mid
    // registration, don't leave them hanging on "you'll be notified once
    // the buyer pays" - prompt them for the delivery date right now, on
    // their real live session (sellerChatJid / from), since we now know
    // it for certain.
    if (catchUpTransaction) {
      const liveJid = sellerChatJid || jid;

      await sendWhatsAppMessage(
        liveJid,
        `*Escrow Payment Confirmed*

TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

🆔 Transaction: ${catchUpTransaction.transactionId}
Item: ${catchUpTransaction.itemDescription}
Amount: ₦${Number(catchUpTransaction.amount).toLocaleString()}

Please reply with the delivery date first.

Example:
24th July 2026`
      );

      await setBotState(liveJid, "SELLER_WAITING_DELIVERY_DATE", {
        transactionId: catchUpTransaction.transactionId,
        buyerJid: catchUpTransaction.buyerJid,
        sellerPhone: phone,
        sellerJid: jid,
        itemDescription: catchUpTransaction.itemDescription,
        amount: catchUpTransaction.amount,
      });
    }

 if (seller.verificationStatus === "pending") {
  try {
    console.log("[registerSeller] about to notify admins");
    await notifyAdminsOfNewSeller(seller);
    console.log("[registerSeller] admin notification done");
  } catch (notifyError) {
    console.error("[registerSeller] notifyAdminsOfNewSeller failed:");
    console.error(notifyError);
    console.error(notifyError.stack);
    throw notifyError; // keep throwing for now so we can see the real cause
  }
}

    return res.status(200).json({
      success: true,
      sellerId: seller._id,
      caughtUpTransactionId: catchUpTransaction?.transactionId || null,
    });
  } catch (error) {
    console.error("registerSeller FULL error:");
console.error(error);
console.error(error.stack);
    return res.status(500).json({ success: false, message: "Could not register seller" });
  }
};

// GET SELLER BY JID (used by the bot to check if already registered)
exports.getSellerByJid = async (req, res) => {
  try {
    const seller = await Seller.findOne({ jid: req.params.jid }).select(
      "-bvn -nin"
    );

    if (!seller) {
      return res.status(404).json({ success: false, message: "Seller not found" });
    }

    return res.status(200).json({ success: true, seller });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// LIST SELLERS (admin)
exports.listSellers = async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status) filter.verificationStatus = status;
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { businessName: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const sellers = await Seller.find(filter).select("-bvn -nin").sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: sellers.length, sellers });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Confirm seller name on DB 
exports.getSellerByPhone = async (req, res) => {
  try {
    const rawPhone = req.params.phone;

    if (!rawPhone) {
      return res.status(400).json({
        success: false,
        message: "Phone is required",
      });
    }

    const phoneNormalized = normalizePhone(rawPhone);

    const seller = await Seller.findOne({
      $or: [
        { phoneNormalized },
        { phone: rawPhone },
      ],
    }).select("-bvn -nin");

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    return res.status(200).json({
      success: true,
      seller,
    });
  } catch (error) {
    console.log("getSellerByPhone error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Could not fetch seller by phone",
    });
  }
};


exports.getSellerByPhone = async (req, res) => {
  try {
    const phoneNormalized = normalizePhone(req.params.phone);

    const seller = await Seller.findOne({ phoneNormalized }).select("-bvn -nin");

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    return res.status(200).json({
      success: true,
      seller,
    });
  } catch (error) {
    console.error("getSellerByPhone error:", error);
    return res.status(500).json({
      success: false,
      message: "Could not fetch seller",
    });
  }
};


// GET SINGLE SELLER + THEIR TRANSACTIONS (admin)
exports.getSellerDetail = async (req, res) => {
  try {
    const seller = await Seller.findById(req.params.id);

    if (!seller) {
      return res.status(404).json({ success: false, message: "Seller not found" });
    }

    const transactions = await Transaction.find({
      $or: [{ sellerJid: seller.jid }, { sellerPhone: seller.phone }],
    }).sort({ createdAt: -1 });

    return res.status(200).json({ success: true, seller, transactions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// VERIFY / REJECT SELLER (admin)
exports.setSellerVerification = async (req, res) => {
  try {
    const { status, adminPhone, rejectionReason } = req.body;

    if (!["verified", "rejected", "pending"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const seller = await Seller.findByIdAndUpdate(
      req.params.id,
      {
        verificationStatus: status,
        verifiedAt: status === "verified" ? new Date() : null,
        verifiedBy: adminPhone || null,
        rejectionReason: status === "rejected" ? rejectionReason || null : null,
      },
      { new: true }
    ).select("-bvn -nin");

    if (!seller) {
      return res.status(404).json({ success: false, message: "Seller not found" });
    }

    if (seller.jid) {
      if (status === "verified") {
        await sendWhatsAppMessage(
          seller.jid,
          `✅ You're approved!

TRUZT has verified your seller profile. You can now receive escrow payments from buyers - funds will be transferred to your bank account automatically once each transaction is completed.`
        );
      } else if (status === "rejected") {
        await sendWhatsAppMessage(
          seller.jid,
          `❌ Your TRUZT seller registration was not approved.${rejectionReason ? `\n\nReason: ${rejectionReason}` : ""}\n\nContact support if you'd like to appeal or correct any details.`
        );
      }
    }

    return res.status(200).json({ success: true, seller });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// SELLER ACCEPT
exports.acceptTransaction = async (req, res) => {
  try {
    const { transactionId } = req.body;

    const transaction = await Transaction.findOneAndUpdate(
      { transactionId },
      { status: "awaiting_payment" },
      { new: true }
    );

    if (!transaction) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    res.json({
      message: "Transaction accepted by seller",
      transaction,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// SELLER REJECT
exports.rejectTransaction = async (req, res) => {
  try {
    const { transactionId } = req.body;

    const transaction = await Transaction.findOneAndUpdate(
      { transactionId },
      { status: "cancelled" },
      { new: true }
    );

    res.json({
      message: "Transaction rejected",
      transaction,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};