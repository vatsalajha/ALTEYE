/** Contracts paid from World Bank loans and grants in South and Southeast Asia. Get the rows with `node scripts/import/fetch.ts worldbank`. */
import { readdirSync, readFileSync } from "node:fs";
import { calmName } from "../../src/core/names.ts";
import { categoryOf, type Category, type Rec } from "../../src/core/record.ts";
import { clean, dmy, num, RAW, readRows, save } from "./lib.ts";

type Row = { contr_id: string; contr_sgn_date?: string; contr_no_obj_dat?: string; countryshortname: string; projectid: string; project_name: string; contr_desc?: string; total_contr_amnt?: string; contr_refnum?: string; procurement_group?: string; procu_meth_text?: string; suppinfo?: { name?: string }[] };
const CODE: Record<string, string> = { India: "IN", Bangladesh: "BD", Pakistan: "PK", Nepal: "NP", "Sri Lanka": "LK", Bhutan: "BT", Maldives: "MV", Afghanistan: "AF", Indonesia: "ID", Philippines: "PH", "Viet Nam": "VN", Vietnam: "VN", Cambodia: "KH", "Lao People's Democratic Republic": "LA", Myanmar: "MM", "Timor-Leste": "TL", Thailand: "TH", Malaysia: "MY" };
const PERSON = /^(mr|mrs|ms|dr|md|prof|shri|smt|eng|engr)\b\.? /i;

const out = new Map<string, Rec>();
let people = 0;
for (const f of readdirSync(RAW).filter((x) => /^wb-.*\.jsonl$/.test(x))) for (const x of readRows<Row>(f.replace(".jsonl", ""))) {
  const country = CODE[x.countryshortname];
  const on = dmy(x.contr_sgn_date) ?? dmy(x.contr_no_obj_dat);
  if (!country || !on || on < "2010") continue;
  const method = clean(x.procu_meth_text ?? "").replace(/ {2,}/g, " ");
  const names = [...new Set((x.suppinfo ?? []).map((s) => clean(s.name ?? "")).filter(Boolean))];
  // Contracts with a single consultant name a private person, not a firm. They are left out.
  if (/individual/i.test(method) || (x.procurement_group === "CS" && names.some((n) => PERSON.test(n)))) { people++; continue; }
  const said = clean(x.contr_desc ?? "").replace(/\s*[:;,-]+$/, "");
  const title = said ? (said === said.toUpperCase() ? calmName(said) : said) : clean(x.project_name);
  const group = x.procurement_group;
  let category = categoryOf(title);
  if (category === "other") category = ({ GO: "goods", CS: "services", NC: "services" } as Record<string, Category>)[group ?? ""] ?? "other";
  out.set(x.contr_id, {
    id: `wb/${x.contr_id}`, source: "wb", country, title, category, stage: "awarded", buyer: "World Bank project", office: clean(x.project_name), project: x.projectid,
    currency: "USD", awarded: num(x.total_contr_amnt), awardedOn: on, method: method || undefined, suppliers: names.map(calmName), ref: clean(x.contr_refnum ?? "") || x.contr_id,
    url: `https://projects.worldbank.org/en/projects-operations/project-detail/${x.projectid}`,
  });
}
console.log(`${people} contracts with individual consultants left out`);
save("wb", readFileSync(`${RAW}wb-india.date`, "utf8").trim(), [...out.values()]);
