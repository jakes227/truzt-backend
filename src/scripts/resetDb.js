const mongoose = require("mongoose");
const result = require("dotenv").config();

console.log("Dotenv error:", result.error);
console.log("Dotenv parsed keys:", result.parsed ? Object.keys(result.parsed) : "none");
console.log("CWD:", process.cwd());

const Seller = require("../models/Seller");
const Transaction = require("../models/Transaction");

async function reset() {
  console.log("Using URI:", process.env.MONGO_URI ? "found" : "NOT FOUND");

  await mongoose.connect(process.env.MONGO_URI);

  const sellerResult = await Seller.deleteMany({});
  console.log(`🗑️  Deleted ${sellerResult.deletedCount} sellers`);

  const transactionResult = await Transaction.deleteMany({});
  console.log(`🗑️  Deleted ${transactionResult.deletedCount} transactions`);

  console.log("✅ Database reset complete");
  await mongoose.disconnect();
  process.exit(0);
}

reset().catch((err) => {
  console.error("❌ Reset failed:", err);
  process.exit(1);
});