import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { dirname, resolve } from "node:path";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { bytesToHex, canonical, hashText, sha256, utf8ToBytes, type Json } from "@/core/canonical";
import { apply, roleOf, type Entry, type State } from "@/core/fund";
import { consistencyPath, inclusionPath, leafHash, levels, type Hash } from "@/core/merkle";
import { headText, newKeys, publicOf, sign, type SignedHead } from "@/core/sign";
import { UserError } from "./api";
import { batches } from "./records";

/**
 * Everything people add: reports, open funds and the public log. Lives in its own database, apart from the records.
 * A local file by default. Set CIVIC_DB to a libsql:// address on hosts whose disk is wiped on restart.
 */
const URL_ = process.env.CIVIC_DB ?? "file:.data/civic.db";
const g = globalThis as { __civic?: Promise<Client>; __log?: { leaves: Hash[]; tree: Hash[][] } };

const TABLES = `
create table if not exists log (seq integer primary key, at text not null, body text not null);
create table if not exists heads (size integer primary key, root text not null, time integer not null, sig text not null, key text not null);
create table if not exists reports (id text primary key, record text, country text, kind text not null, body text not null, place text, seen text, lat real, lon real, files text not null, salt text not null, status text not null, reason text, at text not null, decided text, receipt text not null);
create index if not exists reports_record on reports(record, status);
create table if not exists files (hash text primary key, type text not null, size integer not null, bytes blob not null, scope text not null);
create table if not exists funds (id text primary key, title text not null, country text not null, state text not null, listed integer not null default 0, at text not null, updated text not null);
create table if not exists fund_entries (fund text not null, seq integer not null, body text not null, primary key (fund, seq));`;

async function open(): Promise<Client> {
  if (URL_.startsWith("file:")) mkdirSync(dirname(resolve(URL_.slice(5))), { recursive: true });
  const db = createClient({ url: URL_, authToken: process.env.CIVIC_DB_TOKEN });
  await db.executeMultiple(TABLES);
  return db;
}
/** One connection, and one check at start-up that every published snapshot is in the log. */
export function civic(): Promise<Client> {
  g.__civic ??= open().then(async (db) => {
    const { rows } = await db.execute("select body from log");
    const known = new Set(rows.map((r) => r.body as string));
    for (const b of batches()) {
      const body = snapshotBody(b);
      if (!known.has(body)) await append(db, () => ({ body: JSON.parse(body) as LogBody, also: [] }));
    }
    return db;
  }).catch((e: unknown) => { g.__civic = undefined; throw e; });
  return g.__civic;
}
const snapshotBody = (b: ReturnType<typeof batches>[number]) => canonical({ type: "snapshot", source: b.source, at: b.at, asOf: b.asOf, records: b.records, root: b.root, added: b.added, changed: b.changed, removed: b.removed });

export type LogBody =
  | { type: "snapshot"; source: string; at: string; asOf: string; records: number; root: string; added: number; changed: number; removed: number }
  | { type: "report"; id: string; hash: string }
  | { type: "report-shown" | "report-removed"; id: string; reason: string }
  | { type: "fund"; fund: string; seq: number; hash: string };
export type LogEntry = { seq: number; at: string; body: LogBody };
/** The exact text whose hash sits in the tree. */
export const leafText = (e: { at: string; body: string }) => canonical({ at: e.at, body: JSON.parse(e.body) as Json });

let secret: string | null = null;
function logKey(): string {
  if (secret) return secret;
  if (process.env.LOG_KEY) return (secret = process.env.LOG_KEY);
  // No key given: make one and keep it next to the data, so heads stay checkable across restarts.
  const file = resolve(process.env.LOG_KEY_FILE ?? ".data/log.key");
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    try { writeFileSync(file, newKeys().secret, { mode: 0o600, flag: "wx" }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
  }
  return (secret = readFileSync(file, "utf8").trim());
}
export const logPublicKey = () => publicOf(logKey());

async function tree(db: Client) {
  const log = (g.__log ??= { leaves: [], tree: [[]] });
  const { rows } = await db.execute({ sql: "select seq, at, body from log where seq >= ? order by seq", args: [log.leaves.length] });
  // Two requests can read the same new rows. Each row is added once, and only in order.
  for (const r of rows) if (r.seq === log.leaves.length) log.leaves.push(leafHash(leafText({ at: r.at as string, body: r.body as string })));
  if (rows.length) log.tree = levels([...log.leaves]);
  return log;
}

/**
 * Adds one entry to the log, together with whatever it records, or neither.
 * The entry number is the primary key, so when two servers add at the same moment one of them fails and tries again.
 */
async function append<T>(db: Client, make: (at: string) => { body: LogBody; also: InStatement[]; give?: T }): Promise<{ seq: number; give?: T }> {
  for (let attempt = 0; ; attempt++) {
    const { leaves } = await tree(db);
    const seq = leaves.length;
    const at = new Date().toISOString();
    const { body, also, give } = make(at);
    const text = canonical(body as unknown as Json);
    const root = bytesToHex(levels([...leaves.slice(0, seq), leafHash(leafText({ at, body: text }))]).at(-1)![0]!);
    const head = { size: seq + 1, root, time: Date.parse(at) };
    try {
      await db.batch([
        { sql: "insert into log values (?,?,?)", args: [seq, at, text] },
        { sql: "insert into heads values (?,?,?,?,?)", args: [head.size, root, head.time, sign(headText(head), logKey()), logPublicKey()] }, ...also,
      ], "write");
      return { seq, give };
    } catch (e) {
      if (/fund_entries|funds\.id/.test(String(e))) throw new UserError("Someone added to this fund at the same moment. Look at the new entry, then try again.", 409);
      if (attempt >= 8 || !/UNIQUE|constraint|BUSY|locked/i.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * (attempt + 1)));
    }
  }
}

