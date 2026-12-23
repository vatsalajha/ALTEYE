/** Firms the World Bank has barred, from OpenSanctions (CC BY-NC 4.0, so leave this out if you run the site for profit). */
import { writeFileSync } from "node:fs";
import { nameKey } from "../../src/core/names.ts";
import { clean, DATA, download, readCsv } from "./lib.ts";

const out: { name: string; keys: string[]; countries: string[]; why: string }[] = [];
for await (const x of readCsv(await download("https://data.opensanctions.org/datasets/latest/worldbank_debarred/targets.simple.csv", "barred.csv"))) {
  if (x.schema === "Person") continue;
  const names = [x.name ?? "", ...(x.aliases ?? "").split(";")].map(clean).filter(Boolean);
  // One-word names are shared by too many firms to mean anything.
  const keys = [...new Set(names.map(nameKey))].filter((k) => k.split("-").length > 1 && k.length > 7);
  if (keys.length && !/^a\.?k\.?a/i.test(names[0]!)) out.push({ name: names[0]!, keys, countries: (x.countries ?? "").toUpperCase().split(";").filter(Boolean), why: clean(x.sanctions ?? "").slice(0, 300) });
}
out.sort((a, b) => (a.name < b.name ? -1 : 1));
writeFileSync(`${DATA}barred.json`, "[\n" + out.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
console.log(`${out.length} barred firms`);
