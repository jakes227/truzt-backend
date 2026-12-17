const sendMessage = require("../services/whatsappService");
const Transaction = require("../models/Transaction");

// simple memory (we will upgrade later to DB sessions)
const userState = {};

exports.handleIncomingMessage = async (req, res) => {
  console.log("🔥 POST /webhook HIT");
  console.log(JSON.stringify(req.body, null, 2));

  try {
    const message = req.body;
    const phone = message?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from;
    const text = message?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body;

    if (!phone || !text) {
      return res.sendStatus(200);
    }

    const userText = text.toLowerCase();

    if (userText === "hi") {
      await sendMessage(
        phone,
        `Welcome to TRUZT

*1*. Buy Safely
*2*. Check Transaction
*3*. Help`
      );
      return res.sendStatus(200);
    }

    if (userText === "1") {
      userState[phone] = { step: "seller_phone" };
      await sendMessage(phone, "Enter seller phone number:");
      return res.sendStatus(200);
    }

    if (userState[phone]?.step === "seller_phone") {
      userState[phone].sellerPhone = text;
      userState[phone].step = "item";
      await sendMessage(phone, "What are you buying?");
      return res.sendStatus(200);
    }

    if (userState[phone]?.step === "item") {
      userState[phone].item = text;
      userState[phone].step = "amount";
      await sendMessage(phone, "Enter amount:");
      return res.sendStatus(200);
    }

    if (userState[phone]?.step === "amount") {
      const data = userState[phone];
      const amount = Number(text);

      if (Number.isNaN(amount)) {
        await sendMessage(phone, "Please enter a valid numeric amount:");
        return res.sendStatus(200);
      }

      const transaction = await Transaction.create({
        transactionId: "TRZ-" + Date.now(),
        buyerPhone: phone,
        sellerPhone: data.sellerPhone,
        itemDescription: data.item,
        amount,
        platformFee: amount * 0.01,
        status: "pending_seller_acceptance",
      });

      delete userState[phone];

      await sendMessage(
        phone,
        `✅ Transaction Created!
ID: ${transaction.transactionId}

Waiting for seller approval...`
      );

      if (data?.sellerPhone) {
        await sendMessage(
          data.sellerPhone,
          `🔔 NEW TRUZT TRANSACTION

🛍 Item: ${data.item}
💰 Amount: ${amount}
🆔 ID: ${transaction.transactionId}

Do you want to accept this transaction?`
        );
      }

      return res.sendStatus(200);
    }

    await sendMessage(
      phone,
      "Sorry, I didn't understand that. Reply 'hi' to start a new flow."
    );
    return res.sendStatus(200);
  } catch (error) {
    console.error(error);
    return res.sendStatus(200);
  }
};
