require("dotenv").config();
const mongoose = require("mongoose");

const Transaction = require("../models/Transaction");
const Seller = require("../models/Seller");
// add other models here if you have them
// const Buyer = require("../models/Buyer");
// const BotState = require("../models/BotState");

async function clearDatabase() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ MongoDB connected");

    await Transaction.deleteMany({});
    console.log("🗑️ Transactions cleared");

    await Seller.deleteMany({});
    console.log("🗑️ Sellers cleared");

    // If you have more collections, clear them too:
    // await Buyer.deleteMany({});
    // await BotState.deleteMany({});

    console.log("✅ Database cleared successfully");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error clearing database:", error);
    process.exit(1);
  }
}

clearDatabase();