/** Turns the snapshots in data/ into one searchable SQLite file, with the warning signs worked out. */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { deflateRawSync } from "node:zlib";
import { bytesToHex, hashText } from "../src/core/canonical.ts";
import { attention, comparable, FLAG_CODES, flagsFor, type Context } from "../src/core/flags.ts";
import { DICTIONARY } from "../src/core/dictionary.ts";
import { leafHash, levels } from "../src/core/merkle.ts";
import { nameKey as keyOf } from "../src/core/names.ts";
import { worth, type Rec } from "../src/core/record.ts";
import { sourceOf } from "../src/core/sources.ts";
import { DATA, readBatches, readLines, SNAPSHOTS, type Change } from "./import/lib.ts";

const DIR = new URL("../.data/", import.meta.url).pathname;
const OUT = `${DIR}records.db`;
/** The same firms come up a million times, so each spelling is worked out once. */
const keys = new Map<string, string>();
const nameKey = (s: string) => { let k = keys.get(s); if (k === undefined) keys.set(s, (k = keyOf(s))); return k; };
const batches = readBatches();
const latest = [...new Map(batches.map((b) => [b.source, b])).values()];
const code = ["./build-db.ts", "../src/core/flags.ts", "../src/core/names.ts", "../src/core/record.ts", "../src/core/sources.ts", "../data/barred.json"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("");
const stamp = hashText(JSON.stringify(batches) + code);
const log = (s: string) => console.log(`[data] ${s}`);

if (process.argv.includes("--if-stale") && existsSync(OUT)) {
  const db = new DatabaseSync(OUT, { readOnly: true });
  const row = db.prepare("select value from facts where key = 'stamp'").get() as { value: string } | undefined;
  db.close();
  if (row && JSON.parse(row.value) === stamp) process.exit(0);
}
const t0 = Date.now();
mkdirSync(DIR, { recursive: true });
const TMP = `${OUT}.new`;
for (const f of [TMP, `${TMP}-journal`]) rmSync(f, { force: true });
const db = new DatabaseSync(TMP);
db.exec(`
pragma journal_mode = off; pragma synchronous = off; pragma page_size = 8192;
create table records (n integer primary key, id text not null, pos integer, source text, book text, country text, region text, category text, stage text, office text, year integer, currency text,
  worth real, reserved real, awarded real, paid real, progress real, announced text, due text, title text, supplier text, flags integer, score integer, lat real, lon real, notes text, person text, json blob);
create table links (supplier text, n integer);
create table bids (supplier text, n integer, won integer);
create table people (id text primary key, name text, house text, region text, place text, works integer, approved real, paid real, finished integer, stalled integer, flagged integer, vendors integer);
create table suppliers (id text primary key, key text, country text, name text, contracts integer, total real, currency text, offices integer, first integer, last integer, flagged integer, joint integer, finished integer, overdue integer, bids integer, wins integer, revoked integer, barred text);
create table offices (id text primary key, country text, name text, buyer text, region text, records integer, total real, currency text, awards integer, flagged integer, suppliers integer, top text, topname text, topshare real);
create table trees (source text, level integer, size integer, hashes blob, primary key (source, level));
create table changes (id text, at text, field text, was text, now text);
create table facts (key text primary key, value text);
create virtual table words using fts5(title, who, place, ref, content='', tokenize="unicode61 remove_diacritics 2", prefix='3');
`);
const put = db.prepare(`insert into records values (${Array(28).fill("?").join(",")})`);
const bid = db.prepare("insert into bids values (?,?,?)");
const link = db.prepare("insert into links values (?,?)");
const word = db.prepare("insert into words (rowid,title,who,place,ref) values (?,?,?,?,?)");
const fact = db.prepare("insert into facts values (?,?)");

type Firm = { name: string; names: Map<string, number>; n: number; total: number; offices: Set<string>; first: number; last: number; flagged: number; joint: number; finished: number; overdue: number; revoked: number; barred?: string; currency: string; country: string };
type Office = { name: string; buyer: string; region?: string; country: string; currency: string; n: number; total: number; awards: number; flagged: number; by: Map<string, number> };
const firms = new Map<string, Firm>();
const offices = new Map<string, Office>();
type Person = { name: string; house: string; region: string; place: string; works: number; approved: number; paid: number; finished: number; stalled: number; flagged: number; vendors: Set<string> };
const people = new Map<string, Person>();
const contests = new Map<string, { bids: number; wins: number }>();
const firmId = (book: string, name: string) => `${book.toLowerCase()}-${nameKey(name)}`;
const officeId = (book: string, r: Rec) => (r.project ? `${book.toLowerCase()}-${r.project.toLowerCase()}` : `${book.toLowerCase()}-${nameKey(r.office ?? r.buyer)}`);
const personId = (r: Rec) => (r.chosenBy ? nameKey(`${r.chosenBy} ${r.place ?? r.fund ?? ""}`) : null);
const barred = new Map((JSON.parse(readFileSync(`${DATA}barred.json`, "utf8")) as { name: string; keys: string[]; countries: string[]; why: string }[]).flatMap((b) => b.keys.map((k) => [k, b] as const)));

let n = 0;
for (const b of latest) {
  const lines = readLines(`${SNAPSHOTS}${b.source}.jsonl.gz`);
  const tree = levels(lines.map(leafHash));
  if (bytesToHex(tree.at(-1)![0]!) !== b.root) throw new Error(`${b.source}: the snapshot does not match the fingerprint in batches.json`);
  tree.forEach((l, i) => db.prepare("insert into trees values (?,?,?,?)").run(b.source, i, l.length, Buffer.concat(l)));
  const recs = lines.map((l) => JSON.parse(l) as Rec);

  const yearOf = (r: Rec) => +(r.announced ?? r.awardedOn ?? r.starts ?? r.due ?? "0").slice(0, 4) || null;
  const book = sourceOf(b.source).book;
  const firm = (name: string) => firmId(book, name);

  // Who has faced whom, and who won.
  const beat = new Map<string, number>();
  const sides = (r: Rec) => {
    const on = (won: boolean) => [...new Set((r.bids ?? []).filter((x) => (x.result === "won") === won).map((x) => firm(x.name)))];
    const won = on(true);
    return { won, lost: on(false).filter((x) => !won.includes(x)) };
  };
  for (const r of recs) if (r.bids) {
    const { won, lost } = sides(r);
    for (const id of [...won, ...lost]) { const c = contests.get(id) ?? { bids: 0, wins: 0 }; contests.set(id, c); c.bids++; if (won.includes(id)) c.wins++; }
    for (const w of won) for (const l of lost) beat.set(`${w}|${l}`, (beat.get(`${w}|${l}`) ?? 0) + 1);
  }
  const neverBeat = (r: Rec) => {
    if (!r.bids) return undefined;
    const { won, lost } = sides(r);
    if (won.length !== 1 || !lost.length) return undefined;
    return lost.some((l) => beat.has(`${l}|${won[0]}`)) ? 0 : Math.min(...lost.map((l) => beat.get(`${won[0]}|${l}`)!));
  };
  // First pass: what is normal for each office, so the second pass can say what is not.
  const prices = new Map<string, number>();
  for (const r of recs) {
    const id = officeId(book, r);
    const o = offices.get(id) ?? { name: r.office ?? r.buyer, buyer: r.buyer, region: r.region, country: r.country, currency: r.currency, n: 0, total: 0, awards: 0, flagged: 0, by: new Map() };
    offices.set(id, o);
    o.n++;
    const sum = r.reserved ?? r.awarded;
    if (r.suppliers.length && sum && sum >= 1e6) { const k = `${id}|${yearOf(r)}|${sum}`; prices.set(k, (prices.get(k) ?? 0) + 1); }
    // An MP's fund has no contract prices, so there it is the money paid that counts.
    const spent = r.awarded ?? r.paid;
    if (spent && (r.awarded === undefined || r.reserved === undefined || comparable(r))) {
      o.total += spent;
      o.awards++;
      const to = r.payments ?? [...new Set(r.suppliers)].map((s) => ({ to: s, amount: spent }));
      for (const p of to) if (p.to) o.by.set(firm(p.to), (o.by.get(firm(p.to)) ?? 0) + p.amount);
    }
  }
  db.exec("begin");
  recs.forEach((r, pos) => {
    const oid = officeId(book, r);
    const o = offices.get(oid)!;
    const ids = [...new Set(r.suppliers.map(firm))];
    const top = ids.map((s) => (o.by.get(s) ?? 0) / (o.total || 1)).sort((a, z) => z - a)[0];
    const c: Context = { asOf: b.asOf, samePrice: r.suppliers.length ? prices.get(`${oid}|${yearOf(r)}|${r.reserved ?? r.awarded}`) : undefined, share: top, shareOf: o.awards, neverBeat: neverBeat(r) };
    const bar = ids.map((s) => barred.get(s.slice(s.indexOf("-") + 1))).find((x) => x?.countries.includes(r.country));
    if (bar) c.barred = `${bar.name}: ${bar.why.replace(/ - (\d{4}-\d\d-\d\d) - (\d{4}-\d\d-\d\d)/g, (_, a: string, z: string) => `, ${a} to ${z > "2900" ? "no end date" : z}`)}`;
    const flags = flagsFor(r, c);
    const mask = flags.reduce((m, f) => m | (1 << FLAG_CODES.indexOf(f.code)), 0);
    if (flags.length) o.flagged++;
    const year = yearOf(r);
    const w = r.awarded !== undefined && r.reserved && !comparable(r) ? r.reserved : worth(r);
    n++;
    put.run(n, r.id, pos, r.source, book, r.country, r.region ?? null, r.category, r.stage, oid, year, r.currency, w ?? null, r.reserved ?? null, r.awarded ?? null, r.paid ?? null, r.progress ?? null,
      r.announced ?? r.awardedOn ?? r.starts ?? null, r.due ?? null, r.title, ids[0] ?? null, mask, attention(flags), r.lat ?? null, r.lon ?? null, flags.length ? JSON.stringify(flags) : null, personId(r), deflateRawSync(lines[pos]!, { dictionary: DICTIONARY }));
    word.run(n, r.title, `${r.office ?? ""} ${r.buyer} ${r.suppliers.join(" ")} ${r.chosenBy ?? ""} ${(r.bids ?? []).filter((x) => x.result !== "won").map((x) => x.name).join(" ")}`, `${r.place ?? ""} ${r.region ?? ""}`, r.ref ?? "");
    if (r.bids) { const { won, lost } = sides(r); for (const s of won) bid.run(s, n, 1); for (const s of lost) bid.run(s, n, 0); }
    const pid = personId(r);
    if (pid) {
      const p = people.get(pid) ?? { name: r.chosenBy!, house: r.fund ?? "", region: r.region ?? "", place: r.place ?? "", works: 0, approved: 0, paid: 0, finished: 0, stalled: 0, flagged: 0, vendors: new Set() };
      people.set(pid, p);
      p.works++;
      p.approved += r.reserved ?? 0;
      p.paid += r.paid ?? 0;
      if (r.stage === "finished") p.finished++;
      if (flags.some((x) => x.code === "stalled")) p.stalled++;
      if (flags.length) p.flagged++;
      for (const s of ids) p.vendors.add(s);
    }
    for (const s of ids) {
      link.run(s, n);
      const name = r.suppliers.find((x) => firm(x) === s)!;
      const f: Firm = firms.get(s) ?? { name, names: new Map(), n: 0, total: 0, offices: new Set(), first: 9999, last: 0, flagged: 0, joint: 0, finished: 0, overdue: 0, revoked: 0, currency: r.currency, country: book };
      firms.set(s, f);
      f.names.set(name, (f.names.get(name) ?? 0) + 1);
      f.n++;
      f.total += r.payments ? r.payments.reduce((a, p) => a + (p.to && firm(p.to) === s ? p.amount : 0), 0) : (w ?? 0);
      f.offices.add(oid);
      if (year) { f.first = Math.min(f.first, year); f.last = Math.max(f.last, year); }
      if (flags.length) f.flagged++;
      if (ids.length > 1) f.joint++;
      if (r.stage === "finished") f.finished++;
      if (flags.some((x) => x.code === "revoked") && r.revoked!.some((x) => firm(x) === s)) f.revoked++;
      if (c.barred && barred.get(s.slice(s.indexOf("-") + 1))) f.barred = c.barred;
      if (flags.some((x) => x.code === "overdue")) f.overdue++;
    }
  });
  db.exec("commit");
  log(`${b.source}: ${recs.length} records`);
}

db.exec("begin");
const best = (f: Firm) => [...f.names].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]![0].replace(/ \((formerly|for)\b.*$/i, "");
for (const [id, f] of firms) db.prepare("insert into suppliers values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id, id.slice(id.indexOf("-") + 1), f.country, best(f), f.n, f.total, f.currency, f.offices.size, f.last ? f.first : null, f.last || null, f.flagged, f.joint, f.finished, f.overdue, contests.get(id)?.bids ?? null, contests.get(id)?.wins ?? null, f.revoked, f.barred ?? null);
for (const [id, p] of people) db.prepare("insert into people values (?,?,?,?,?,?,?,?,?,?,?,?)").run(id, p.name, p.house, p.region, p.place, p.works, p.approved, p.paid, p.finished, p.stalled, p.flagged, p.vendors.size);
for (const [id, o] of offices) {
  const t = [...o.by].sort((a, b) => b[1] - a[1])[0];
  db.prepare("insert into offices values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id, id.startsWith("wb-") ? "WB" : o.country, o.name, o.buyer, (id.startsWith("wb-") ? o.country : o.region) ?? null, o.n, o.total, o.currency, o.awards, o.flagged, o.by.size, t?.[0] ?? null, t ? best(firms.get(t[0])!) : null, t && o.total ? t[1] / o.total : null);
}
for (const b of latest) for (const l of readLines(`${DATA}changes/${b.source}.jsonl.gz`).filter(Boolean)) {
  const c = JSON.parse(l) as Change;
  db.prepare("insert into changes values (?,?,?,?,?)").run(c.id, c.at, c.field, JSON.stringify(c.from), JSON.stringify(c.to));
}
db.exec("commit");
log("indexing");
db.exec(`
create unique index r_id on records(id); create index r_country on records(country, score desc); create index r_office on records(office); create index r_worth on records(country, worth desc);
create index r_score on records(score desc, worth desc); create index r_date on records(announced desc); create index r_cat on records(country, category); create index l_s on links(supplier, n); create index l_n on links(n, supplier); create index c_id on changes(id);
create index b_s on bids(supplier, n, won); create index b_n on bids(n, supplier, won); create index r_person on records(person) where person is not null; create index r_place on records(lat, lon) where lat is not null; create index r_book on records(book, country); create index s_key on suppliers(key);
create index r_price on records(country, coalesce(reserved, awarded)); create index s_total on suppliers(country, total desc); create index o_total on offices(country, total desc);
insert into words(words) values('optimize');`);

// Numbers the front pages show, worked out once here instead of on every visit.
const all = (sql: string, ...a: (string | number)[]) => db.prepare(sql).all(...a) as Record<string, number | string | null>[];
const flagCounts = (where: string) => Object.fromEntries(FLAG_CODES.map((c, i) => [c, all(`select count(*) n, sum(worth) total from records where flags & ${1 << i} and ${where}`)[0]]));
// One sheet per book and country. India has one in rupees and one for World Bank contracts in dollars.
const sheets = all("select book, country, count(*) n from records group by book, country order by n desc") as { book: string; country: string; n: number }[];
const sheet = (book: string, country: string | null) => {
  const where = `book = '${book}'${country ? ` and country = '${country}'` : ""}`;
  return {
    records: all(`select count(*) n, sum(worth) total, sum(flags > 0) flagged, min(year) first, max(year) last, max(currency) currency, sum(paid) paid from records where ${where}`)[0],
    stages: all(`select stage, count(*) n, sum(worth) total from records where ${where} group by stage`),
    years: all(`select year, count(*) n, sum(worth) total from records where ${where} and year between 2010 and 2027 group by year order by year`),
    categories: all(`select category, count(*) n, sum(worth) total from records where ${where} group by category order by total desc`),
    regions: all(`select ${book === "WB" ? "country" : "region"} region, count(*) n, sum(worth) total, sum(flags > 0) flagged from records where ${where} and ${book === "WB" ? "country" : "region"} is not null group by 1 order by total desc limit 40`),
    prices: all(`select coalesce(reserved, awarded) price, count(*) n, count(distinct office) offices from records where ${where} and price >= 1000000 and supplier is not null group by price having count(*) >= 5 order by n desc limit 12`),
    flags: flagCounts(where),
    limits: book === "PH" ? all(`select cast(reserved / 2500000 as integer) * 2.5 at, count(*) n, sum(reserved = 96500000) even from records where ${where} and reserved >= 30000000 and reserved < 170000000 group by at order by at`) : [],
    suppliers: all(`select count(distinct l.supplier) n from records r join links l on l.n = r.n where ${where.replace("country", "r.country")}`)[0]!.n, offices: all(`select count(distinct office) n from records where ${where}`)[0]!.n,
  };
};
for (const x of sheets) fact.run(`sheet:${x.book}:${x.country}`, JSON.stringify(sheet(x.book, x.country)));
fact.run("sheet:WB:", JSON.stringify(sheet("WB", null)));
fact.run("sheets", JSON.stringify(sheets));
fact.run("batches", JSON.stringify(batches));
fact.run("stamp", JSON.stringify(stamp));
db.exec("analyze;");
db.close();
renameSync(TMP, OUT);
log(`${n} records, ${firms.size} contractors, ${offices.size} offices in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
