/** United States federal building and repair contracts of $1 million and more, from USAspending.gov. Get the rows with `node scripts/import/fetch.ts usaspending`. */
import { readdirSync, readFileSync } from "node:fs";
import { calmName } from "../../src/core/names.ts";
import { categoryOf, type Rec } from "../../src/core/record.ts";
import { clean, day, num, RAW, readRows, save } from "./lib.ts";

type Row = { "Award ID": string; "Recipient Name": string; "Award Amount": number; "Total Outlays": number | null; "Start Date": string; "End Date": string; "Base Obligation Date": string; "Awarding Agency": string; "Awarding Sub Agency": string; Description: string | null; "Place of Performance State Code": string | null; PSC: { code: string; description: string } | null; generated_internal_id: string };
const STATES: Record<string, string> = Object.fromEntries("AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming,PR Puerto Rico,GU Guam,VI Virgin Islands,AS American Samoa,MP Northern Mariana Islands".split(",").map((s) => [s.slice(0, 2), s.slice(3)]));

const asOf = readFileSync(`${RAW}us-2026.date`, "utf8").trim();
const out = new Map<string, Rec>();
for (const f of readdirSync(RAW).filter((x) => /^us-\d{4}\.jsonl$/.test(x))) for (const x of readRows<Row>(f.replace(".jsonl", ""))) {
  const kind = calmName(clean(x.PSC?.description ?? ""));
  const said = clean(x.Description ?? "").replace(/^IGF::\w+::IGF\s*/i, "");
  const title = said.length > 5 ? calmName(said) : kind;
  const [starts, due] = [day(x["Start Date"]), day(x["End Date"])];
  const guess = categoryOf(kind);
  out.set(x.generated_internal_id, {
    id: `us-federal/${x.generated_internal_id}`, source: "us-federal", country: "US", title: title || "No description published", category: guess === "other" ? categoryOf(title) : guess,
    stage: due && due < asOf ? "ended" : starts && starts > asOf ? "awarded" : "underway", buyer: clean(x["Awarding Agency"]), office: clean(x["Awarding Sub Agency"] || x["Awarding Agency"]),
    region: STATES[x["Place of Performance State Code"] ?? ""], currency: "USD", awarded: num(x["Award Amount"]),
    // Outlays are only reported for some awards. A zero means "not reported", so it is left out rather than shown as nothing paid.
    paid: num(x["Total Outlays"]), awardedOn: day(x["Base Obligation Date"]), starts, due, suppliers: x["Recipient Name"] ? [calmName(clean(x["Recipient Name"]))] : [],
    ref: x["Award ID"], url: `https://www.usaspending.gov/award/${encodeURIComponent(x.generated_internal_id)}`,
  });
}
save("us-federal", asOf, [...out.values()]);
