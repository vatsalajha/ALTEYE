"use client";

import { CircleCheck, CircleX } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { bytesToHex, hashText, sha256 } from "@/core/canonical";
import { headOf, joinText, replay, roleOf, signDraft, type Action, type Entry } from "@/core/fund";
import { sign } from "@/core/sign";
import { cleanPhoto, says, send } from "../photo";
import { FundView, type Tools } from "./FundView";
import { bringKey, ensureKey, saveKey, useKey, useStash } from "./keys";

/** The fund as it stands, worked out here from the signed entries. The server's own opinion is never used. */
export function LiveFund({ id, first, listed }: { id: string; first: Entry[]; listed: boolean }) {
  const key = useKey();
  const [entries, setEntries] = useState(first);
  const [now, setNow] = useState(() => Date.parse(first.at(-1)!.at));
  const [invite, setInvite] = useState<{ seat: number; secret: string } | null>(null);
  const [error, setError] = useState("");
  const invites = useStash<string[]>(`invites.${id}`);
  const { state, good, error: broken } = useMemo(() => replay(entries), [entries]);
  const load = useCallback(async () => { const r = await fetch(`/api/funds/${id}`).catch(() => null); if (r?.ok) setEntries(((await r.json()) as { entries: Entry[] }).entries); }, [id]);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const start = setTimeout(() => { tick(); const m = /^#join=(\d)\.([0-9a-f]{64})$/.exec(location.hash); if (m) setInvite({ seat: +m[1]!, secret: m[2]! }); }, 0);
    const clock = setInterval(tick, 20000);
    const fresh = setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { clearTimeout(start); clearInterval(clock); clearInterval(fresh); };
  }, [load]);
  const act = async (action: Action) => {
    const k = ensureKey();
    const s = replay(entries).state!;
    try { await send("/api/funds", signDraft({ fund: id, seq: s.seq + 1, prev: headOf(s), by: k.public, action }, k.secret)); } finally { await load(); }
  };
  const upload: Tools["upload"] = async (f) => {
    const k = ensureKey();
    const blob = f.type.startsWith("image/") ? await cleanPhoto(f) : f;
    if (blob.size > 4_000_000) throw new Error(`${f.name} is over 4 MB. Make it smaller first.`);
    const hash = bytesToHex(sha256(new Uint8Array(await blob.arrayBuffer())));
    const { hash: kept } = await send<{ hash: string }>(`/api/funds/${id}/files`, blob, { "x-key": k.public, "x-signature": sign(`alteye file\n${hashText(id)}\n${hash}`, k.secret) });
    return { name: f.name, hash: kept };
  };
  if (!state) return <p className="error">This fund could not be read. {broken}</p>;
  const role = key ? roleOf(state, key.public) : "visitor";
  const seat = invite && state.plan.checkers[invite.seat];
  const join = async () => {
    setError("");
    try { const k = ensureKey(); await act({ type: "join", seat: invite!.seat, proof: sign(joinText(id, invite!.seat, k.public), invite!.secret) }); history.replaceState(null, "", location.pathname); setInvite(null); } catch (e) { setError(says(e)); }
  };
  return (
    <div className="stack-l">
      {!listed && <p className="note quiet panel">Only people with this address can find this fund. It joins the public list once a moderator has looked at it.</p>}
      {seat && !state.seats[invite!.seat] && role === "visitor" && <div className="panel stack"><h2>You are invited to check this fund</h2><p>{state.plan.owner} named you, <strong>{seat.name}</strong>, as a checker. Payments wait for people like you to look at the work and sign. Your name and your checks are public.</p>{error && <p className="error" role="alert">{error}</p>}<p><button className="btn" onClick={join}>Join as {seat.name}</button></p></div>}
      {role === "owner" && invites && state.seats.some((x) => !x) && <div className="panel stack"><h2>Invite your checkers</h2><p>Send each person their own link. It works once. Do not open the links yourself, because whoever opens one can take that seat.</p>{state.plan.checkers.map((c, i) => !state.seats[i] && invites[i] && <Invite key={i} name={c.name} url={`/funds/${id}#join=${i}.${invites[i]}`} />)}</div>}
      <FundView state={state} entries={entries} tools={{ me: key?.public ?? null, now, act: async (a) => { if (!key) ensureKey(); await act(a); }, upload, fileHref: (h) => `/api/files/${h}` }} />
      <div className={`note ${broken ? "" : "good"}`} role="status"><p className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>{broken ? <CircleX className="bad" aria-hidden="true" /> : <CircleCheck className="ok" aria-hidden="true" />}<span>{broken ? <><strong>Entry {good + 1} breaks the rules: {broken}</strong> Nothing from there on can be trusted.</> : <><strong>Your browser ran all {entries.length} entries through the rules, and they hold.</strong> Every signature is valid and nothing is missing in between.</>}</span></p></div>
      <KeyCard />
    </div>
  );
}
function Invite({ name, url }: { name: string; url: string }) {
  const [done, setDone] = useState(false);
  const full = typeof location === "undefined" ? url : location.origin + url;
  return <div className="field"><span>{name}</span><div className="row" style={{ flexWrap: "nowrap" }}><input className="input mono" readOnly value={full} aria-label={`Invitation link for ${name}`} onFocus={(e) => e.target.select()} /><button className="btn plain" onClick={() => navigator.clipboard.writeText(full).then(() => setDone(true), () => {})}>{done ? "Copied" : "Copy"}</button></div></div>;
}
export function KeyCard() {
  const key = useKey();
  const [error, setError] = useState("");
  return (
    <details className="panel"><summary>Your key</summary><div className="stack">
      <p className="measure">Your part in a fund belongs to a key kept in this browser. If you clear your browser or lose the device, the key is gone and nobody can restore it. Save a copy.</p>
      {key ? <><p className="small soft">Your code, safe to share</p><p className="mono">{key.public}</p><button className="btn plain" onClick={() => saveKey(key)}>Save a copy</button></> : <p><button className="btn plain" onClick={() => { try { ensureKey(); } catch (e) { setError(says(e)); } }}>Make a key</button></p>}
      <label className="field"><span>Use a saved key on this device</span><input type="file" accept=".txt,text/plain" onChange={async (e) => { setError(""); try { const f = e.target.files?.[0]; if (f) bringKey(await f.text()); } catch (x) { setError(says(x)); } }} /><small>{key ? "This replaces the key above. Save that one first." : "Choose the file you saved earlier."}</small></label>
      {error && <p className="error" role="alert">{error}</p>}
    </div></details>
  );
}
