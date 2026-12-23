import type { Rec } from "./record.ts";

/**
 * Warning signs, computed from published figures alone. Each one is a question to ask, never a finding.
 * Every flag carries the ordinary explanation beside the worrying one, and both are always shown together.
 */
export type FlagCode = keyof typeof FLAGS;
export type Flag = { code: FlagCode; note: string };

export const FLAGS = {
  "one-bidder": { name: "Only one bidder", weight: 3, why: "With nobody to compete against, there is nothing holding the price down.", innocent: "Remote or specialised work can attract a single firm, and so can a small job.", ask: "How was the tender advertised, and to how many firms was it sent?" },
  "rivals-out": { name: "Every rival disqualified", weight: 3, why: "Several firms bid, but only the winner's price was ever compared. Technical grounds can be used to clear the field.", innocent: "Rivals do hand in incomplete papers, and rules may leave no choice but to reject them.", ask: "On what ground was each of the other bids rejected?" },
  "usual-losers": { name: "Same rivals always lose", weight: 3, why: "Every losing bidder here has met this winner at least ten times and never once beaten it. Firms can take turns, or bid high to make a chosen winner look fair.", innocent: "In a small district the same few firms meet often, and one of them may simply be cheaper.", ask: "Were the losing bids checked for signs that the bidders knew each other's prices?" },
  "no-contest": { name: "Chosen without competition", weight: 2, why: "The contract went straight to one firm, with no open contest.", innocent: "Rules allow this in emergencies, for small sums, or when only one firm can do the work.", ask: "What was the written reason for not holding an open competition?" },
  "near-estimate": { name: "Price lands on the estimate", weight: 1, why: "The winning price is within a tenth of a percent of the office's own figure. That can mean the figure was known.", innocent: "Many offices publish the estimate, and bidders often quote just under it.", ask: "Was the estimate published with the tender, and how was the winning price checked?" },
  "above-estimate": { name: "Awarded above the estimate", weight: 2, why: "The office agreed to pay more than it had worked out the job should cost.", innocent: "Estimates go out of date when prices of steel, fuel or cement rise.", ask: "Who approved paying more than the estimate, and for what reason?" },
  "short-window": { name: "Little time to bid", weight: 2, why: "A week or less is hard to meet for anyone who did not already know the job was coming.", innocent: "Emergency repairs and repeat tenders are allowed shorter periods.", ask: "Why was the bidding period this short, and who approved it?" },
  "same-price": { name: "Same price, again and again", weight: 2, why: "Real jobs differ in length, ground and materials. When one office gives many contracts the very same budget, the sum was probably set before the work was measured.", innocent: "Standard designs, such as a type of school building, can share one price.", ask: "Show the cost breakdown for each contract with this budget." },
  "big-share": { name: "One firm, large share", weight: 1, why: "This firm holds an unusually large part of everything the office has awarded.", innocent: "Some districts have few firms with the licence and machines for the work, and some leave most of it to a government agency.", ask: "How many firms were eligible for this office's contracts, and how many took part?" },
  "no-name": { name: "No contractor named", weight: 2, why: "Money was committed, but the published record does not say to whom.", innocent: "Offices sometimes do the work with their own staff, and some records are simply filled in late.", ask: "Who was paid for this work, and how were they chosen?" },
  overdue: { name: "Past its finish date", weight: 2, why: "The date for finishing has gone by and the work is not marked as complete.", innocent: "Extensions for weather or land disputes are often granted but not published.", ask: "Has more time been granted, on what ground, and has any penalty been charged?" },
  revoked: { name: "Licence since revoked", weight: 3, why: "The source marks this contractor's licence as revoked.", innocent: "The licence may have been taken away after this work, for something unrelated to it.", ask: "Has the finished work been inspected again since the licence was revoked?" },
  instant: { name: "Finished almost at once", weight: 2, why: "The work is marked finished within three days of being approved. That leaves little time to build anything.", innocent: "Buying a vehicle or a computer can be that quick, and some offices enter old approvals late.", ask: "On what dates did the work really start and end, and who inspected it?" },
  overpaid: { name: "Paid more than approved", weight: 3, why: "Published payments add up to more than the sum approved for the work.", innocent: "The approval may have been raised later without the website being updated.", ask: "Who approved the extra payment, and when?" },
  unpaid: { name: "Finished, but no payment shown", weight: 1, why: "The work is marked complete, yet no payment for it has been published.", innocent: "Bills are often settled months after the work is done.", ask: "Has the contractor been paid, how much, and on what date?" },
  stalled: { name: "No finish recorded", weight: 1, why: "The work was put forward long ago and nothing shows that it was completed.", innocent: "Small works are sometimes finished well before anyone updates the website.", ask: "What is the present state of the work, and when will it be finished?" },
  "paid-ahead": { name: "Paid ahead of the work", weight: 3, why: "The share of money paid is well above the share of work reported done.", innocent: "Contracts can allow an advance for machines and materials.", ask: "What was each payment for, and who certified the work behind it?" },
  barred: { name: "Name matches a barred firm", weight: 3, why: "A firm with the same name is on the World Bank's list of firms barred for fraud or corruption.", innocent: "Different firms share names. The bar may also have come after this contract, or ended before it.", ask: "Is this the same firm, and was its status checked before the award?" },
} as const;

