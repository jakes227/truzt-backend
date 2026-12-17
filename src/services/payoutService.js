// const axios = require("axios");

// const FLW_BASE_URL = "https://api.flutterwave.com/v3";

// let bankListCache = null;
// let bankListCacheAt = 0;
// const BANK_LIST_TTL_MS = 60 * 60 * 1000; // 1 hour

// async function getNigerianBanks() {
//   const now = Date.now();

//   if (bankListCache && now - bankListCacheAt < BANK_LIST_TTL_MS) {
//     return bankListCache;
//   }

//   const response = await axios.get(`${FLW_BASE_URL}/banks/NG`, {
//     headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` },
//   });

//   bankListCache = response.data?.data || [];
//   bankListCacheAt = now;
//   return bankListCache;
// }

// function normalize(str) {
//   return String(str || "")
//     .toLowerCase()
//     .replace(/[^a-z0-9]/g, "");
// }

// // Seller typed their bank name freeform in WhatsApp ("Opay", "GTBank", "Access Bank"),
// // so match it against Flutterwave's official bank list as forgivingly as we reasonably can.
// async function resolveBankCode(bankNameInput) {
//   const banks = await getNigerianBanks();
//   const target = normalize(bankNameInput);

//   if (!target) return null;

//   // 1. exact normalized match
//   let match = banks.find((b) => normalize(b.name) === target);
//   if (match) return match;

//   // 2. one contains the other (handles "Opay" vs "OPay Digital Services Limited")
//   match = banks.find(
//     (b) => normalize(b.name).includes(target) || target.includes(normalize(b.name))
//   );
//   if (match) return match;

//   return null;
// }

// // Returns { success, transferId, transferReference, rawStatus } or throws with a
// // human-readable message on failure (bad bank match, Flutterwave rejecting the call, etc).
// async function initiateSellerPayout({ seller, amount, narration, reference }) {
//   const bank = await resolveBankCode(seller.bankName);

//   if (!bank) {
//     const error = new Error(
//       `Could not match bank name "${seller.bankName}" to a known Nigerian bank code. This needs manual review.`
//     );
//     error.code = "BANK_NOT_RESOLVED";
//     throw error;
//   }

//   try {
//     const response = await axios.post(
//       `${FLW_BASE_URL}/transfers`,
//       {
//         account_bank: bank.code,
//         account_number: seller.accountNumber,
//         amount,
//         currency: "NGN",
//         narration,
//         reference,
//       },
//       {
//         headers: {
//           Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
//           "Content-Type": "application/json",
//         },
//       }
//     );

//     const data = response.data?.data;

//     return {
//       success: true,
//       transferId: data?.id,
//       transferReference: data?.reference || reference,
//       rawStatus: data?.status, // typically "NEW" - final result arrives via webhook
//     };
//   } catch (error) {
//     const flwMessage =
//       error.response?.data?.message || error.message || "Unknown transfer error";
//     const wrapped = new Error(flwMessage);
//     wrapped.code = "TRANSFER_REQUEST_FAILED";
//     throw wrapped;
//   }
// }


// module.exports = { initiateSellerPayout, resolveBankCode };

const axios = require("axios");

const PAYSTACK_BASE_URL = process.env.PAYSTACK_BASE_URL || "https://api.paystack.co";

function authHeaders() {
  return {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    "Content-Type": "application/json",
  };
}

let bankListCache = null;
let bankListCacheAt = 0;
const BANK_LIST_TTL_MS = 60 * 60 * 1000; // 1 hour

async function getNigerianBanks() {
  const now = Date.now();

  if (bankListCache && now - bankListCacheAt < BANK_LIST_TTL_MS) {
    return bankListCache;
  }

  const response = await axios.get(`${PAYSTACK_BASE_URL}/bank?currency=NGN`, {
    headers: authHeaders(),
  });

  bankListCache = response.data?.data || [];
  bankListCacheAt = now;
  return bankListCache;
}

