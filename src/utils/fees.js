// Single source of truth for TRUZT's escrow fee structure.
//
// - Buyer pays: item cost + 1.5% buyer fee (charged on top, at checkout).
// - Seller receives: item cost - 1.5% seller fee (deducted at payout).
//
// Both fees round to the nearest kobo (2dp) so the numbers charged/paid on
// Paystack always match exactly what's shown to buyer/seller.

const BUYER_FEE_RATE = 0.015;
const SELLER_FEE_RATE = 0.015;

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

function computeFees(amount) {
  const baseAmount = Number(amount);

  const buyerFee = round2(baseAmount * BUYER_FEE_RATE);
  const buyerTotal = round2(baseAmount + buyerFee);
  const platformFee = round2(baseAmount * SELLER_FEE_RATE);
  const payoutAmount = round2(baseAmount - platformFee);

  return { buyerFee, buyerTotal, platformFee, payoutAmount };
}

module.exports = { BUYER_FEE_RATE, SELLER_FEE_RATE, computeFees, round2 };
