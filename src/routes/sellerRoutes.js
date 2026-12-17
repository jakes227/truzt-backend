const express = require("express");
const router = express.Router();

const {
  acceptTransaction,
  rejectTransaction,
  registerSeller,
  getSellerByJid,
  getSellerByPhone,
  listSellers,
  getSellerDetail,
  setSellerVerification,
} = require("../controllers/sellerController");

const { protectAdmin } = require("../middleware/authMiddleware");

router.post("/accept", acceptTransaction);
router.post("/reject", rejectTransaction);

// used by the WhatsApp bot - not admin-only
router.post("/register", registerSeller);
router.get("/by-jid/:jid", getSellerByJid);
router.get("/by-phone/:phone", getSellerByPhone);

// admin-facing
router.get("/", protectAdmin, listSellers);
router.get("/by-phone/:phone", getSellerByPhone);
router.get("/:id", protectAdmin, getSellerDetail);
router.patch("/:id/verification", protectAdmin, setSellerVerification);

module.exports = router;