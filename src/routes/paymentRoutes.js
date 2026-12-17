// const express = require("express");
// const router = express.Router();

// const {
//   initializePayment,
//   verifyPayment,
//   flutterwaveWebhook,
//   getSellerTransactions,
//   releasePaymentToSeller,
//   retryPayout,
//   paymentCallback,
// } = require("../controllers/paymentController");
// const { protectAdmin } = require("../middleware/authMiddleware");

// router.post("/initialize", initializePayment);
// router.get("/verify/:reference", verifyPayment);
// router.post("/webhook", flutterwaveWebhook);
// router.get("/seller/:sellerPhone", getSellerTransactions);

// // used by the bot when the buyer confirms delivery - not admin-only
// router.post("/release", releasePaymentToSeller);

// // manual admin actions
// router.post("/admin/release", protectAdmin, releasePaymentToSeller);
// router.post("/admin/retry-payout", protectAdmin, retryPayout);

// router.get("/callback", paymentCallback);

// module.exports = router;




const express = require("express");
const router = express.Router();

const {
  initializePayment,
  verifyPayment,
  paystackWebhook,
  getSellerTransactions,
  releasePaymentToSeller,
  retryPayout,
  paymentCallback,
} = require("../controllers/paymentController");
const { protectAdmin } = require("../middleware/authMiddleware");

router.post("/initialize", initializePayment);
router.get("/verify/:reference", verifyPayment);
router.post("/webhook", paystackWebhook);
router.get("/seller/:sellerPhone", getSellerTransactions);

// used by the bot when the buyer confirms delivery - not admin-only
router.post("/release", releasePaymentToSeller);

// manual admin actions
router.post("/admin/release", protectAdmin, releasePaymentToSeller);
router.post("/admin/retry-payout", protectAdmin, retryPayout);

router.get("/callback", paymentCallback);

module.exports = router;