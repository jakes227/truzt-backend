const express = require("express");
const router = express.Router();
 

const {
  createTransaction,
  getTransactionsByUser,
  listTransactions,
  getTransactionDetail,
  freezeTransaction,
  unfreezeTransaction,
} = require("../controllers/transactionController");

const { protectAdmin } = require("../middleware/authMiddleware");

// used by the WhatsApp bot - not admin-only
router.post("/", createTransaction);

router.get("/by-user/:jid", getTransactionsByUser);

// admin-facing
router.get("/", protectAdmin, listTransactions);
router.get("/:transactionId", protectAdmin, getTransactionDetail);
router.post("/:transactionId/freeze", protectAdmin, freezeTransaction);
router.post("/:transactionId/unfreeze", protectAdmin, unfreezeTransaction);

module.exports = router;