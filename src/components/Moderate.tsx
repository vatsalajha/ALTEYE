/* eslint-disable @next/next/no-img-element -- Unpublished photos are fetched with the moderator key and shown from memory. */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Report } from "@/server/civic";
import { says, send } from "./photo";

type Desk = { waiting: Report[]; shown: Report[]; names: Record<string, string>; funds: { id: string; title: string; listed: boolean; at: string }[] };
function Hidden({ hash, admin }: { hash: string; admin: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let made = "";
    fetch(`/api/files/${hash}`, { headers: { "x-admin-key": admin } }).then((r) => r.blob()).then((b) => { made = URL.createObjectURL(b); setUrl(made); }, () => {});
    return () => URL.revokeObjectURL(made);
  }, [hash, admin]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Photo sent with this report" /></a> : null;
}
function Item({ r, name, admin, act }: { r: Report; name?: string; admin: string; act: (id: string, show: boolean, reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <article className="entry stack"><p className="small soft">{r.kind}, {[r.place, r.seen, r.at.slice(0, 10)].filter(Boolean).join(", ")}</p>{r.record && <p><Link href={`/r/${r.record}`}>{name ?? r.record}</Link></p>}<p>{r.body}</p>
      <div className="photos">{r.files.map((h) => <Hidden key={h} hash={h} admin={admin} />)}</div>
      <label className="field"><span>Reason (published)</span><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={r.status === "waiting" ? "First-hand, no private details" : "Names a private person"} /></label>
      <div className="row">{r.status === "waiting" && <button className="btn" disabled={reason.length < 3} onClick={() => act(r.id, true, reason)}>Publish</button>}<button className="btn plain" disabled={reason.length < 3} onClick={() => act(r.id, false, reason)}>{r.status === "waiting" ? "Refuse" : "Take down"}</button></div>
    </article>
  );
}
export function Moderate() {
  const [key, setKey] = useState("");
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState("");
  const call = async (body: object) => { setError(""); try { setDesk(await send<Desk>("/api/admin", body, { "x-admin-key": key })); } catch (e) { setError(says(e)); } };
  const act = (id: string, show: boolean, reason: string) => void call({ do: "report", id, show, reason });
  return (
    <div className="stack-l">
      {!desk && <form className="stack" onSubmit={(e) => { e.preventDefault(); void call({ do: "list" }); }}><label className="field"><span>Moderator key</span><input type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" /></label><button className="btn">Open</button></form>}
      {error && <p className="error" role="alert">{error}</p>}
      {desk && <>
        <section><h2>Waiting ({desk.waiting.length})</h2>{desk.waiting.map((r) => <Item key={r.id} r={r} name={r.record ? desk.names[r.record] : undefined} admin={key} act={act} />)}{!desk.waiting.length && <p className="soft">Nothing to read.</p>}</section>
        <section><h2>Published ({desk.shown.length})</h2>{desk.shown.map((r) => <Item key={r.id} r={r} name={r.record ? desk.names[r.record] : undefined} admin={key} act={act} />)}</section>
        <section><h2>Open funds ({desk.funds.length})</h2><ul className="list">{desk.funds.map((f) => <li key={f.id} className="entry row between"><Link href={`/funds/${f.id}`}>{f.title}</Link><button className="btn plain" onClick={() => void call({ do: "fund", id: f.id, listed: !f.listed })}>{f.listed ? "Take off the list" : "Put on the list"}</button></li>)}</ul></section>
      </>}
    </div>
  );
}
