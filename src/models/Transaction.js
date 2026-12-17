const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      unique: true,
      required: true,
    },

    buyerPhone: {
      type: String,
      required: true,
    },

    sellerPhone: {
      type: String,
      required: true,
    },

    buyerJid: {
      type: String,
      default: null,
    },

    sellerJid: {
      type: String,
      default: null,
    },

    itemDescription: {
      type: String,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },

    // Seller-side fee (1.5%), deducted from the payout at release time.
    platformFee: {
      type: Number,
      default: 0,
    },

    // Buyer-side fee (1.5%), added on top of `amount` at checkout.
    buyerFee: {
      type: Number,
      default: 0,
    },

    // What the buyer actually pays = amount + buyerFee. This is the figure
    // sent to Paystack and the figure verified against the Paystack payment.
    buyerTotal: {
      type: Number,
      default: 0,
    },

    paymentReference: {
      type: String,
      default: null,
    },

    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "paid", "failed"],
      default: "unpaid",
    },

    paymentVerified: {
      type: Boolean,
      default: false,
    },

    paidAt: {
      type: Date,
      default: null,
    },

    releasedAt: {
      type: Date,
      default: null,
    },

    // ---- SELLER PAYOUT (real bank transfer) TRACKING ----
    // This is deliberately separate from `status` above: `status` tracks the
    // business/escrow lifecycle (has the buyer confirmed delivery?), while
    // these track whether the actual bank transfer to the seller succeeded.
    payoutAmount: {
      type: Number,
      default: null,
    },

    transferReference: {
      type: String,
      default: null,
    },

    transferId: {
      type: String,
      default: null,
    },

    transferStatus: {
      type: String,
      enum: ["not_initiated", "processing", "successful", "failed"],
      default: "not_initiated",
    },

    transferFailureReason: {
      type: String,
      default: null,
    },

    transferredAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: [
        "pending_seller_acceptance",
        "awaiting_payment",
        "funds_held",
        "in_delivery",
        "completed",
        "disputed",
        "cancelled",
      ],
      default: "pending_seller_acceptance",
    },

    previousStatus: {
      // Stores the status this transaction was in before an admin froze it,
      // so unfreezing can restore it correctly.
      type: String,
      default: null,
    },

    dispatchDate: {
      type: Date,
      default: null,
    },

    expectedArrivalDate: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Transaction", transactionSchema);