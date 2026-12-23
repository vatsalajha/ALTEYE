import type { Metadata } from "next";
import Link from "next/link";
import { Flag } from "lucide-react";
import { count } from "@/components/parts";
import { FLAGS, FLAG_CODES, type FlagCode } from "@/core/flags";
import { BOOK_IDS, sheet } from "@/server/records";

export const metadata: Metadata = { title: "Warning signs", description: "Every rule this site uses to point at a contract, with the ordinary explanation beside it." };
const RULE: Record<FlagCode, string> = {
  "one-bidder": "The published list of bids holds one firm.", "rivals-out": "Two or more firms bid, and all but the winner were rejected on papers, fees or technical grounds.", "near-estimate": "The award is within 0.1% of the office's own figure.",
  "above-estimate": "The award is more than 0.1% above the estimate. Awards under a third or over twice the estimate are left out, because they are usually unit rates or typing errors.", "short-window": "Seven days or fewer between publishing the tender and closing it.",
  "same-price": "The same office gave twenty or more contracts exactly this budget in the same year, of at least one million in local money. Where no budget is published, the price is used.", "big-share": "The winner holds a quarter or more of the office's contract value, and the office signed at least 20 contracts.", "no-name": "The source should name the contractor and does not.",
  "usual-losers": "Two or more firms bid. Each losing bidder has met this winner in ten or more contests in the same source, and has not won any of them.", "no-contest": "The published method is direct selection or single source.",
  revoked: "The source prints the word REVOKED beside the contractor's licence number.", instant: "The finish date is no more than three days after the approval date.", overpaid: "Published payments add up to more than 101% of the sum approved.", unpaid: "The work is listed as completed and no payment is listed for it.",
  overdue: "More than 30 days past the finish date on the day the source was read, and not marked as finished or stopped.", stalled: "Put forward more than 18 months before the source was read, with nothing to show it was finished.",
  "paid-ahead": "The share paid is more than 20 points above the share of work reported done.", barred: "The contractor's name and country, after tidying the spelling, match a firm on the World Bank's list of barred firms.",
};
export default function Signs() {
  const n = (c: FlagCode) => BOOK_IDS().reduce((a, b) => a + ((b === "WB" ? sheet(b) : sheet(b, b))?.flags[c]?.n ?? 0), 0);
  return (
    <main id="main" className="wrap stack-l">
      <div className="stack"><h1>Warning signs</h1><p className="measure">These are the only rules the site uses. They run the same way on every record, and no person or AI picks who gets one. A sign means &ldquo;ask about this&rdquo;. It does not mean anyone did anything wrong.</p></div>
      <div className="signs">{FLAG_CODES.filter((c) => n(c) > 0).map((c) => (
        <section className="sign panel" key={c} id={c} style={{ paddingLeft: 54 }}><Flag size={22} aria-hidden="true" style={{ left: 20, top: 24 }} />
          <h2 style={{ fontSize: "var(--t-l)" }}>{FLAGS[c].name}</h2>
          <p><strong>The rule:</strong> {RULE[c]}</p><p><strong>Why it matters:</strong> {FLAGS[c].why}</p><p><strong>When it is ordinary:</strong> {FLAGS[c].innocent}</p>
          <p><Link href={`/records?flag=${c}`}>{count(n(c))} records</Link></p>
        </section>))}</div>
      <section className="stack measure"><h2>What these signs cannot see</h2><p>A clean record is not a clean project. Bribes, fake bills and poor concrete leave no trace in a contract list. That is what <Link href="/report">reports from people on the spot</Link> and <Link href="/funds">open funds</Link> are for.</p><p>If a sign on your firm or office is based on a mistake in the source, ask the source to correct it. The correction will show here after the next import, beside the old value.</p></section>
    </main>
  );
}