export async function latestHead(): Promise<SignedHead> {
  const { rows } = await (await civic()).execute("select * from heads order by size desc limit 1");
  const r = rows[0]!;
  return { size: r.size as number, root: r.root as string, time: r.time as number, sig: r.sig as string, key: r.key as string };
}
export async function logEntries(before: number | undefined, size: number): Promise<LogEntry[]> {
  const { rows } = await (await civic()).execute({ sql: "select * from log where seq < ? order by seq desc limit ?", args: [before ?? 1e15, size] });
  return rows.map((r) => ({ seq: r.seq as number, at: r.at as string, body: JSON.parse(r.body as string) as LogBody }));
}
export async function proveEntry(seq: number) {
  const db = await civic();
  const [{ tree: t, leaves }, { rows }] = await Promise.all([tree(db), db.execute({ sql: "select at, body from log where seq = ?", args: [seq] })]);
  const head = await latestHead();
  if (!rows[0] || seq >= head.size || leaves.length < head.size) throw new UserError("There is no such entry.", 404);
  const lv = leaves.length === head.size ? t : levels(leaves.slice(0, head.size));
  return { seq, entry: leafText({ at: rows[0].at as string, body: rows[0].body as string }), path: inclusionPath(seq, head.size, (l, i) => lv[l]![i]!).map(bytesToHex), head };
}
export async function proveGrowth(from: number) {
  const { leaves } = await tree(await civic());
  const head = await latestHead();
  if (from > head.size) return { head, path: null };
  return { head, path: consistencyPath(from, leaves.slice(0, head.size)).map(bytesToHex) };
}
export const snapshotSeq = async (source: string, root: string) => {
  const { rows } = await (await civic()).execute({ sql: "select seq from log where json_extract(body,'$.type') = 'snapshot' and json_extract(body,'$.source') = ? and json_extract(body,'$.root') = ? order by seq desc limit 1", args: [source, root] });
  return rows[0]?.seq as number | undefined;
};

/* ---------- files ---------- */

const START: Record<string, number[]> = { "image/jpeg": [0xff, 0xd8, 0xff], "application/pdf": [0x25, 0x50, 0x44, 0x46] };
/** Drops every part of a JPEG that can carry a place, a time or a device name. The browser already does this. This is for when it did not. */
export function stripJpeg(b: Uint8Array): Uint8Array {
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) throw new UserError("This photo is damaged.");
    const mark = b[i + 1]!;
    if (mark === 0xda) { keep.push(b.subarray(i)); break; }
    const end = i + 2 + ((b[i + 2]! << 8) | b[i + 3]!);
    if (end > b.length || end < i + 4) throw new UserError("This photo is damaged.");
    // APP0 and APP14 say how to decode the picture. The other APP parts and comments are about who took it and where.
    if (!((mark >= 0xe1 && mark <= 0xef && mark !== 0xee) || mark === 0xfe)) keep.push(b.subarray(i, end));
    i = end;
  }
  return Uint8Array.from(Buffer.concat(keep));
}
export function checkFile(bytes: Uint8Array, allow: string[]) {
  const type = allow.find((t) => START[t]!.every((x, i) => bytes[i] === x));
  if (!type) throw new UserError(allow.length > 1 ? "Only JPEG photos and PDF files can be attached." : "Only JPEG photos can be attached.");
  if (bytes.length > 4_000_000) throw new UserError("Files can be up to 4 MB each.");
  const clean = type === "image/jpeg" ? stripJpeg(bytes) : bytes;
  return { hash: bytesToHex(sha256(clean)), type, bytes: clean };
}
const saveFile = (f: ReturnType<typeof checkFile>, scope: string): InStatement => ({ sql: "insert or ignore into files values (?,?,?,?,?)", args: [f.hash, f.type, f.bytes.length, Buffer.from(f.bytes), scope] });
export async function readFile(hash: string, admin: boolean) {
  const { rows } = await (await civic()).execute({ sql: "select type, bytes, scope from files where hash = ?", args: [hash] });
  const f = rows[0];
  if (!f) return null;
  const scope = f.scope as string;
  if (scope.startsWith("report:") && !admin) {
    const { rows: r } = await (await civic()).execute({ sql: "select status from reports where id = ?", args: [scope.slice(7)] });
    if (r[0]?.status !== "shown") return null;
  }
  return { type: f.type as string, bytes: new Uint8Array(f.bytes as ArrayBuffer) };
}

