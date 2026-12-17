//  const express = require("express");
// const cors = require("cors");
// const dotenv = require("dotenv");
// const path = require("path");

// const connectDB = require("./config/db");
// const transactionRoutes = require("./routes/transactionRoutes");
// const sellerRoutes = require("./routes/sellerRoutes");
// const paymentRoutes = require("./routes/paymentRoutes");
// const authRoutes = require("./routes/authRoutes");
// const whatsappController = require("./controllers/whatsappController");

// dotenv.config();
// connectDB();

// const app = express();

// app.use(cors());
// app.use(express.json());

// /* =========================
//    ROUTES (NORMAL API)
// ========================= */
// app.use("/api/transactions", transactionRoutes);
// app.use("/api/seller", sellerRoutes);
// app.use("/api/payments", paymentRoutes);
// app.use("/api/auth", authRoutes);

// /* =========================
//    ADMIN DASHBOARD (static)
// ========================= */
// app.use("/admin", express.static(path.join(__dirname, "..", "public", "admin")));

// /* =========================
//    MARKETING LANDING PAGE (static)
// ========================= */
// app.use("/", express.static(path.join(__dirname, "..", "public", "landing")));

// /* =========================
//    WHATSAPP WEBHOOK
// ========================= */
// app.post("/webhook", whatsappController.handleIncomingMessage);

// app.get("/webhook", (req, res) => {
//   const verify_token = process.env.VERIFY_TOKEN;

//   const mode = req.query["hub.mode"];
//   const token = req.query["hub.verify_token"];
//   const challenge = req.query["hub.challenge"];

//   if (mode && token === verify_token) {
//     res.status(200).send(challenge);
//   } else {
//     res.sendStatus(403);
//   }
// });

// /* =========================
//    TEST ROUTE
// ========================= */
// app.get("/", (req, res) => {
//   res.send("TRUZT Backend Running 🚀");
// });

// module.exports = app;





 const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");

const connectDB = require("./config/db");
const transactionRoutes = require("./routes/transactionRoutes");
const sellerRoutes = require("./routes/sellerRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const authRoutes = require("./routes/authRoutes");
const whatsappController = require("./controllers/whatsappController");

dotenv.config();
connectDB();

const app = express();

app.use(cors());
// Paystack webhook signatures are computed over the exact raw request bytes,
// which are gone once express.json() parses them into an object. The
// `verify` callback runs before parsing and lets us stash the raw buffer on
// the request for paymentController.js's paystackWebhook to hash and compare.
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

/* =========================
   ROUTES (NORMAL API)
========================= */
app.use("/api/transactions", transactionRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/auth", authRoutes);

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "truzt-backend",
  });
});

/* =========================
   ADMIN DASHBOARD (static)
   Served at a secret path instead of the guessable "/admin", since that's
   one of the first paths every scanner/bot tries. This doesn't replace real
   auth (the JWT check in authMiddleware.js is still what actually protects
   the data) - it just stops the login page itself from being an easy,
   obvious target for automated brute-force attempts.
========================= */
const configuredAdminPanelPath = (process.env.ADMIN_PANEL_PATH || "/admin").trim();
const ADMIN_PANEL_PATH = configuredAdminPanelPath.startsWith("/")
  ? configuredAdminPanelPath
  : `/${configuredAdminPanelPath}`;
app.use(ADMIN_PANEL_PATH, express.static(path.join(__dirname, "..", "public", "admin")));

/* =========================
   MARKETING LANDING PAGE (static)
========================= */
app.use("/", express.static(path.join(__dirname, "..", "public", "landing")));

/* =========================
   WHATSAPP WEBHOOK
========================= */
app.post("/webhook", whatsappController.handleIncomingMessage);

app.get("/webhook", (req, res) => {
  const verify_token = process.env.VERIFY_TOKEN;

  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode && token === verify_token) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

/* =========================
   TEST ROUTE
========================= */
app.get("/", (req, res) => {
  res.send("TRUZT Backend Running 🚀");
});

module.exports = app;
