const Transaction = require("../models/Transaction");
const { computeFees } = require("../utils/fees");

// Generate TRZ ID
const generateTransactionId = () => {
  return "TRZ-" + Date.now();
};

exports.createTransaction = async (req, res) => {
  try {
    const {
      buyerPhone,
      sellerPhone,
      buyerJid,
      sellerJid,
      itemDescription,
      amount,
    } = req.body;

    const { buyerFee, buyerTotal, platformFee } = computeFees(amount);

    const transaction = await Transaction.create({
      transactionId: generateTransactionId(),
      buyerPhone,
      sellerPhone,
      buyerJid,
      sellerJid,
      itemDescription,
      amount,
      buyerFee,
      buyerTotal,
      platformFee,
      status: "pending_seller_acceptance",
      paymentStatus: "unpaid",
    });

    res.status(201).json({
      message: "Transaction created successfully",
      transaction,
    });
  } catch (error) {
    res.status(500).json({
      message: "Error creating transaction",
      error: error.message,
    });
  }
};

exports.getTransactionsByUser = async (req, res) => {
  try {
    const jid = decodeURIComponent(req.params.jid);

    const transactions = await Transaction.find({
      $or: [
        { buyerJid: jid },
        { sellerJid: jid },
      ],
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// LIST ALL TRANSACTIONS (admin)
exports.listTransactions = async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { transactionId: { $regex: search, $options: "i" } },
        { itemDescription: { $regex: search, $options: "i" } },
        { buyerPhone: { $regex: search, $options: "i" } },
        { sellerPhone: { $regex: search, $options: "i" } },
      ];
    }

    const transactions = await Transaction.find(filter).sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: transactions.length, transactions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET SINGLE TRANSACTION (admin)
exports.getTransactionDetail = async (req, res) => {
  try {
    const transaction = await Transaction.findOne({ transactionId: req.params.transactionId });

    if (!transaction) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }

    return res.status(200).json({ success: true, transaction });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// FREEZE TRANSACTION (admin) - e.g. during a dispute
exports.freezeTransaction = async (req, res) => {
  try {
    const transaction = await Transaction.findOne({ transactionId: req.params.transactionId });

    if (!transaction) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }

    if (transaction.status === "completed" || transaction.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: `Cannot freeze a transaction that is already ${transaction.status}`,
      });
    }

    if (transaction.status === "disputed") {
      return res.status(400).json({ success: false, message: "Transaction is already frozen" });
    }

    transaction.previousStatus = transaction.status;
    transaction.status = "disputed";
    await transaction.save();

    return res.status(200).json({ success: true, transaction });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// UNFREEZE TRANSACTION (admin) - restores whatever status it was in before freezing
exports.unfreezeTransaction = async (req, res) => {
  try {
    const transaction = await Transaction.findOne({ transactionId: req.params.transactionId });

    if (!transaction) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }

    if (transaction.status !== "disputed") {
      return res.status(400).json({ success: false, message: "Transaction is not currently frozen" });
    }

    transaction.status = transaction.previousStatus || "funds_held";
    transaction.previousStatus = null;
    await transaction.save();

    return res.status(200).json({ success: true, transaction });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};