function normalize(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// Generic banking words that add noise to matching without identifying which
// bank it actually is - e.g. "opay bank" vs Paystack's official listing
// "OPay Digital Services Limited" share only the word "opay" once these are
// stripped out. Comparing whole strings (old approach) breaks the moment
// either side has extra words like these; comparing meaningful tokens fixes
// it without needing exact wording.
const BANK_NOISE_WORDS = new Set([
  "bank", "banks", "plc", "limited", "ltd", "nigeria", "nig",
  "mfb", "microfinance", "digital", "services", "service",
  "financial", "finance", "company", "co", "the", "of",
]);

function meaningfulTokens(str) {
  return String(str || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !BANK_NOISE_WORDS.has(word));
}

// Common Nigerian bank nicknames/abbreviations that don't share any letters
// with their official registered name, so no amount of token-matching against
// "GTBank" would ever find "Guaranty Trust Bank" on its own. Maps a normalized
// alias to a search term that DOES appear in the official Paystack listing.
const BANK_ALIASES = {
  gtbank: "guaranty trust",
  gtb: "guaranty trust",
  uba: "united bank africa",
  fcmb: "first city monument",
  fbn: "first bank nigeria",
  firstbank: "first bank nigeria",
  eco: "ecobank",
  sterling: "sterling bank",
  polaris: "polaris bank",
  wema: "wema bank",
  alat: "wema bank",
  union: "union bank",
  keystone: "keystone bank",
  fidelity: "fidelity bank",
  stanbic: "stanbic ibtc",
  ibtc: "stanbic ibtc",
  heritage: "heritage bank",
  providus: "providus bank",
  titan: "titan trust",
  jaiz: "jaiz bank",
  suntrust: "suntrust bank",
  globus: "globus bank",
  parallex: "parallex bank",
  premiumtrust: "premium trust",
  signature: "signature bank",
  optimus: "optimus bank",
  citi: "citibank",
  standardchartered: "standard chartered",
  moniepoint: "moniepoint",
  palmpay: "palmpay",
  opay: "opay",
  kuda: "kuda",
  vfd: "vfd",
  rubies: "rubies",
  sparkle: "sparkle",
};

function applyBankAlias(input) {
  const key = normalize(input);
  return BANK_ALIASES[key] || input;
}

// Seller typed their bank name freeform in WhatsApp ("Opay", "GTBank", "Access Bank"),
// so match it against Paystack's official bank list as forgivingly as we reasonably can.
async function resolveBankCode(bankNameInput) {
  const banks = await getNigerianBanks();
  const aliasedInput = applyBankAlias(bankNameInput);
  const target = normalize(aliasedInput);

  if (!target) return null;

  // 1. exact normalized match
  let match = banks.find((b) => normalize(b.name) === target);
  if (match) return match;

  // 2. one whole normalized string contains the other (handles "Opay" vs
  // "OPay" with just a casing/spacing difference)
  match = banks.find(
    (b) => normalize(b.name).includes(target) || target.includes(normalize(b.name))
  );
  if (match) return match;

  // 3. token-based match with noise words stripped (handles "opay bank" vs
  // "OPay Digital Services Limited" - neither whole string contains the
  // other, but "opay" survives in both once "bank"/"digital"/"services"/
  // "limited" are filtered out).
  const targetTokens = meaningfulTokens(aliasedInput);

  if (targetTokens.length > 0) {
    const candidates = banks
      .map((b) => ({ bank: b, tokens: meaningfulTokens(b.name) }))
      .filter(({ tokens }) =>
        targetTokens.every((t) => tokens.some((bt) => bt === t || bt.includes(t) || t.includes(bt)))
      );

    if (candidates.length === 1) {
      return candidates[0].bank;
    }

    if (candidates.length > 1) {
      // Ambiguous - e.g. multiple banks sharing a common word. Prefer the
      // shortest bank name as the most likely "plain" match, but log the
      // alternatives so a false match is easy to spot during manual review.
      candidates.sort((a, b) => a.bank.name.length - b.bank.name.length);
      console.log(
        `⚠️ Ambiguous bank match for "${bankNameInput}" - candidates: ${candidates
          .map((c) => c.bank.name)
          .join(", ")} - picked "${candidates[0].bank.name}"`
      );
      return candidates[0].bank;
    }
  }

  console.log(
    `❌ No bank match at all for "${bankNameInput}" against ${banks.length} Paystack-listed banks - this seller's bank field needs manual correction (e.g. a misspelling or an unlisted institution).`
  );

  return null;
}

// Paystack requires a "transfer recipient" to exist before you can send money
// to it - unlike Flutterwave's single-call transfer. We don't cache/reuse
// recipient codes across transactions (a seller's bank details could change
// between sales), so this runs on every payout. Returns the recipient_code.
async function createTransferRecipient({ seller, bankCode }) {
  const response = await axios.post(
    `${PAYSTACK_BASE_URL}/transferrecipient`,
    {
      type: "nuban",
      name: seller.accountName || seller.fullName,
      account_number: seller.accountNumber,
      bank_code: bankCode,
      currency: "NGN",
    },
    { headers: authHeaders() }
  );

  const recipientCode = response.data?.data?.recipient_code;

  if (!recipientCode) {
    const error = new Error("Paystack did not return a recipient_code for this seller");
    error.code = "RECIPIENT_CREATE_FAILED";
    throw error;
  }

  return recipientCode;
}

// Returns { success, transferId, transferReference, rawStatus } or throws with a
// human-readable message on failure (bad bank match, Paystack rejecting the call, etc).
async function initiateSellerPayout({ seller, amount, narration, reference }) {
  const bank = await resolveBankCode(seller.bankName);

  if (!bank) {
    const error = new Error(
      `Could not match bank name "${seller.bankName}" to a known Nigerian bank code. This needs manual review.`
    );
    error.code = "BANK_NOT_RESOLVED";
    throw error;
  }

  let recipientCode;
  try {
    recipientCode = await createTransferRecipient({ seller, bankCode: bank.code });
  } catch (error) {
    const psMessage =
      error.response?.data?.message || error.message || "Unknown recipient error";
    const wrapped = new Error(psMessage);
    wrapped.code = "RECIPIENT_CREATE_FAILED";
    throw wrapped;
  }

  try {
    // Paystack amounts are in kobo (smallest currency unit) - multiply Naira by 100.
    const response = await axios.post(
      `${PAYSTACK_BASE_URL}/transfer`,
      {
        source: "balance",
        amount: Math.round(amount * 100),
        recipient: recipientCode,
        reason: narration,
        reference,
      },
      { headers: authHeaders() }
    );

    const data = response.data?.data;

    return {
      success: true,
      transferId: data?.id,
      transferReference: data?.reference || reference,
      rawStatus: data?.status, // typically "pending" or "success" - final result also arrives via webhook
    };
  } catch (error) {
    const psMessage =
      error.response?.data?.message || error.message || "Unknown transfer error";
    const wrapped = new Error(psMessage);
    wrapped.code = "TRANSFER_REQUEST_FAILED";
    throw wrapped;
  }
}

module.exports = { initiateSellerPayout, resolveBankCode };
