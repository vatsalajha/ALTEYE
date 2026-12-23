/** Works chosen by India's members of parliament, and what was paid to whom. Get the rows with `node scripts/import/fetch.ts mplads`. */
import { readFileSync } from "node:fs";
import { calmName } from "../../src/core/names.ts";
import { categoryOf, type Rec, type Stage } from "../../src/core/record.ts";
import { clean, dmy, num, RAW, readRows, save } from "./lib.ts";

type Work = { WORK_RECOMMENDATION_DTL_ID: number; ACTIVITY_NAME: string; STATE_NAME: string; IDA_NAME: string; TENURE?: string; MP_NAME: string; WORK_DESCRIPTION?: string; RECOMMENDATION_DATE?: string; RECOMMENDED_AMOUNT?: number; SANCTION_AMOUNT?: number; SANCTION_DATE?: string; CONSTITUENCY?: string; WORK_STAGE?: string; ACTUAL_END_DATE?: string };
type Paid = { WORK_RECOMMENDATION_DTL_ID: number; VENDOR_NAME?: string; EXPENDITURE_DATE?: string; FUND_DISBURSED_AMT?: number; WORK_STATUS?: string };

const place = (s: string | undefined) => (s ? calmName(clean(s)).replace(/ ?\((sc|st)\)/i, (m) => ` ${m.trim().toUpperCase()}`) : undefined);
const seen = new Map<number, Rec>();
let odd = 0;
for (const house of ["ls", "rs"] as const) {
  const works = new Map<number, Work>();
  const approved = new Set<number>();
  for (const w of readRows<Work>(`mplads-${house}-recommended`)) works.set(w.WORK_RECOMMENDATION_DTL_ID, w);
  for (const w of readRows<Work>(`mplads-${house}-sanctioned`)) { works.set(w.WORK_RECOMMENDATION_DTL_ID, { ...works.get(w.WORK_RECOMMENDATION_DTL_ID), ...w }); approved.add(w.WORK_RECOMMENDATION_DTL_ID); }
  const done = new Map(readRows<Work>(`mplads-${house}-completed`).map((w) => [w.WORK_RECOMMENDATION_DTL_ID, w]));
  const paid = new Map<number, Paid[]>();
  for (const p of readRows<Paid>(`mplads-${house}-paid`)) paid.set(p.WORK_RECOMMENDATION_DTL_ID, [...(paid.get(p.WORK_RECOMMENDATION_DTL_ID) ?? []), p]);
  for (const [id, w] of works) {
    const bills = (paid.get(id) ?? []).filter((p) => num(p.FUND_DISBURSED_AMT)).map((p) => ({ to: p.VENDOR_NAME ? calmName(clean(p.VENDOR_NAME)) : undefined, on: dmy(p.EXPENDITURE_DATE), amount: num(p.FUND_DISBURSED_AMT)! })).sort((a, b) => ((a.on ?? "") < (b.on ?? "") ? -1 : 1));
    const kind = clean(w.ACTIVITY_NAME.replace(/^WS\/[^ ]* ?-?/, "").replace(/^[\d.]+ /, ""));
    const said = clean(w.WORK_DESCRIPTION ?? "");
    const title = said.length > 8 ? (said === said.toUpperCase() ? calmName(said) : said) : kind;
    const ok = approved.has(id);
    const stage: Stage = done.has(id) ? "finished" : bills.length ? "underway" : ok ? "awarded" : "planned";
    const guess = categoryOf(kind);
    const total = bills.reduce((n, b) => n + b.amount, 0);
    if (!w.MP_NAME) odd++;
    seen.set(id, {
      id: `in-mplads/${id}`, source: "in-mplads", country: "IN", title, category: guess === "other" ? categoryOf(title) : guess, stage,
      buyer: "Members of Parliament Local Area Development Scheme", office: `${calmName(clean(w.IDA_NAME.replace(/\(.*$/, "")))} district authority`, region: calmName(clean(w.STATE_NAME)), place: house === "rs" ? undefined : place(w.CONSTITUENCY),
      currency: "INR", reserved: num(ok ? w.SANCTION_AMOUNT : w.RECOMMENDED_AMOUNT), paid: total ? Math.round(total * 100) / 100 : undefined, payments: bills.length ? bills : undefined,
      announced: dmy(w.RECOMMENDATION_DATE), awardedOn: ok ? dmy(w.SANCTION_DATE) : undefined, ended: dmy(done.get(id)?.ACTUAL_END_DATE), suppliers: [...new Set(bills.map((b) => b.to).filter((x): x is string => !!x))],
      chosenBy: w.MP_NAME ? calmName(clean(w.MP_NAME)) : undefined, fund: house === "ls" ? (w.TENURE ?? "Lok Sabha") : "Rajya Sabha", ref: /^(WS\/[^ -]*(?:-\d{4}\/\d+)?)/.exec(w.ACTIVITY_NAME)?.[1] ?? String(id), url: "https://mplads.mospi.gov.in/",
    });
  }
}
console.log(`${odd} works without an MP's name`);
save("in-mplads", readFileSync(`${RAW}mplads-rs-paid.date`, "utf8").trim(), [...seen.values()]);
