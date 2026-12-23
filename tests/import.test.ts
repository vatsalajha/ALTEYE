import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { expect, it } from "vitest";
import { DICTIONARY } from "@/core/dictionary";
import { clean, day, dmy, num, readCsv } from "../scripts/import/lib";

it("reads dates the way each source writes them, and drops impossible ones", () => {
  expect(dmy("14-Feb-2025")).toBe("2025-02-14");
  expect(dmy("3-Sep-2026")).toBe("2026-09-03");
  expect(dmy("31-Foo-2026")).toBeUndefined();
  expect(dmy(undefined)).toBeUndefined();
  expect(day("2019-07-31 00:00:00.0000000")).toBe("2019-07-31");
  expect(day("0001-01-01")).toBeUndefined();
});
it("reads sums, and treats nothing and nonsense as unpublished", () => {
  expect(num("₹1,23,456.789".replace("₹", ""))).toBe(123456.79);
  expect(num("0")).toBeUndefined();
  expect(num("n/a")).toBeUndefined();
  expect(num(-5)).toBeUndefined();
});
it("tidies text", () => expect(clean("  Roads &amp;\n Bridges ")).toBe("Roads & Bridges"));
it("reads quotes, commas and line breaks inside a CSV cell", async () => {
  const f = join(mkdtempSync(join(tmpdir(), "csv-")), "a.csv");
  writeFileSync(f, '\uFEFFname,note\r\n"A, B","said ""no""\nand left"\r\nplain,\r\n');
  const rows = [];
  for await (const r of readCsv(f)) rows.push(r);
  expect(rows).toEqual([{ name: "A, B", note: 'said "no"\nand left' }, { name: "plain", note: "" }]);
});
it("gets back exactly the line it stored", () => {
  const line = '{"id":"wb/1","title":"सड़क निर्माण – ₱5"}';
  expect(inflateRawSync(deflateRawSync(line, { dictionary: DICTIONARY }), { dictionary: DICTIONARY }).toString("utf8")).toBe(line);
});
