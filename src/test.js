require("dotenv").config();

const sendMessage = require("./services/whatsappService");

(async () => {
  try {
    const response = await sendMessage(
      "2348061748376",
      "🚀 Hello Jerry! Your WhatsApp Cloud API is working."
    );

    console.log(response);

    console.log("TOKEN:", process.env.WHATSAPP_TOKEN ? "Loaded ✅" : "Missing ❌");
console.log("PHONE_NUMBER_ID:", process.env.PHONE_NUMBER_ID);
  } catch (err) {
    console.error(err);
  }
})();