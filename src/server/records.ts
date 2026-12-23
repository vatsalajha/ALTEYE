import "server-only";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { resolve } from "node:path";
import { LRUCache } from "lru-cache";
import { FLAG_CODES, type Flag, type FlagCode } from "@/core/flags";
import { bytesToHex, hexToBytes } from "@/core/canonical";
import { DICTIONARY } from "@/core/dictionary";
import { inclusionPath } from "@/core/merkle";
import type { Category, Rec, Stage } from "@/core/record";
import type { Json } from "@/core/canonical";

/** The published records. Read-only: rebuilt from data/ by scripts/build-db.ts and never written to by the site. */
const FILE = resolve(process.env.RECORDS_DB ?? ".data/records.db");
let db: DatabaseSync | null = null;
const cache = new Map<string, StatementSync>();
function sql(q: string): StatementSync {
  if (!db) {
    if (!existsSync(FILE)) throw new Error("The records database is missing. Run `npm run data`.");
    db = new DatabaseSync(FILE, { readOnly: true });
    db.exec("pragma mmap_size = 536870912; pragma cache_size = -32000;");
  }
  const had = cache.get(q);
  if (had) return had;
  const s = db.prepare(q);
  if (cache.size < 400) cache.set(q, s);
  return s;
}
type Arg = string | number | null;
const all = <T>(q: string, ...a: Arg[]) => sql(q).all(...a) as T[];
const get = <T>(q: string, ...a: Arg[]) => sql(q).get(...a) as T | undefined;

const facts = new Map<string, unknown>();
export function fact<T>(key: string): T | null {
  if (!facts.has(key)) facts.set(key, JSON.parse(get<{ value: string }>("select value from facts where key = ?", key)?.value ?? "null"));
  return facts.get(key) as T | null;
}
export type Batch = { source: string; at: string; asOf: string; records: number; root: string; added: number; changed: number; removed: number };
export const batches = () => fact<Batch[]>("batches") ?? [];
export const batchOf = (source: string) => batches().findLast((b) => b.source === source);

const open = (b: Uint8Array) => inflateRawSync(b, { dictionary: DICTIONARY }).toString("utf8");
type Sum = { n: number; total: number | null };
export type CountryFacts = {
  records: Sum & { flagged: number; first: number; last: number; currency: string; paid: number | null }; stages: (Sum & { stage: Stage })[]; years: (Sum & { year: number })[]; categories: (Sum & { category: Category })[];
  regions: (Sum & { region: string; flagged: number })[]; prices: { price: number; n: number; offices: number }[]; flags: Record<FlagCode, Sum>; limits: { at: number; n: number; even: number }[]; suppliers: number; offices: number;
};
/** A book is a set of sources that share a currency. A country can appear in two: its own records, and World Bank contracts in dollars. */
export const sheet = (book: string, country = "") => fact<CountryFacts>(`sheet:${book}:${country}`);
const sheets = () => fact<{ book: string; country: string; n: number }[]>("sheets") ?? [];
export const countryFacts = (code: string) => sheet(code, code);
export const bankFacts = (code: string) => sheet("WB", code);
/** Countries with records of their own, then those known only through World Bank contracts. */
export const COUNTRIES = () => sheets().filter((s) => s.book === s.country).map((s) => s.country);
export const BANK_COUNTRIES = () => sheets().filter((s) => s.book === "WB").map((s) => s.country);
export const ALL_COUNTRIES = () => [...new Set([...COUNTRIES(), ...BANK_COUNTRIES()])];
export const BOOK_IDS = () => [...COUNTRIES(), "WB"];

export type Row = {
  id: string; book: string; country: string; region: string | null; category: Category; stage: Stage; office: string; officeName: string; year: number | null; currency: string; worth: number | null; reserved: number | null; awarded: number | null;
  paid: number | null; progress: number | null; announced: string | null; due: string | null; title: string; supplier: string | null; supplierName: string | null; flags: FlagCode[];
};
type RawRow = Omit<Row, "flags"> & { flags: number };
const codes = (mask: number) => FLAG_CODES.filter((_, i) => mask & (1 << i));
const COLS = "r.id,r.book,r.country,r.region,r.category,r.stage,r.office,o.name officeName,r.year,r.currency,r.worth,r.reserved,r.awarded,r.paid,r.progress,r.announced,r.due,r.title,r.supplier,s.name supplierName,r.flags";
const JOINS = "left join offices o on o.id = r.office left join suppliers s on s.id = r.supplier";
const tidy = (r: RawRow): Row => ({ ...r, flags: codes(r.flags) });

