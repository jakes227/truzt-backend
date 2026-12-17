// Run from the truzt-backend folder:
//   node src/scripts/relinkSellerToTransaction.js <transactionId> <sellerPhoneOrJid>
//
// Example:
//   node src/scripts/relinkSellerToTransaction.js TRZ-1783780331326 "+2349129954175"
//
// WHY THIS EXISTS
// A buyer can type a seller's phone number slightly wrong (or the seller
// registers with a different number than the buyer used to invite them).
// When that happens, the Transaction and the Seller record never get
// automatically linked, so payout resolution fails with "Seller has no
// bank details on file" even though the seller IS registered and verified
// - just under a record nothing points to.
//
// This script manually links a specific transaction to the correct,
// already-registered seller. After running it, use the "Retry payout"
// button in the admin dashboard for that transaction.

require("dotenv").config();
const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const Seller = require("../models/Seller");
const { normalizePhone } = require("../utils/phone");

async function main() {
  const [, , transactionId, sellerIdentifier] = process.argv;

  if (!transactionId || !sellerIdentifier) {
    console.log(
      'Usage: node src/scripts/relinkSellerToTransaction.js <transactionId> "<sellerPhoneOrJid>"'
    );
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("✅ Connected to MongoDB");

  const transaction = await Transaction.findOne({ transactionId });
  if (!transaction) {
    console.log(`❌ No transaction found with transactionId ${transactionId}`);
    process.exit(1);
  }

  const looksLikeJid = sellerIdentifier.includes("@");
  const normalized = normalizePhone(sellerIdentifier);

  const seller = await Seller.findOne(
    looksLikeJid
      ? { $or: [{ jid: sellerIdentifier }, { sellerChatJid: sellerIdentifier }] }
      : { $or: [{ phoneNormalized: normalized }, { phone: { $regex: `${normalized}$` } }] }
  );

  if (!seller) {
    console.log(`❌ No seller found matching "${sellerIdentifier}"`);
    process.exit(1);
  }

  console.log(`Found seller: ${seller.fullName} (${seller.jid})`);
  console.log(`Bank: ${seller.bankName} — ${seller.accountNumber} (${seller.accountName})`);

  console.log(
    `\nBefore: transaction.sellerJid=${transaction.sellerJid}, sellerPhone=${transaction.sellerPhone}`
  );

  transaction.sellerJid = seller.jid;
  transaction.sellerPhone = seller.phone;
  await transaction.save();

  console.log(
    `After:  transaction.sellerJid=${transaction.sellerJid}, sellerPhone=${transaction.sellerPhone}`
  );

  console.log(
    "\n✅ Linked. Go to the admin dashboard and click 'Retry payout' on this transaction."
  );

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("relinkSellerToTransaction failed:", err);
  process.exit(1);
});