export const FLAG_CODES = Object.keys(FLAGS) as FlagCode[];

/** What the rest of the data says about the office, the price and the firm. */
export type Context = {
  /** The day the source was last read. "Overdue" is judged against this, not today. */
  asOf: string;
  /** Contracts by the same office with exactly this budget in the same year, or this price where no budget is published. */
  samePrice?: number;
  /** The winner's part of the office's awards by value, and how many awards that rests on. */
  share?: number;
  shareOf?: number;
  /** Fewest times any losing bidder here has met this winner, when none of them ever beat it. */
  neverBeat?: number;
  /** Name on the World Bank list that the winner's name matches. */
  barred?: string;
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const span = (d: number) => (d >= 730 ? `${Math.floor(d / 365)} years` : d >= 60 ? `${Math.round(d / 30.4)} months` : `${d} ${d === 1 ? "day" : "days"}`);
const percent = (n: number) => `${n < 0.1 ? (n * 100).toFixed(1) : Math.round(n * 100)}%`;

/** Awards that are a rate per item, or a percentage, cannot be set against an estimate for the whole job. */
export const comparable = (r: Pick<Rec, "awarded" | "reserved">) => r.awarded !== undefined && !!r.reserved && r.awarded / r.reserved > 0.3 && r.awarded / r.reserved < 2;

export function flagsFor(r: Rec, c: Context): Flag[] {
  const out: Flag[] = [];
  const add = (code: FlagCode, note: string) => out.push({ code, note });

  if (r.bidders === 1) add("one-bidder", "One firm is listed as having bid.");
  else if (r.bids && r.bids.length > 1) {
    const out_ = r.bids.filter((b) => b.result === "disqualified").length;
    if (r.bids.some((b) => b.result === "won") && out_ === r.bids.length - 1) add("rivals-out", `${r.bids.length} firms bid. ${out_ === 1 ? "The other one was" : `All ${out_} others were`} rejected before prices were compared.`);
  }
  if (c.neverBeat && c.neverBeat >= 10) add("usual-losers", `The losing bidders have each faced this winner ${c.neverBeat} times or more and never won.`);
  if (r.method && /^(direct selection|single source|sole source|direct contracting)/i.test(r.method)) add("no-contest", `Published method: ${r.method.toLowerCase()}.`);
  if (comparable(r)) {
    const ratio = r.awarded! / r.reserved!;
    if (ratio > 1.001) add("above-estimate", `${percent(ratio - 1)} more than the office's estimate.`);
    else if (ratio >= 0.999) add("near-estimate", ratio === 1 ? "The award equals the estimate exactly." : `The award is ${(Math.abs(1 - ratio) * 100).toFixed(ratio > 0.9999 ? 4 : 3)}% away from the estimate.`);
  }
  if (r.announced && r.closes) {
    const d = days(r.announced, r.closes);
    if (d >= 0 && d <= 7) add("short-window", d === 0 ? "Bidding opened and closed on the same day." : `Bidding was open for ${span(d)}.`);
  }
  if (r.source === "ph-dpwh" && !r.suppliers.length && !["stopped", "planned", "tender"].includes(r.stage)) add("no-name", "The contractor field is empty at the source.");
  if (c.samePrice && c.samePrice >= 20) add("same-price", `This office gave ${c.samePrice.toLocaleString("en-US")} contracts exactly the same budget in one year.`);
  if (c.share && c.shareOf && c.share >= 0.25 && c.shareOf >= 20) add("big-share", `${percent(c.share)} of what this office has spent, across ${c.shareOf} contracts in all.`);
  if (r.due && r.due < c.asOf && r.stage === "underway") {
    const d = days(r.due, c.asOf);
    if (d > 30) add("overdue", `${span(d)} past its finish date when the source was read${r.progress === undefined ? "" : `, with ${Math.round(r.progress)}% reported done`}.`);
  } else if (["awarded", "underway"].includes(r.stage) && r.announced && r.source === "in-mplads") {
    const d = days(r.announced, c.asOf);
    if (d > 548) add("stalled", `Put forward ${span(d)} before the source was read.`);
  }
  if (r.revoked?.length) add("revoked", `Marked at the source: ${r.revoked.join(", ")}.`);
  if (r.source === "in-mplads" && r.reserved) {
    if (r.paid && r.paid > r.reserved * 1.01) add("overpaid", `${percent(r.paid / r.reserved - 1)} more was paid than approved.`);
    if (r.awardedOn && r.ended && days(r.awardedOn, r.ended) <= 3) { const d = days(r.awardedOn, r.ended); add("instant", d < 1 ? "Approved and finished on the same day." : `Finished ${span(d)} after it was approved.`); }
    if (r.stage === "finished" && !r.paid) add("unpaid", "Marked complete with no payment on record.");
  }
  if (r.paid !== undefined && r.awarded && r.progress !== undefined && r.stage === "underway") {
    const paid = r.paid / r.awarded;
    if (paid * 100 - r.progress > 20 && paid <= 1.5) add("paid-ahead", `${percent(paid)} paid with ${Math.round(r.progress)}% of the work reported done.`);
  }
  if (c.barred) add("barred", `Matches "${c.barred}".`);
  return out;
}

export const attention = (flags: Flag[]) => flags.reduce((n, f) => n + FLAGS[f.code].weight, 0);