/* ---------- citizen reports ---------- */

export const REPORT_KINDS = { missing: "Nothing was built", unfinished: "Left unfinished", poor: "Badly built", good: "Built as promised", bribe: "Someone asked for a bribe", other: "Something else" } as const;
export type ReportKind = keyof typeof REPORT_KINDS;
export type Report = { id: string; record: string | null; country: string | null; kind: ReportKind; body: string; place: string | null; seen: string | null; files: string[]; status: "waiting" | "shown" | "removed" | "withdrawn"; reason: string | null; at: string; hash: string };
const code = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[b % 31]!).join("");
const tidyCode = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, "");
const reportHash = (r: { id: string; record: string | null; kind: string; body: string; place: string | null; seen: string | null; files: string[]; salt: string }) =>
  hashText(canonical({ id: r.id, record: r.record, kind: r.kind, body: r.body, place: r.place, seen: r.seen, files: r.files, salt: r.salt }));

type RawReport = Record<string, string | null>;
const toReport = (r: RawReport): Report => {
  const files = JSON.parse(r.files!) as string[];
  const hash = reportHash({ id: r.id!, record: r.record!, kind: r.kind!, body: r.body!, place: r.place!, seen: r.seen!, files, salt: r.salt! });
  return { id: r.id!, record: r.record!, country: r.country!, kind: r.kind as ReportKind, body: r.body!, place: r.place!, seen: r.seen!, files, status: r.status as Report["status"], reason: r.reason!, at: r.at!, hash };
};
export async function addReport(x: { record?: string; country?: string; kind: ReportKind; body: string; place?: string; seen?: string; photos: Uint8Array[] }) {
  const db = await civic();
  const files = x.photos.map((p) => checkFile(p, ["image/jpeg"]));
  const id = code(8).toLowerCase();
  const receipt = code(16);
  const r = { id, record: x.record ?? null, kind: x.kind, body: x.body, place: x.place || null, seen: x.seen || null, files: files.map((f) => f.hash), salt: code(20) };
  const hash = reportHash(r);
  await append(db, (at) => ({
    body: { type: "report", id, hash },
    also: [
      { sql: "insert into reports values (?,?,?,?,?,?,?,null,null,?,?,'waiting',null,?,null,?)", args: [id, r.record, x.country ?? null, r.kind, r.body, r.place, r.seen, JSON.stringify(r.files), r.salt, at.slice(0, 13) + ":00:00Z", hashText(receipt)] },
      ...files.map((f) => saveFile(f, `report:${id}`)),
    ],
  }));
  return { id, hash, receipt: receipt.replace(/(.{4})(?=.)/g, "$1-") };
}
export async function reports(q: { record?: string; status?: string; limit?: number }): Promise<Report[]> {
  const cond = ["status = ?"];
  const args: (string | number)[] = [q.status ?? "shown"];
  if (q.record) { cond.push("record = ?"); args.push(q.record); }
  const { rows } = await (await civic()).execute({ sql: `select * from reports where ${cond.join(" and ")} order by at desc limit ?`, args: [...args, q.limit ?? 50] });
  return rows.map((r) => toReport(r as unknown as RawReport));
}
/** Reports that were taken down. The place they held stays visible, with the reason. */
export async function removedFor(record: string) {
  const { rows } = await (await civic()).execute({ sql: "select id, at, reason from reports where record = ? and status = 'removed' order by at desc limit 20", args: [record] });
  return rows.map((r) => ({ id: r.id as string, at: r.at as string, reason: r.reason as string }));
}
export async function byReceipt(receipt: string): Promise<Report> {
  const { rows } = await (await civic()).execute({ sql: "select * from reports where receipt = ?", args: [hashText(tidyCode(receipt))] });
  if (!rows[0]) throw new UserError("No report has this code. Check it for typing mistakes.", 404);
  return toReport(rows[0] as unknown as RawReport);
}
async function settle(id: string, to: "shown" | "removed" | "withdrawn", reason: string) {
  await append(await civic(), (at) => ({
    body: { type: to === "shown" ? "report-shown" : "report-removed", id, reason },
    also: [
      { sql: "update reports set status = ?, reason = ?, decided = ? where id = ?", args: [to, reason, at, id] },
      // Withdrawn means gone. Only the fingerprint stays in the log, and it says nothing about the content.
      ...(to === "withdrawn" ? [{ sql: "update reports set body = '', place = null, seen = null, files = '[]' where id = ?", args: [id] }, { sql: "delete from files where scope = ?", args: [`report:${id}`] }] : []),
    ],
  }));
}
export async function withdraw(receipt: string) {
  const r = await byReceipt(receipt);
  if (r.status === "withdrawn") throw new UserError("This report was already withdrawn.");
  await settle(r.id, "withdrawn", "Withdrawn by the person who sent it.");
}
export async function decide(id: string, show: boolean, reason: string) {
  const { rows } = await (await civic()).execute({ sql: "select status from reports where id = ?", args: [id] });
  if (!rows[0] || rows[0].status === "withdrawn") throw new UserError("There is no such report.", 404);
  await settle(id, show ? "shown" : "removed", reason);
}
export function isAdmin(req: Request): boolean {
  const want = process.env.ADMIN_KEY;
  const got = req.headers.get("x-admin-key");
  if (!want || !got) return false;
  return timingSafeEqual(sha256(utf8ToBytes(want)), sha256(utf8ToBytes(got)));
}

