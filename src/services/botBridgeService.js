// const axios = require("axios");

// // Base URL of the truzt-whatsapp-bot process's internal bridge server
// // (see whatsapp-bot/services/internalServer.js). Must point at wherever
// // that process actually runs - NOT the backend itself.
// const BOT_INTERNAL_URL = process.env.BOT_INTERNAL_URL || "http://localhost:4001";

// const client = axios.create({
//   baseURL: BOT_INTERNAL_URL,
//   timeout: 10000,
//   headers: process.env.INTERNAL_API_KEY
//     ? { "x-internal-api-key": process.env.INTERNAL_API_KEY }
//     : {},
// });

// async function sendWhatsAppMessage(jid, message) {
//   if (!jid) return false;
//   try {
//     const response = await client.post("/internal/send", { jid, message });
//     return !!response.data?.success;
//   } catch (error) {
//     console.log("botBridgeService.sendWhatsAppMessage error:", error.response?.data || error.message);
//     return false;
//   }
// }

// async function setBotState(jid, state, data = {}) {
//   if (!jid) return false;
//   try {
//     const response = await client.post("/internal/state", { jid, state, data });
//     return !!response.data?.success;
//   } catch (error) {
//     console.log("botBridgeService.setBotState error:", error.response?.data || error.message);
//     return false;
//   }
// }

// async function clearBotState(jid) {
//   if (!jid) return false;
//   try {
//     const response = await client.post("/internal/state/clear", { jid });
//     return !!response.data?.success;
//   } catch (error) {
//     console.log("botBridgeService.clearBotState error:", error.response?.data || error.message);
//     return false;
//   }
// }

// async function sendSellerPaymentNotification(transaction) {
//   const sellerJid =
//     transaction.sellerJid ||
//     `${String(transaction.sellerPhone).replace(/\D/g, "")}@s.whatsapp.net`;

//   return sendWhatsAppMessage(
//     sellerJid,
//     `💰 *Escrow Payment Confirmed*

// TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

// 🆔 Transaction: ${transaction.transactionId}
// 📦 Item: ${transaction.itemDescription}
// 💵 Amount: ₦${Number(transaction.amount).toLocaleString()}

// You may now proceed with delivery according to the agreed transaction terms.

// Your funds will only be released after the buyer confirms delivery.`
//   );
// }

// module.exports = {
//   sendWhatsAppMessage,
//   sendSellerPaymentNotification,
//   setBotState,
//   clearBotState,
// };







const axios = require("axios");
const { phoneToJid } = require("../utils/phone");

// Base URL of the truzt-whatsapp-bot process's internal bridge server
// (see whatsapp-bot/services/internalServer.js). Must point at wherever
// that process actually runs - NOT the backend itself.
const BOT_INTERNAL_URL = process.env.BOT_INTERNAL_URL || "http://localhost:4001";

const client = axios.create({
  baseURL: BOT_INTERNAL_URL,
  timeout: 10000,
  headers: process.env.INTERNAL_API_KEY
    ? { "x-internal-api-key": process.env.INTERNAL_API_KEY }
    : {},
});

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// WhatsApp reconnect windows are common and usually resolve within a few
// seconds, so one retry after a short pause covers most transient failures
// (timeouts, connection resets) without piling up retries indefinitely.
async function postWithRetry(path, body, label) {
  const MAX_ATTEMPTS = 4;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await client.post(path, body);
      return response.data;
    } catch (error) {
      const isLastAttempt = attempt === MAX_ATTEMPTS;
      console.log(
        `botBridgeService.${label} error (attempt ${attempt}/${MAX_ATTEMPTS}):`,
        error.response?.data || error.message
      );
      if (isLastAttempt) {
        console.log(
          `🚨 botBridgeService.${label} FAILED after ${MAX_ATTEMPTS} attempts - jid: ${body?.jid}, this update was silently lost`
        );
        return null;
      }
      await delay(1500 * attempt);
    }
  }
  return null;
}

async function sendWhatsAppMessage(jid, message) {
  if (!jid) return false;
  const data = await postWithRetry("/internal/send", { jid, message }, "sendWhatsAppMessage");
  return !!data?.success;
}

async function setBotState(jid, state, data = {}) {
  if (!jid) return false;
  const result = await postWithRetry("/internal/state", { jid, state, data }, "setBotState");
  return !!result?.success;
}

async function clearBotState(jid) {
  if (!jid) return false;
  const result = await postWithRetry("/internal/state/clear", { jid }, "clearBotState");
  return !!result?.success;
}

async function sendSellerPaymentNotification(transaction) {
  const sellerJid =
    transaction.sellerChatJid ||
    transaction.sellerJid ||
    phoneToJid(transaction.sellerPhone);

  return sendWhatsAppMessage(
    sellerJid,
    `💰 *Escrow Payment Confirmed*

TRUZT has verified that the buyer's payment was successful and the funds are now securely held in escrow.

 Transaction: ${transaction.transactionId}
 Item: ${transaction.itemDescription}
 Amount: ₦${Number(transaction.amount).toLocaleString()}

You may now proceed with delivery according to the agreed transaction terms.

Your funds will only be released after the buyer confirms delivery.`
  );
}

module.exports = {
  sendWhatsAppMessage,
  sendSellerPaymentNotification,
  setBotState,
  clearBotState,
};

