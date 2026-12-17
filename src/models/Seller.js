const mongoose = require("mongoose");
const { normalizePhone } = require("../utils/phone");

// NOTE ON SENSITIVE DATA:
// bvn and nin are Nigerian national ID numbers - highly sensitive PII.
// This schema stores them in plaintext for now to unblock the feature,
// but before going live you should:
//   1. Restrict any route that returns these fields to admin-only auth.
//   2. Consider field-level encryption (e.g. mongoose-encryption, or
//      encrypting before save and decrypting only when an admin needs it).
//   3. Never log full bvn/nin values (see sellerController.js - logs are
//      masked there already).
const sellerSchema = new mongoose.Schema(
  {
    jid: {
      // Phone-number-based WhatsApp JID (e.g. "234...@s.whatsapp.net").
      // NOTE: this is NOT necessarily the JID the seller actually chats
      // from - WhatsApp/Baileys often routes real conversations through a
      // separate "@lid" identity. Use sellerChatJid below for anything that
      // sends a message or sets bot state, since that's captured directly
      // from the seller's real incoming messages during registration.
      type: String,
      required: true,
      unique: true,
    },

    sellerChatJid: {
      // The JID the seller's messages actually arrive from (captured live
      // from msg.key.remoteJid during registration - see sellerHandler.js).
      // This is what every WhatsApp send / bot-state update should target.
      type: String,
    },

    phone: {
      type: String,
      required: true,
    },

    // Last 10 digits of `phone`, kept in sync automatically. Use this field
    // (not `phone` or `jid`) whenever you need to match "is this the same
    // seller" across parts of the app, since WhatsApp JIDs and raw phone
    // strings come in inconsistent formats.
    phoneNormalized: {
      type: String,
      index: true,
    },

    fullName: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      required: true,
    },

    bankName: {
      type: String,
      required: true,
    },

    accountNumber: {
      type: String,
      required: true,
    },

    accountName: {
      type: String,
      required: true,
    },

    businessName: {
      type: String,
      required: true,
    },

    businessAddress: {
      type: String,
      required: true,
    },

    businessCAC: {
      type: String,
      default: null,
    },

    bvn: {
      type: String,
      required: true,
    },

    nin: {
      type: String,
      required: true,
    },

    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    verifiedBy: {
      // admin phone/id who approved this seller
      type: String,
      default: null,
    },

    rejectionReason: {
      type: String,
      default: null,
    },

    totalTransactions: {
      type: Number,
      default: 0,
    },

    totalCompletedTransactions: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);


sellerSchema.pre("save", function () {
  if (this.isModified("phone")) {
    this.phoneNormalized = normalizePhone(this.phone);
  }
});

module.exports = mongoose.model("Seller", sellerSchema);