/* ---------- open funds ---------- */

export type FundRow = { id: string; title: string; country: string; state: State; listed: boolean; at: string; updated: string };
export async function fundEntries(id: string): Promise<Entry[]> {
  const { rows } = await (await civic()).execute({ sql: "select body from fund_entries where fund = ? order by seq", args: [id] });
  return rows.map((r) => JSON.parse(r.body as string) as Entry);
}
const toFund = (r: Record<string, unknown>): FundRow => ({ id: r.id as string, title: r.title as string, country: r.country as string, state: JSON.parse(r.state as string) as State, listed: !!r.listed, at: r.at as string, updated: r.updated as string });
export async function funds(all = false): Promise<FundRow[]> {
  const { rows } = await (await civic()).execute(`select * from funds ${all ? "" : "where listed = 1"} order by updated desc limit 100`);
  return rows.map((r) => toFund(r as unknown as Record<string, unknown>));
}
export async function fund(id: string): Promise<FundRow | null> {
  const { rows } = await (await civic()).execute({ sql: "select * from funds where id = ?", args: [id] });
  return rows[0] ? toFund(rows[0] as unknown as Record<string, unknown>) : null;
}
/** Runs one signed entry through the rules, and keeps it only if they allow it. */
export async function addFundEntry(d: Omit<Entry, "at">) {
  const db = await civic();
  const { rows } = await db.execute({ sql: "select state from funds where id = ?", args: [d.fund] });
  const before = rows[0] ? (JSON.parse(rows[0].state as string) as State) : null;
  if (!before && d.action.type !== "create") throw new UserError("There is no such fund.", 404);
  const { give } = await append(db, (at) => {
    const entry: Entry = { fund: d.fund, seq: d.seq, prev: d.prev, by: d.by, action: d.action, sig: d.sig, at };
    const state = apply(before, entry);
    return {
      body: { type: "fund", fund: d.fund, seq: d.seq, hash: state.head }, give: { entry, state },
      also: [
        { sql: "insert into fund_entries values (?,?,?)", args: [d.fund, d.seq, canonical(entry as unknown as Json)] },
        before ? { sql: "update funds set state = ?, updated = ? where id = ?", args: [JSON.stringify(state), at, d.fund] }
          : { sql: "insert into funds values (?,?,?,?,0,?,?)", args: [d.fund, state.plan.title, state.plan.country, JSON.stringify(state), at, at] },
      ],
    };
  });
  return give!;
}
export async function addFundFile(id: string, by: string, bytes: Uint8Array) {
  const f = await fund(id);
  if (!f) throw new UserError("There is no such fund.", 404);
  if (!["owner", "checker", "payee"].includes(roleOf(f.state, by))) throw new UserError("Only people with a part in this fund can add files.", 403);
  const file = checkFile(bytes, ["image/jpeg", "application/pdf"]);
  await (await civic()).execute(saveFile(file, `fund:${id}`));
  return { hash: file.hash, type: file.type };
}
export const listFund = async (id: string, on: boolean) => { await (await civic()).execute({ sql: "update funds set listed = ? where id = ?", args: [on ? 1 : 0, id] }); };
