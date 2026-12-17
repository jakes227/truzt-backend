const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
    },

    name: {
      type: String,
    },

    role: {
      type: String,
      enum: ["buyer", "seller", "both"],
      default: "both",
    },

    trustScore: {
      type: Number,
      default: 100,
    },

    totalTransactions: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);