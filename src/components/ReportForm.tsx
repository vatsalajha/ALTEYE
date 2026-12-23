/* eslint-disable @next/next/no-img-element -- Previews are local blobs. */
"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useState } from "react";
import { cleanPhoto, says, send } from "./photo";

type Sent = { id: string; hash: string; receipt: string };
export function ReportForm({ record, title, kinds }: { record?: string; title?: string; kinds: Record<string, string> }) {
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const add = async (files: FileList | null) => {
    setError("");
    try {
      const list = [...(files ?? [])].slice(0, 4 - photos.length);
      const clean = await Promise.all(list.map((f) => cleanPhoto(f)));
      setPhotos((p) => [...p, ...clean.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))].slice(0, 4));
    } catch (e) { setError(says(e)); }
  };
  const submit = async (form: HTMLFormElement) => {
    setBusy(true);
    setError("");
    const body = new FormData(form);
    body.delete("pick");
    if (record) body.set("record", record);
    photos.forEach((p, i) => body.append("photo", p.blob, `${i + 1}.jpg`));
    try { setSent(await send<Sent>("/api/reports", body)); scrollTo({ top: 0 }); } catch (e) { setError(says(e)); }
    setBusy(false);
  };

  if (sent) return (
    <div className="panel stack" role="status">
      <h2>Your report is in</h2>
      <p>This is your receipt code. Write it down or take a screenshot. It is the only way to check on your report or take it back, and we cannot send it again.</p>
      <p className="code">{sent.receipt}</p>
      <p>A person reads each report before it is shown, to keep out private details and abuse. Its fingerprint is already in the <Link href="/log">public log</Link>, so nobody can say later that it was never sent.</p>
      <p className="row"><Link className="btn" href={record ? `/r/${record}` : "/"}>Done</Link><Link href="/report/status">Check it later with your code</Link></p>
    </div>
  );
  return (
    <form className="stack-l" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
      <fieldset><legend className="label" style={{ marginBottom: 8 }}>What did you see?</legend>
        <div className="two" style={{ gap: 8 }}>{Object.entries(kinds).map(([k, v]) => <label className="choice" key={k}><input type="radio" name="kind" value={k} required />{v}</label>)}</div>
      </fieldset>
      <label className="field"><span>Describe it</span><textarea name="body" required minLength={20} maxLength={4000} rows={6} /><small>What is there now, and how it differs from the board or the record. Leave out names of private people, and anything that could tell others who you are.</small></label>
      <div className="two">
        <label className="field"><span>{record ? "Where exactly (optional)" : "Where is it?"}</span><input name="place" required={!record} maxLength={200} placeholder="Village, ward or landmark" /></label>
        <label className="field"><span>When did you see it? (optional)</span><input name="seen" type="date" max={today} /></label>
      </div>
      <div className="stack">
        <label className="field"><span>Photos (up to four, optional)</span><input name="pick" type="file" accept="image/*" multiple disabled={photos.length >= 4} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /><small>Location, time and phone details are removed on your device before anything is sent. Look at what the picture itself shows: faces, number plates, your house.</small></label>
        {photos.length > 0 && <div className="photos">{photos.map((p, i) => <div key={p.url} style={{ position: "relative" }}><img src={p.url} alt={`Photo ${i + 1} to be sent`} /><button type="button" className="btn plain" style={{ position: "absolute", top: 4, right: 4, padding: 8, minHeight: 36, background: "var(--paper)" }} aria-label={`Remove photo ${i + 1}`} onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((x) => x !== p)); }}><X size={16} aria-hidden="true" /></button></div>)}</div>}
      </div>
      <p className="note quiet small">No name, account or email is asked for, and your internet address is not stored. Your phone company or anyone watching your network could still see that you visited this site. If that is a danger to you, use <a href="https://www.torproject.org" rel="noreferrer">Tor Browser</a>.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? "Sending…" : title ? "Send report on this work" : "Send report"}</button>
    </form>
  );
}