export const SORTS = { attention: "r.score desc, r.worth desc", value: "r.worth desc", newest: "r.announced desc, r.worth desc", oldest: "r.announced, r.worth desc", late: "r.due" } as const;
export type Query = { q?: string; country?: string; book?: string; person?: string; box?: string; region?: string; category?: string; stage?: string; flag?: FlagCode | "any"; office?: string; supplier?: string; from?: number; to?: number; min?: number; max?: number; price?: number; sort?: keyof typeof SORTS; page?: number };
export const PAGE = 25;

/** Turns what a person typed into a search that cannot break: every word must appear, and the last may be unfinished. */
export const match = (q: string) => (q.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 12).map((w) => `"${w}"*`).join(" ");

function where(q: Query): { from: string; cond: string; args: Arg[] } {
  const c: string[] = [];
  const args: Arg[] = [];
  const add = (s: string, ...a: Arg[]) => { c.push(s); args.push(...a); };
  const words = q.q ? match(q.q) : "";
  if (words) add("r.n in (select rowid from words where words match ?)", words);
  if (q.supplier) add("r.n in (select n from links where supplier = ?)", q.supplier);
  if (q.country) add("r.country = ?", q.country);
  if (q.book) add("r.book = ?", q.book);
  if (q.person) add("r.person = ?", q.person);
  if (q.box) { const [s, w, n, e] = q.box.split(",").map(Number); add("r.lat between ? and ? and r.lon between ? and ?", s!, n!, w!, e!); }
  if (q.region) add("r.region = ?", q.region);
  if (q.category) add("r.category = ?", q.category);
  if (q.stage) add("r.stage = ?", q.stage);
  if (q.office) add("r.office = ?", q.office);
  if (q.flag === "any") add("r.flags > 0");
  else if (q.flag) add(`r.flags & ${1 << FLAG_CODES.indexOf(q.flag)}`);
  if (q.from) add("r.year >= ?", q.from);
  if (q.to) add("r.year <= ?", q.to);
  if (q.min) add("r.worth >= ?", q.min);
  if (q.max) add("r.worth <= ?", q.max);
  if (q.price) add("coalesce(r.reserved, r.awarded) = ?", q.price);
  if (q.sort === "late") add("r.flags & ?", 1 << FLAG_CODES.indexOf("overdue"));
  if (q.sort === "oldest") add("r.announced is not null");
  return { from: "records r", cond: c.length ? `where ${c.join(" and ")}` : "", args };
}

export type Total = { currency: string; n: number; total: number | null; flagged: number };
const totals = new LRUCache<string, Total[]>({ max: 500 });
export function count(q: Query): Total[] {
  const w = where(q);
  const key = JSON.stringify([w.cond, w.args]);
  let t = totals.get(key);
  if (!t) totals.set(key, (t = all<Total>(`select r.currency, count(*) n, sum(r.worth) total, sum(r.flags > 0) flagged from ${w.from} ${w.cond} group by r.currency order by n desc`, ...w.args)));
  return t;
}
export function search(q: Query, size = PAGE): Row[] {
  const w = where(q);
  const offset = (Math.max(1, q.page ?? 1) - 1) * size;
  // Pick the page first, then look up the names: the joins then run on 25 rows, not 200,000.
  return all<RawRow>(`select ${COLS} from (select r.n from ${w.from} ${w.cond} order by ${SORTS[q.sort ?? "attention"]} limit ? offset ?) p join records r on r.n = p.n ${JOINS} order by ${SORTS[q.sort ?? "attention"]}`, ...w.args, size, offset).map(tidy);
}

export type Full = { source: string; person: string | null; rec: Rec; row: Row; flags: Flag[]; line: string; proof: { batch: Batch; index: number; path: string[] }; changes: { at: string; field: string; was: Json; now: Json }[] };
export function record(id: string): Full | null {
  const r = get<RawRow & { json: Uint8Array; person: string | null; notes: string | null; pos: number; source: string }>(`select ${COLS}, r.json, r.person, r.notes, r.pos, r.source from records r ${JOINS} where r.id = ?`, id);
  if (!r) return null;
  const batch = batchOf(r.source)!;
  const node = sql("select substr(hashes, ? * 32 + 1, 32) h from trees where source = ? and level = ?");
  const path = inclusionPath(r.pos, batch.records, (level, i) => (node.get(i, r.source, level) as { h: Uint8Array }).h);
  const { json: packed, notes, pos, source, person, ...row } = r;
  const json = open(packed);
  return {
    rec: JSON.parse(json) as Rec, row: tidy(row), flags: notes ? (JSON.parse(notes) as Flag[]) : [], line: json, source, person, proof: { batch, index: pos, path: path.map(bytesToHex) },
    changes: all<{ at: string; field: string; was: string; now: string }>("select at, field, was, now from changes where id = ? order by at desc limit 50", id).map((c) => ({ ...c, was: JSON.parse(c.was) as Json, now: JSON.parse(c.now) as Json })),
  };
}
export const titles = (ids: string[]) => new Map(ids.length ? all<{ id: string; title: string }>(`select id, title from records where id in (${ids.map(() => "?").join(",")})`, ...ids).map((r) => [r.id, r.title]) : []);
export const rootMatches = (source: string, root: string) => bytesToHex(hexToBytes(root)) === batchOf(source)?.root;

