const SIGNS: Record<string, string> = { INR: "₹", PHP: "₱", USD: "$", BDT: "৳", NPR: "Rs ", PKR: "Rs ", LKR: "Rs ", IDR: "Rp ", EUR: "€", MYR: "RM ", THB: "฿", VND: "₫" };
const sign = (c: string) => SIGNS[c] ?? `${c} `;
const fmt = (n: number, digits: number) => n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const step = (n: number) => (n >= 100 ? 0 : n >= 10 ? 1 : 2);

/** Short and in the words people there use: lakh and crore for rupees in India, million and billion elsewhere. */
export function short(amount: number, currency: string): string {
  const s = sign(currency);
  if (currency === "INR") {
    if (amount >= 1e12) return `${s}${fmt(amount / 1e12, step(amount / 1e12))} lakh crore`;
    if (amount >= 1e7) return `${s}${fmt(amount / 1e7, step(amount / 1e7))} crore`;
    if (amount >= 1e5) return `${s}${fmt(amount / 1e5, step(amount / 1e5))} lakh`;
  } else {
    if (amount >= 1e12) return `${s}${fmt(amount / 1e12, step(amount / 1e12))} trillion`;
    if (amount >= 1e9) return `${s}${fmt(amount / 1e9, step(amount / 1e9))} billion`;
    if (amount >= 1e6) return `${s}${fmt(amount / 1e6, step(amount / 1e6))} million`;
  }
  return exact(amount, currency);
}

/** Every digit, grouped the way the country groups them. */
export const exact = (amount: number, currency: string): string =>
  `${sign(currency)}${amount.toLocaleString(currency === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: amount % 1 ? 2 : 0 })}`;
