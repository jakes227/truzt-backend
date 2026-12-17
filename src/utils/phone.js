// Country-agnostic phone normalization/matching.
//
// Previously this returned "last 10 digits" as a canonical key, which was a
// Nigeria-only shortcut (Nigerian numbers are 10 digits after the leading 0
// or 234). That breaks the moment two different countries have numbers whose
// last 10 digits collide, or whose national number isn't 10 digits at all.
//
// Now we use libphonenumber-js to parse into full E.164 (e.g. "+2348061748376",
// "+254712345678", "+447911123456") and use THAT as the canonical key. It
// requires the input to include a "+" and country code somewhere upstream
// (the bot enforces this at input time - see phoneFormatter.js).
const { parsePhoneNumberFromString } = require("libphonenumber-js");

function normalizePhone(input) {
  const raw = String(input || "").trim();
  const phoneNumber = parsePhoneNumberFromString(raw);

  if (phoneNumber && phoneNumber.isValid()) {
    // E.164 digits only, no leading "+" - e.g. "2348061748376"
    return phoneNumber.number.replace("+", "");
  }

  // Fallback for old records saved before this migration, or malformed
  // input that slipped through - don't throw, just fall back to a
  // best-effort digit strip so lookups can still fall through to the
  // $or: [{ phone }, { jid }] matching already used in callers.
  return raw.replace(/\D/g, "");
}

function phoneToJid(input) {
  const raw = String(input || "").trim();
  const phoneNumber = parsePhoneNumberFromString(raw);

  if (phoneNumber && phoneNumber.isValid()) {
    return `${phoneNumber.number.replace("+", "")}@s.whatsapp.net`;
  }

  // Best-effort fallback - matches old behavior for already-clean JIDs/phones
  // that don't parse (e.g. someone hand-edited a DB record).
  return `${raw.replace(/\D/g, "")}@s.whatsapp.net`;
}

module.exports = { normalizePhone, phoneToJid };
