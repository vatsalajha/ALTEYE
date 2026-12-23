/**
 * Stamps the public log through OpenTimestamps: npm run anchor -- https://your-site.example
 * Free calendars collect fingerprints and put one summary of them all into the Bitcoin chain. No coin, no account.
 * Only a 32-byte hash is sent.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hexToBytes, sha256, utf8ToBytes } from "../src/core/canonical.ts";
import { proofFile } from "../src/core/ots.ts";
import { headText, verify, type SignedHead } from "../src/core/sign.ts";

const site = process.argv[2] ?? "http://localhost:3000";
const { head } = (await (await fetch(`${site}/api/v1/log?size=1`)).json()) as { head: SignedHead };
if (!verify(headText(head), head.sig, head.key)) throw new Error("The log's signature does not check out. Nothing was stamped.");
const text = headText(head);
const digest = sha256(utf8ToBytes(text));
hexToBytes(head.root);

const CALENDARS = ["https://a.pool.opentimestamps.org", "https://b.pool.opentimestamps.org", "https://alice.btc.calendar.opentimestamps.org"];
const answers = (await Promise.allSettled(CALENDARS.map(async (c) => {
  const r = await fetch(`${c}/digest`, { method: "POST", body: digest, headers: { Accept: "application/vnd.opentimestamps.v1" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${c} answered ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}))).flatMap((r) => (r.status === "fulfilled" ? [r.value] : (console.warn(String(r.reason)), [])));
if (!answers.length) throw new Error("No calendar answered. Try again later.");

const dir = new URL("../public/anchors/", import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const name = `log-${head.size}.txt`;
writeFileSync(dir + name, text);
writeFileSync(`${dir}${name}.ots`, proofFile(digest, answers));
const list = existsSync(`${dir}index.json`) ? (JSON.parse(readFileSync(`${dir}index.json`, "utf8")) as { size: number }[]) : [];
writeFileSync(`${dir}index.json`, JSON.stringify([...list.filter((a) => a.size !== head.size), { size: head.size, root: head.root, at: new Date().toISOString(), file: `${name}.ots` }], null, 1));
console.log(`Stamped ${head.size} entries with ${answers.length} calendars. In a few hours, check it with: ots verify public/anchors/${name}.ots`);
