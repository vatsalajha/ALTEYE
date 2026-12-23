"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LogEntry } from "@/server/civic";
import { says } from "./photo";
import { checkLogEntry, Steps, type LogProof } from "./Proof";
import { watchLog, watchSays, type Watch } from "./LogWatch";

const time = (s: string) => `${new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
function Say({ b, names }: { b: LogEntry["body"]; names: Record<string, string> }) {
  switch (b.type) {
    case "snapshot": return <><strong>{names[b.source] ?? b.source}</strong> imported: {b.records.toLocaleString("en-US")} records, {b.added.toLocaleString("en-US")} new, {b.changed.toLocaleString("en-US")} edited by the source, {b.removed.toLocaleString("en-US")} gone</>;
    case "report": return <><strong>Citizen report</strong> {b.id} received</>;
    case "report-shown": return <><strong>Citizen report</strong> {b.id} published: {b.reason}</>;
    case "report-removed": return <><strong>Citizen report</strong> {b.id} not shown: {b.reason}</>;
    case "fund": return <><strong>Open fund</strong> <Link href={`/funds/${b.fund}`}>{b.fund}</Link>, entry {b.seq + 1}</>;
  }
}
function Row({ e, names }: { e: LogEntry; names: Record<string, string> }) {
  const [ok, setOk] = useState<[boolean, boolean] | null>(null);
  const [bad, setBad] = useState("");
  const [hash, setHash] = useState("");
  const check = async () => { setBad(""); try { const r = await fetch(`/api/v1/log/proof?seq=${e.seq}`); if (!r.ok) throw new Error("The log could not be reached."); const p = (await r.json()) as LogProof; setOk(checkLogEntry(p)); setHash(p.head.root); } catch (x) { setBad(says(x)); } };
  return (
    <li className="entry"><div className="row between" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><div><p><Say b={e.body} names={names} /></p><p className="small soft num">Entry {e.seq + 1}, {time(e.at)}</p></div>{!ok && <button className="btn plain" onClick={check} aria-label={`Check entry ${e.seq + 1}`}>Check</button>}</div>
      {ok && <div style={{ marginTop: 8 }} role="status"><Steps steps={[{ say: "This entry is in the log", ok: ok[0] }, { say: "The log's signature is valid", ok: ok[1] }]} /><p className="mono soft">{hash}</p></div>}{bad && <p className="error" role="alert">{bad}</p>}
    </li>
  );
}
export function LogView({ first, total, names }: { first: LogEntry[]; total: number; names: Record<string, string> }) {
  const [list, setList] = useState(first);
  const [w, setW] = useState<Watch>({ state: "checking" });
  useEffect(() => { watchLog().then(setW, () => setW({ state: "offline" })); }, []);
  const more = async () => { const r = await fetch(`/api/v1/log?size=50&before=${list.at(-1)!.seq}`); if (r.ok) { const d = (await r.json()) as { entries: LogEntry[] }; setList([...list, ...d.entries]); } };
  return (
    <div className="stack-l">
      <div className={`note ${w.state === "broken" ? "" : w.state === "checking" || w.state === "offline" ? "quiet panel" : "good"}`} role="status"><p><strong>{watchSays(w)}</strong></p>{w.head && <p className="mono" style={{ marginTop: 6 }}>{w.head.root}</p>}</div>
      <section><h2>Entries</h2><ol className="list" style={{ marginTop: 16 }}>{list.map((e) => <Row key={e.seq} e={e} names={names} />)}</ol>{list.at(-1)!.seq > 0 && list.length < total && <p style={{ marginTop: 16 }}><button className="btn plain" onClick={more}>Show older entries</button></p>}</section>
    </div>
  );
}
