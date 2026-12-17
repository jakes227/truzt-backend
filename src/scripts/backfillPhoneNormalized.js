// Run this once from the truzt-backend folder:
//   node src/scripts/backfillPhoneNormalized.js
//
// Seller records created before the `phoneNormalized` field existed have
// it missing/null. That made them invisible to matching logic that looks
// up sellers by phoneNormalized - which caused re-registration attempts
// for those sellers to try inserting a second document with the same
// (unique) jid, and fail with a duplicate-key error.
//
// This script finds every seller missing phoneNormalized and fills it in
// from their existing `phone` field. Safe to run multiple times.

require("dotenv").config();
const mongoose = require("mongoose");
const Seller = require("../models/Seller");
const { normalizePhone } = require("../utils/phone");

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("✅ Connected to MongoDB");

  const sellers = await Seller.find({
    $or: [{ phoneNormalized: { $exists: false } }, { phoneNormalized: null }, { phoneNormalized: "" }],
  });

  console.log(`Found ${sellers.length} seller record(s) missing phoneNormalized.`);

  let updated = 0;
  for (const seller of sellers) {
    const normalized = normalizePhone(seller.phone);
    if (!normalized) {
      console.log(`⚠️ Skipping ${seller._id} - no usable phone value (${seller.phone})`);
      continue;
    }
    seller.phoneNormalized = normalized;
    await seller.save();
    updated++;
    console.log(`✔ ${seller._id} (${seller.fullName || seller.businessName || "unnamed"}) -> ${normalized}`);
  }

  console.log(`\nDone. Updated ${updated} of ${sellers.length} record(s).`);
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