export type Supplier = { id: string; key: string; country: string; name: string; contracts: number; total: number; currency: string; offices: number; first: number | null; last: number | null; flagged: number; joint: number; finished: number; overdue: number; bids: number | null; wins: number | null; revoked: number; barred: string | null };
export type Office = { id: string; country: string; name: string; buyer: string; region: string | null; records: number; total: number; currency: string; awards: number; flagged: number; suppliers: number; top: string | null; topname: string | null; topshare: number | null };
const like = (q: string) => `%${q.replace(/[%_\\]/g, "").replace(/\s+/g, "%")}%`;
const FIRM_SORT = { value: "total desc", contracts: "contracts desc", offices: "offices desc, total desc", overdue: "overdue desc, total desc", losing: "bids - wins desc", name: "name" } as const;
const OFFICE_SORT = { value: "total desc", records: "records desc", share: "topshare desc", name: "name" } as const;
export type FirmSort = keyof typeof FIRM_SORT;
export type OfficeSort = keyof typeof OFFICE_SORT;
export function suppliers(q: { q?: string; country: string; sort?: FirmSort; page?: number }) {
  const args: Arg[] = [q.country, like(q.q ?? "")];
  // Firms that enter contest after contest and win at most one in fifty.
  const cond = `country = ? and name like ?${q.sort === "losing" ? " and bids >= 50 and wins * 50 <= bids" : ""}`;
  return { n: get<{ n: number }>(`select count(*) n from suppliers where ${cond}`, ...args)!.n, rows: all<Supplier>(`select * from suppliers where ${cond} order by ${FIRM_SORT[q.sort ?? "value"]} limit ${PAGE} offset ?`, ...args, ((q.page ?? 1) - 1) * PAGE) };
}
export function offices(q: { q?: string; country: string; sort?: OfficeSort; page?: number }) {
  // "Largest share" only means something once an office has awarded a fair number of contracts.
  const cond = `country = ? and name like ?${q.sort === "share" ? " and awards >= 20" : ""}`;
  const args: Arg[] = [q.country, like(q.q ?? "")];
  return { n: get<{ n: number }>(`select count(*) n from offices where ${cond}`, ...args)!.n, rows: all<Office>(`select * from offices where ${cond} order by ${OFFICE_SORT[q.sort ?? "value"]} limit ${PAGE} offset ?`, ...args, ((q.page ?? 1) - 1) * PAGE) };
}
type Rival = { id: string; name: string; met: number; won: number; lost: number };
type Slice = { id: string; name: string; n: number; total: number };
export function supplier(id: string) {
  const s = get<Supplier>("select * from suppliers where id = ?", id);
  if (!s) return null;
  const mine = "from links l join records r on r.n = l.n";
  return {
    ...s, years: all<{ year: number; n: number; total: number }>(`select r.year, count(*) n, sum(r.worth) total ${mine} where l.supplier = ? and r.year is not null group by r.year order by r.year`, id),
    byOffice: all<Slice>(`select o.id, o.name, count(*) n, sum(r.worth) total ${mine} join offices o on o.id = r.office where l.supplier = ? group by o.id order by total desc limit 8`, id),
    partners: all<Slice>(`select s.id, s.name, count(*) n, sum(r.worth) total from links l cross join links p on p.n = l.n and p.supplier <> l.supplier cross join records r on r.n = l.n cross join suppliers s on s.id = p.supplier where l.supplier = ? group by s.id order by n desc, total desc limit 8`, id),
    /** Who it meets in contests, and how often each side won. */
    rivals: s.bids ? all<Rival>("select f.id, f.name, m.met, m.won, m.lost from (select b.supplier s, count(*) met, sum(a.won) won, sum(b.won) lost from bids a cross join bids b on b.n = a.n and b.supplier <> a.supplier where a.supplier = ? and not (a.won and b.won) group by b.supplier order by met desc limit 8) m join suppliers f on f.id = m.s order by m.met desc", id) : [],
    elsewhere: all<Supplier>("select * from suppliers where key = ? and id <> ? limit 4", s.key, id),
    flags: FLAG_CODES.map((code, i) => ({ code, n: get<{ n: number }>(`select count(*) n ${mine} where l.supplier = ? and r.flags & ${1 << i}`, id)!.n })).filter((f) => f.n),
  };
}
export function office(id: string) {
  const o = get<Office>("select * from offices where id = ?", id);
  if (!o) return null;
  return {
    ...o, years: all<{ year: number; n: number; total: number }>("select year, count(*) n, sum(worth) total from records where office = ? and year is not null group by year order by year", id),
    firms: all<Slice>("select s.id, s.name, count(*) n, sum(r.worth) total from records r join links l on l.n = r.n join suppliers s on s.id = l.supplier where r.office = ? group by s.id order by total desc limit 10", id),
    prices: all<{ price: number; n: number }>("select coalesce(reserved, awarded) price, count(*) n from records where office = ? and supplier is not null and price >= 1000000 group by price having count(*) >= 5 order by n desc limit 8", id),
    flags: FLAG_CODES.map((code, i) => ({ code, n: get<{ n: number }>(`select count(*) n from records where office = ? and flags & ${1 << i}`, id)!.n })).filter((f) => f.n),
  };
}
/** Suggestions while typing: a few works, firms and offices. */
export function suggest(q: string) {
  const w = match(q);
  if (!w) return { records: [], suppliers: [], offices: [] };
  return {
    records: all<{ id: string; title: string; worth: number | null; currency: string }>("select r.id, r.title, r.worth, r.currency from words w join records r on r.n = w.rowid where words match ? limit 5", w),
    suppliers: all<{ id: string; name: string; contracts: number; country: string }>("select id, name, contracts, country from suppliers where name like ? order by contracts desc limit 4", like(q)),
    offices: all<{ id: string; name: string; records: number; country: string }>("select id, name, records, country from offices where name like ? order by records desc limit 3", like(q)),
  };
}
/** Lines of the exact snapshot, so anyone can rebuild the root on their own. */
export const lines = (source: string, from: number, size: number) => all<{ json: Uint8Array }>("select json from records where source = ? and pos >= ? order by pos limit ?", source, from, size).map((r) => open(r.json));

