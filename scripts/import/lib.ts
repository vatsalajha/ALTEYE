import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { gunzipSync, gzipSync } from "node:zlib";
import { bytesToHex, canonical, type Json } from "../../src/core/canonical.ts";
import { leafHash, root } from "../../src/core/merkle.ts";
import { recordSchema, type Rec } from "../../src/core/record.ts";

export const RAW = new URL("../../.raw/", import.meta.url).pathname;
export const SNAPSHOTS = new URL("../../data/snapshot/", import.meta.url).pathname;
export const DATA = new URL("../../data/", import.meta.url).pathname;

/** One line per import, never edited: what was read, when, and the fingerprint of all of it. */
export type Batch = { source: string; at: string; asOf: string; records: number; root: string; added: number; changed: number; removed: number };
export type Change = { id: string; at: string; field: string; from: Json | null; to: Json | null };

export async function download(url: string, name: string): Promise<string> {
  mkdirSync(RAW, { recursive: true });
  const path = RAW + name;
  if (existsSync(path)) return path;
  const r = await fetch(url, { headers: { "User-Agent": "alteye-importer/2.0" } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  writeFileSync(path, new Uint8Array(await r.arrayBuffer()));
  return path;
}

/** Rows saved by scripts/import/fetch.ts, one JSON object per line. */
export function readRows<T>(name: string): T[] {
  const path = `${RAW}${name}.jsonl`;
  if (!existsSync(path)) throw new Error(`${path} is missing. Run \`node scripts/import/fetch.ts\` first.`);
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);
}

/** A small CSV reader: quotes, doubled quotes, and line breaks inside quotes. */
export async function* readCsv(path: string): AsyncGenerator<Record<string, string>> {
  let head: string[] | null = null;
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for await (const line of createInterface({ input: createReadStream(path, "utf8"), crlfDelay: Infinity })) {
    if (quoted) cell += "\n";
    for (let i = 0; i < line.length; i++) {
      const c = line[i]!;
      if (quoted) {
        if (c !== '"') cell += c;
        else if (line[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else cell += c;
    }
    if (quoted) continue;
    row.push(cell);
    if (!head) head = row.map((h) => h.replace(/^\uFEFF/, ""));
    else if (row.length > 1) yield Object.fromEntries(head.map((h, i) => [h, row[i] ?? ""]));
    row = [];
    cell = "";
  }
}

export const readLines = (path: string): string[] => (existsSync(path) ? gunzipSync(readFileSync(path)).toString("utf8").trimEnd().split("\n") : []);
export const readBatches = (): Batch[] => (existsSync(`${DATA}batches.json`) ? (JSON.parse(readFileSync(`${DATA}batches.json`, "utf8")) as Batch[]) : []);

export const clean = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "14-Feb-2025" as 2025-02-14. */
export const dmy = (s: string | undefined | null) => { const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(s ?? ""); return m ? day(`${m[3]}-${String(MONTHS.indexOf(m[2]!.toLowerCase()) + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`) : undefined; };
export const num = (s: string | number | undefined | null) => { const n = typeof s === "number" ? s : parseFloat((s ?? "").replace(/[, ]/g, "")); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined; };
export const day = (s: string | undefined | null) => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(s ?? ""); return m && m[1]! > "1990" && m[1]! < "2060" && !Number.isNaN(Date.parse(m[1]!)) ? m[1] : undefined; };

/**
 * Writes a source's snapshot, compares it with the last one field by field, and adds a line to the batch list.
 * Governments do edit old records. This is where such an edit gets caught.
 */
export function save(source: string, asOf: string, records: Rec[]): void {
  const lines = records.map((r) => canonical(recordSchema.parse(r) as unknown as Json)).sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1));
  const path = `${SNAPSHOTS}${source}.jsonl.gz`;
  const before = new Map(readLines(path).filter(Boolean).map((l) => [idOf(l), l]));
  const at = new Date().toISOString();
  const changes: Change[] = [];
  let added = 0;
  let changed = 0;
  for (const l of lines) {
    const old = before.get(idOf(l));
    before.delete(idOf(l));
    if (old === undefined) { added++; continue; }
    if (old === l) continue;
    changed++;
    const [a, b] = [JSON.parse(old) as Record<string, Json>, JSON.parse(l) as Record<string, Json>];
    for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (canonical(a[field] ?? null) !== canonical(b[field] ?? null)) changes.push({ id: b.id as string, at, field, from: a[field] ?? null, to: b[field] ?? null });
    }
  }
  for (const id of before.keys()) changes.push({ id, at, field: "record", from: "published", to: "removed" });
  const top = bytesToHex(root(lines.map(leafHash)));
  const batches = readBatches();
  if (batches.findLast((b) => b.source === source)?.root === top) return console.log(`${source}: nothing new, ${lines.length} records`);
  mkdirSync(SNAPSHOTS, { recursive: true });
  writeFileSync(path, gzipSync(lines.join("\n") + "\n", { level: 9 }));
  const log = `${DATA}changes/${source}.jsonl.gz`;
  if (changes.length) {
    mkdirSync(`${DATA}changes`, { recursive: true });
    writeFileSync(log, gzipSync([...readLines(log).filter(Boolean), ...changes.map((c) => JSON.stringify(c))].join("\n") + "\n"));
  }
  batches.push({ source, at, asOf, records: lines.length, root: top, added, changed, removed: before.size });
  writeFileSync(`${DATA}batches.json`, JSON.stringify(batches, null, 1) + "\n");
  console.log(`${source}: ${lines.length} records, ${added} new, ${changed} changed, ${before.size} gone`);
}
const idOf = (line: string) => /"id":"((?:[^"\\]|\\.)*)"/.exec(line)![1]!;
