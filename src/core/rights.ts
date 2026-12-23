import { FLAGS, type FlagCode } from "./flags.ts";
import { exact } from "./money.ts";
import type { Rec } from "./record.ts";

/** Where a person can ask, by law, for what the published record leaves out, and where to complain. */
export type Rights = { name: string; law: string; short: string; reply?: string; apply?: { name: string; url: string }; how: string; complain: { name: string; url: string; for: string; region?: string }[] };

export const RIGHTS: Record<string, Rights> = {
  IN: {
    name: "India", law: "Right to Information Act, 2005", short: "RTI request", reply: "30 days", apply: { name: "RTI Online (central offices)", url: "https://rtionline.gov.in" },
    how: "Address it to the Public Information Officer of the office. Central offices take requests online. For a state office, use the state's own portal or send it by post with the small fee.",
    complain: [
      { name: "Central Vigilance Commission", url: "https://portal.cvc.gov.in", for: "staff of the central government and its companies" },
      { name: "Lokpal of India", url: "https://lokpalonline.gov.in", for: "ministers, members of parliament and senior central officials" },
      { name: "Vigilance and Anti-Corruption, Assam", url: "https://dgvigilance.assam.gov.in", for: "state officials in Assam, toll free 1800-345-3767", region: "Assam" },
    ],
  },
  PH: {
    name: "Philippines", law: "Executive Order No. 2, series of 2016, on Freedom of Information", short: "FOI request", reply: "15 working days", apply: { name: "eFOI portal", url: "https://www.foi.gov.ph" },
    how: "File it on the eFOI portal and choose the Department of Public Works and Highways, or hand it in at the district engineering office.",
    complain: [
      { name: "Office of the Ombudsman", url: "https://www.ombudsman.gov.ph", for: "any public official" },
      { name: "Sumbong sa Pangulo", url: "https://sumbongsapangulo.ph", for: "flood control projects, and you can stay anonymous" },
    ],
  },
  BD: { name: "Bangladesh", law: "Right to Information Act, 2009", short: "RTI request", reply: "20 working days", how: "Address it to the Designated Officer of the office that ran the work.", complain: [{ name: "Anti-Corruption Commission", url: "https://acc.org.bd", for: "any public official" }] },
  NP: { name: "Nepal", law: "Right to Information Act, 2064 (2007)", short: "RTI request", reply: "15 days", how: "Address it to the Information Officer of the office that ran the work.", complain: [{ name: "Commission for the Investigation of Abuse of Authority", url: "https://ciaa.gov.np", for: "any public official" }] },
  LK: { name: "Sri Lanka", law: "Right to Information Act, No. 12 of 2016", short: "RTI request", reply: "14 working days", how: "Address it to the Information Officer of the public authority.", complain: [{ name: "Commission to Investigate Allegations of Bribery or Corruption", url: "https://www.ciaboc.gov.lk", for: "any public official" }] },
  PK: { name: "Pakistan", law: "Right of Access to Information Act, 2017", short: "information request", how: "Address it to the designated official of the federal body. Provinces have laws of their own.", complain: [{ name: "National Accountability Bureau", url: "https://nab.gov.pk", for: "any public official" }] },
  ID: { name: "Indonesia", law: "Law No. 14 of 2008 on Public Information Disclosure", short: "information request", how: "Address it to the information officer (PPID) of the public body.", complain: [{ name: "Corruption Eradication Commission (KPK)", url: "https://www.kpk.go.id", for: "any public official" }] },
  US: { name: "United States", law: "Freedom of Information Act (5 U.S.C. § 552)", short: "FOIA request", reply: "20 working days", apply: { name: "FOIA.gov", url: "https://www.foia.gov" }, how: "File it with the agency that made the award, through FOIA.gov.", complain: [{ name: "GAO FraudNet", url: "https://www.gao.gov/about/what-gao-does/fraud", for: "misuse of federal money" }] },
};
export const WORLD_BANK = { name: "World Bank Integrity Vice Presidency", url: "https://www.worldbank.org/en/about/unit/integrity-vice-presidency", for: "projects with World Bank money, in any country" };

/** The questions a record leaves open, starting with what is simply missing. */
export function askFor(r: Rec, flags: { code: FlagCode }[]): string[] {
  const out: string[] = [];
  const add = (s: string) => { if (!out.includes(s)) out.push(s); };
  for (const f of flags) add(FLAGS[f.code].ask);
  if (r.stage === "tender" && r.closes && !r.awarded) add("Was this tender awarded? If so, to whom, on what date and at what price? If it was cancelled, why?");
  if (r.source === "in-mplads" && r.payments) add("How was each paid vendor chosen, and which other firms gave a price?");
  if (r.source === "in-mplads" && r.stage === "planned") add("Has this work been approved or refused, on what date, and for what reason?");
  if (r.awarded && !r.bidders) add("How many bids were received, from whom, and at what prices?");
  if (r.paid === undefined && r.stage !== "tender" && r.stage !== "planned") add("Each payment made so far: the date, the amount, and the bill it was paid against.");
  if (r.stage === "underway" || r.stage === "finished") add("The measurement book entries and the completion or inspection reports, with photographs if any were taken.");
  if (r.stage !== "tender" && r.stage !== "planned") add("The bill of quantities, and any changes to the price or the finishing date after the award.");
  if (!r.reserved) add("The office's own cost estimate for this work, and the date it was approved.");
  return out.slice(0, 7);
}

export function letter(r: Rec, questions: string[], date: string): string {
  const law = RIGHTS[r.country];
  const facts = [
    `Work: ${r.about ?? r.title}`, r.ref && `Reference: ${r.ref}`, `Office: ${[r.office, r.buyer].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}`,
    r.reserved && `${r.source === "in-mplads" ? (r.stage === "planned" ? "Amount asked for" : "Amount approved") : r.source === "ph-dpwh" ? "Approved budget" : "Estimated cost"}: ${exact(r.reserved, r.currency)}`, r.awarded && `Contract price: ${exact(r.awarded, r.currency)}`, r.paid && `Paid so far: ${exact(r.paid, r.currency)}`, r.suppliers.length > 0 && `${r.source === "in-mplads" ? "Paid to" : "Contractor"}: ${r.suppliers.join("; ")}`,
  ].filter(Boolean);
  return `${date}

To: the ${r.country === "IN" ? "Public Information Officer" : r.country === "BD" ? "Designated Officer" : "Information Officer"}
${r.office ?? r.buyer}

Subject: Request for information${law ? ` under the ${law.law}` : ""}

I request the following information about this public work.

${facts.join("\n")}

${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

Please send copies of the documents that contain these answers, by email where possible. If part of the information cannot be released, please release the rest and name the provision that applies.

Name:
Address:
Email:
Signature:
`;
}