export type Person = { id: string; name: string; house: string; region: string; place: string; works: number; approved: number; paid: number; finished: number; stalled: number; flagged: number; vendors: number };
const PERSON_SORT = { approved: "approved desc", paid: "paid desc", slow: "1.0 * paid / approved, approved desc", stalled: "stalled desc", name: "name" } as const;
export type PersonSort = keyof typeof PERSON_SORT;
export function people(q: { q?: string; region?: string; sort?: PersonSort; page?: number }) {
  const cond = `(name like ? or place like ?)${q.region ? " and region = ?" : ""}${q.sort === "slow" ? " and works >= 20 and approved > 0" : ""}`;
  const args: Arg[] = [like(q.q ?? ""), like(q.q ?? ""), ...(q.region ? [q.region] : [])];
  return { n: get<{ n: number }>(`select count(*) n from people where ${cond}`, ...args)!.n, rows: all<Person>(`select * from people where ${cond} order by ${PERSON_SORT[q.sort ?? "approved"]} limit ${PAGE} offset ?`, ...args, ((q.page ?? 1) - 1) * PAGE) };
}
export const peopleRegions = () => all<{ region: string }>("select distinct region from people where region <> '' order by region").map((r) => r.region);
export function person(id: string) {
  const p = get<Person>("select * from people where id = ?", id);
  if (!p) return null;
  return {
    ...p, stages: all<{ stage: Stage; n: number; total: number }>("select stage, count(*) n, sum(reserved) total from records where person = ? group by stage", id),
    categories: all<{ category: Category; n: number; total: number }>("select category, count(*) n, sum(reserved) total from records where person = ? group by category order by total desc", id),
    vendorList: all<Slice>("select s.id, s.name, count(*) n, sum(r.paid) total from records r join links l on l.n = r.n join suppliers s on s.id = l.supplier where r.person = ? group by s.id order by total desc limit 10", id),
    flags: FLAG_CODES.map((code, i) => ({ code, n: get<{ n: number }>(`select count(*) n from records where person = ? and flags & ${1 << i}`, id)!.n })).filter((f) => f.n),
  };
}

export type Cell = { lat: number; lon: number; n: number; total: number; flagged: number; id: string | null; title: string | null };
/** Works inside a map view (south, west, north, east), gathered into cells so a whole country and a single street both answer quickly. */
export function cells(box: [number, number, number, number], size: number, flag?: FlagCode | "any"): Cell[] {
  const f = flag === "any" ? "and flags > 0" : flag ? `and flags & ${1 << FLAG_CODES.indexOf(flag)}` : "";
  return all<Cell>(`select avg(lat) lat, avg(lon) lon, count(*) n, sum(worth) total, sum(flags > 0) flagged, case when count(*) = 1 then max(id) end id, case when count(*) = 1 then max(title) end title
    from records where lat between ? and ? and lon between ? and ? ${f} group by cast(lat / ? as integer), cast(lon / ? as integer) limit 3000`, box[0], box[2], box[1], box[3], size, size);
}
