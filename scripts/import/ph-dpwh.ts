/**
 * Philippine public works contracts from the Department of Public Works and Highways, collected by BetterGov.ph.
 * The list says where each project stands now. The detail file adds the budget ceiling, every bidder, dates and papers.
 * Get the first with `node scripts/import/fetch.ts dpwh`. This script downloads the second.
 */
import { asyncBufferFromFile, parquetReadObjects } from "hyparquet";
import { readFileSync } from "node:fs";
import { calmName, nameKey } from "../../src/core/names.ts";
import { categoryOf, type Rec, type Stage } from "../../src/core/record.ts";
import { clean, day, download, num, RAW, readRows, save } from "./lib.ts";

const STAGE: Record<string, Stage> = { Completed: "finished", "On-Going": "underway", "Not Yet Started": "awarded", Terminated: "stopped", "For Procurement": "planned" };
/** Many descriptions open with the budget programme they fall under. The job itself starts at the last verb that follows a break. */
const VERB = /(?:^|[-–:;,.] ?)((?:Proposed |Continuation of |Completion of )?(?:Construction|Rehabilitation|Repair|Improvement|Widening|Upgrading|Concreting|Completion|Installation|Preventive|Asphalt|Retrofitting|Replacement|Maintenance|Desilting|Dredging|Reconstruction|Reblocking|Drainage|Paving|Opening)\b.*)$/;
function work(text: string): string {
  if (!/^(Organizational Outcome|Oo ?-?\d|Convergence|Basic Infra|Sustainable|Network Dev|Asset Pres|Bridge Program|Flood Management Program|Local Program|Ensure Safe|Protect Lives|Buildings and Other)/i.test(text)) return text;
  let best = text;
  for (let from = 0; ;) {
    const m = VERB.exec(text.slice(from));
    if (!m || m[1]!.length < 25) return best;
    // "Construction / Maintenance of Flood Mitigation Structures" is still the programme.
    best = m[1]!;
    from += m.index + m[0].length - m[1]!.length + 1;
    if (!/^(Construction ?\/ ?Maintenance|Asphalt Overlay ?-|Preventive Maintenance ?-)/i.test(best)) return best;
  }
}

type Listed = { contractId: string; description: string; category: string; status: string; budget: number; progress: number; location: { province: string; region: string }; contractor: string; startDate: string; completionDate: string; infraYear: string; sourceOfFunds: string; latitude: number | null; longitude: number | null };
type Detail = { contractId: string; abc: string; awardAmount: string; advertisementDate: string; bidSubmissionDeadline: string; dateOfAward: string; expiryDate: Date | null; bidders: { name: string; participation: number; isWinner: boolean }[] | null } & Record<(typeof PAPERS)[number][0], string>;
const PAPERS = [["advertisement", "Invitation to bid"], ["programOfWork", "Programme of work"], ["engineeringDesign", "Engineering design"], ["noticeOfAward", "Notice of award"], ["contractAgreement", "Contract"], ["noticeToProceed", "Notice to proceed"]] as const;

/** "ABC BUILDERS (FORMERLY: ABC) (12345) (JV ID: JV-21-1)" is the firm "ABC Builders", licence 12345. */
const firm = (s: string) => calmName(clean(s).replace(/ ?\(JV ID:[^)]*\)/i, "").replace(/ ?\((\[REVOKED\] ?)?[\d -]*\)$/i, "").replace(/ ?\((formerly|formely|previously|for)[:. ].*$/i, "").trim());
const office = (s: string) => clean(s).replace(/ DEO$/, " District Engineering Office");

const file = await asyncBufferFromFile(await download("https://huggingface.co/datasets/bettergovph/dpwh-transparency-data/resolve/main/dpwh_transparency_data_all_details.parquet", "dpwh.parquet"));
const columns = ["contractId", "abc", "awardAmount", "advertisementDate", "bidSubmissionDeadline", "dateOfAward", "expiryDate", "bidders", ...PAPERS.map((p) => p[0])];
const details = new Map(((await parquetReadObjects({ file, columns })) as Detail[]).map((d) => [d.contractId, d]));

const out: Rec[] = [];
let newest = "";
for (const x of readRows<Listed>("dpwh-list")) {
  const d = details.get(x.contractId);
  const about = calmName(clean(x.description ?? "").replace(/;(?=\S)/g, "; "));
  const title = work(about);
  const stage = STAGE[x.status] ?? "awarded";
  const parts = (x.contractor ?? "").split(/ \/ (?=\S)/).filter((s) => s.trim());
  const suppliers = [...new Set(parts.map(firm))].filter(Boolean);
  const listed = (d?.bidders ?? []).filter((b) => b.name);
  // Joint bidders share one line at the source. Each firm gets its own here.
  const bids = listed.flatMap((b) => b.name.split(/ \/ (?=\S)/).map((name) => ({ name, isWinner: b.isWinner })));
  const won = new Set(suppliers.map(nameKey));
  const start = day(x.startDate);
  if (start && start > newest && start < "2027") newest = start;
  // Shares of a joint bid add up to 100, so the sum of all shares counts the bids. A few lists have a share missing.
  const separate = Math.max(1, Math.round(listed.reduce((n, b) => n + (b.participation || 100), 0) / 100));
  out.push({
    id: `ph-dpwh/${x.contractId}`, source: "ph-dpwh", country: "PH", title: title || "No description published", about: title === about ? undefined : about,
    category: categoryOf(title), stage, buyer: "Department of Public Works and Highways", office: office(x.location?.province ?? "") || undefined, region: x.location?.region || undefined,
    currency: "PHP", reserved: num(d?.abc) ?? (stage === "planned" ? num(x.budget) : undefined), awarded: stage === "planned" ? undefined : num(d?.awardAmount) ?? num(x.budget),
    progress: x.progress >= 0 && x.progress <= 100 ? x.progress : undefined,
    announced: day(d?.advertisementDate), closes: day(d?.bidSubmissionDeadline), awardedOn: day(d?.dateOfAward), starts: start, due: day(d?.expiryDate?.toISOString()) ?? day(x.completionDate),
    fund: x.sourceOfFunds || undefined, suppliers, revoked: parts.filter((p) => /\[REVOKED\]/i.test(p)).map(firm),
    bidders: bids.length ? separate : undefined, bids: bids.length ? bids.map((b) => ({ name: firm(b.name), result: b.isWinner || won.has(nameKey(firm(b.name))) ? "won" as const : "outbid" as const })) : undefined,
    papers: PAPERS.filter(([k]) => /^https:\/\/\S+$/.test(d?.[k] ?? "")).map(([k, name]) => ({ name, url: d![k] })),
    lat: x.latitude ?? undefined, lon: x.longitude ?? undefined, ref: x.contractId, url: "https://transparency.dpwh.gov.ph/",
  });
}
for (const r of out) {
  if (!r.revoked?.length) delete r.revoked;
  if (!r.papers?.length) delete r.papers;
  // Points outside the country are typing errors at the source.
  if (r.lat !== undefined && !(r.lat > 4 && r.lat < 21.5 && r.lon! > 116 && r.lon! < 127)) { delete r.lat; delete r.lon; }
}
console.log(`newest start date ${newest}`);
save("ph-dpwh", readFileSync(`${RAW}dpwh-list.date`, "utf8").trim(), out);
