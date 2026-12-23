/** Assam state tenders, 2016 to 2022. Scraped from assamtenders.gov.in and published in OCDS by CivicDataLab (ODbL). */
import { execFileSync } from "node:child_process";
import { calmName, nameKey } from "../../src/core/names.ts";
import { categoryOf, type Rec } from "../../src/core/record.ts";
import { clean, day, download, num, save } from "./lib.ts";

type Release = {
  ocid: string; buyer: { name: string }[];
  tender: { id: string; title: string; description: string; datePublished: string; procurementMethod: string; mainProcurementCategory: string; fiscalYear: string; procuringEntity: { name: string }[];
    items: { classification: { description: string }[]; deliveryAddresses: { streetAddress: string }[] }[]; value?: { amount: number }[]; tenderPeriod: { startDate: string; endDate: string }[] }[];
  bids?: { details: { status: string; tenderers: { name: string }[] }[] }[];
  awards?: { value: { amount: number }[]; suppliers: { name: string }[]; contractPeriod: { startDate: string; durationInDays: number }[] }[];
};
// The source writes year-day-month.
const date = (s?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? ""); return m ? day(`${m[1]}-${m[3]}-${m[2]}`) : undefined; };

const zip = await download("https://raw.githubusercontent.com/CivicDataLab/assam-tenders-data/main/data/ProcessedData/ocds-mapped-data/current/ocds_mapped_data.json.zip", "assam.zip");
const { releases } = JSON.parse(execFileSync("unzip", ["-p", zip, "package.json"], { maxBuffer: 1e9 }).toString("utf8")) as { releases: Release[] };

const out: Rec[] = releases.map((x) => {
  const t = x.tender[0]!;
  const a = x.awards?.[0];
  const winner = a ? clean(a.suppliers[0]!.name) : undefined;
  // One firm can appear once per stage. The stage it reached last is the one that counts.
  const bids = new Map<string, NonNullable<Rec["bids"]>[number]>();
  for (const d of x.bids?.flatMap((b) => b.details) ?? []) {
    const name = clean(d.tenderers[0]!.name);
    const won = winner !== undefined && nameKey(name) === nameKey(winner);
    const result = won ? "won" : /^(Rejected|Not Admitted)-.*(Technical|Fee|PreQual)/.test(d.status) ? "disqualified" : a && /Rejected/.test(d.status) ? "outbid" : "unknown";
    bids.set(nameKey(name), { name: calmName(name), result });
  }
  const title = clean(t.title);
  const about = clean(t.description);
  const starts = date(a?.contractPeriod[0]?.startDate);
  const length = a?.contractPeriod[0]?.durationInDays;
  const place = clean(t.items[0]?.deliveryAddresses[0]?.streetAddress ?? "");
  return {
    id: `in-assam/${t.id}`, source: "in-assam", country: "IN", title: calmName(about.length > title.length && about.length < 400 ? about : title),
    category: categoryOf(`${title} ${about}`), stage: a ? "awarded" : "tender", buyer: clean(x.buyer[0]!.name),
    office: clean(t.procuringEntity[0]?.name ?? "") || undefined, region: "Assam", place: place.length > 1 && place.length < 120 && !/^(nit|na|nil|as per)/i.test(place) ? calmName(place) : undefined,
    currency: "INR", reserved: num(t.value?.[0]?.amount), awarded: num(a?.value[0]?.amount),
    announced: date(t.datePublished), closes: date(t.tenderPeriod[0]?.endDate), awardedOn: starts,
    due: starts && length && length > 0 && length < 5000 ? new Date(Date.parse(starts) + length * 86400000).toISOString().slice(0, 10) : undefined,
    method: t.procurementMethod, bidders: bids.size || undefined, bids: bids.size ? [...bids.values()] : undefined,
    suppliers: winner ? [calmName(winner)] : [], ref: t.id, url: "https://assamtenders.gov.in/nicgep/app",
  };
});
save("in-assam", "2023-12-12", out);
