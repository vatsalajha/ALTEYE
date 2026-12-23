"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fundId, signDraft, type Action } from "@/core/fund";
import { newKeys } from "@/core/sign";
import { says, send } from "../photo";
import { ensureKey, stash } from "./keys";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export function NewFund({ countries }: { countries: [string, string, string][] }) {
  const router = useRouter();
  const [country, setCountry] = useState(countries[0]![0]);
  const [checkers, setCheckers] = useState(["", "", ""]);
  const [stages, setStages] = useState([{ name: "Materials on site", share: 40 }, { name: "Work finished", share: 60 }]);
  const [bids, setBids] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const currency = countries.find((c) => c[0] === country)![2];
  const sum = stages.reduce((n, s) => n + s.share, 0);
  const submit = async (form: HTMLFormElement) => {
    setBusy(true); setError("");
    try {
      const f = new FormData(form);
      const k = ensureKey();
      const names = checkers.map((c) => c.trim()).filter(Boolean);
      const invites = names.map(newKeys);
      const action: Action = {
        type: "create", title: str(f, "title"), purpose: str(f, "purpose"), place: str(f, "place"), country, currency, reserve: Number(str(f, "reserve")), moneyFrom: str(f, "from"), owner: str(f, "owner"),
        approvals: Number(str(f, "approvals")), checkers: names.map((name, i) => ({ name, invite: invites[i]!.public })), milestones: stages.map((s) => ({ name: s.name.trim(), share: s.share })),
        bidding: bids ? { closes: new Date(str(f, "closes")).toISOString() } : null, nonce: newKeys().public.slice(0, 16),
      };
      const id = fundId(action, k.public);
      await send("/api/funds", signDraft({ fund: id, seq: 0, prev: "0".repeat(64), by: k.public, action }, k.secret));
      stash(`invites.${id}`, invites.map((i) => i.secret));
      router.push(`/funds/${id}`);
    } catch (e) { setError(says(e)); setBusy(false); }
  };
  return (
    <form className="stack-l" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
      <section className="stack"><h2>The work</h2>
        <label className="field"><span>Name of work</span><input name="title" required minLength={4} maxLength={160} placeholder="New roof for the village school" /></label>
        <label className="field"><span>What is it for?</span><textarea name="purpose" required minLength={10} maxLength={3000} rows={4} /></label>
        <div className="two"><label className="field"><span>Country</span><select value={country} onChange={(e) => setCountry(e.target.value)}>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label><label className="field"><span>Place</span><input name="place" required maxLength={160} /></label></div>
      </section>
      <section className="stack"><h2>The money</h2>
        <div className="two"><label className="field"><span>Amount set aside ({currency})</span><input name="reserve" type="number" min="1" step="0.01" required /></label><label className="field"><span>Where it comes from</span><input name="from" required minLength={2} maxLength={200} placeholder="Ward development fund" /></label><label className="field"><span>Who runs the fund</span><input name="owner" required minLength={2} maxLength={120} placeholder="School committee" /></label></div>
      </section>
      <section className="stack"><h2>The checkers</h2>
        <p className="measure">They look at the work and sign before any payment. Choose people who do not depend on you or the contractor. Their names are public.</p>
        {checkers.map((c, i) => <div key={i} className="row" style={{ flexWrap: "nowrap", alignItems: "end" }}><label className="field" style={{ flex: 1 }}><span>Checker {i + 1}</span><input value={c} required maxLength={120} onChange={(e) => setCheckers(checkers.map((x, k) => (k === i ? e.target.value : x)))} /></label>{checkers.length > 1 && <button type="button" className="btn plain" onClick={() => setCheckers(checkers.filter((_, k) => k !== i))} aria-label={`Remove checker ${i + 1}`}>Remove</button>}</div>)}
        {checkers.length < 9 && <button type="button" className="linkish" onClick={() => setCheckers([...checkers, ""])}>Add a checker</button>}
        <label className="field"><span>Approvals needed for each payment</span><select name="approvals" key={checkers.length} defaultValue={Math.min(2, checkers.length)}>{checkers.map((_, i) => <option key={i} value={i + 1}>{i + 1} of {checkers.length}</option>)}</select></label>
      </section>
      <section className="stack"><h2>The stages</h2>
        <p className="measure">Money is released stage by stage. Keep a good share for the end.</p>
        {stages.map((s, i) => <div key={i} className="row" style={{ flexWrap: "nowrap", alignItems: "end" }}><label className="field" style={{ flex: 1 }}><span>Stage {i + 1}</span><input value={s.name} required minLength={2} maxLength={200} onChange={(e) => setStages(stages.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} /></label><label className="field" style={{ width: 90 }}><span>Share %</span><input type="number" min={1} max={100} step={1} required value={s.share || ""} onChange={(e) => setStages(stages.map((x, k) => (k === i ? { ...x, share: Math.round(Number(e.target.value)) } : x)))} /></label>{stages.length > 1 && <button type="button" className="btn plain" onClick={() => setStages(stages.filter((_, k) => k !== i))} aria-label={`Remove stage ${i + 1}`}>Remove</button>}</div>)}
        <div className="row">{stages.length < 12 && <button type="button" className="linkish" onClick={() => setStages([...stages, { name: "", share: Math.max(0, 100 - sum) }])}>Add a stage</button>}<span className={sum === 100 ? "soft" : "error"} role="status">Shares add up to {sum}%{sum !== 100 && ". They must reach exactly 100%."}</span></div>
      </section>
      <section className="stack"><h2>Choosing the contractor</h2>
        <div className="two"><label className="choice"><input type="radio" checked={bids} onChange={() => setBids(true)} />Take sealed bids</label><label className="choice"><input type="radio" checked={!bids} onChange={() => setBids(false)} />Give it out directly, with a public reason</label></div>
        {bids && <label className="field"><span>Bidding closes</span><input type="datetime-local" name="closes" required /><small>Give people time. Two to three weeks is usual for public works.</small></label>}
      </section>
      <p className="note quiet panel">Once signed, the plan cannot be edited or deleted. Only the amount can change, and only if the checkers agree.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy || sum !== 100}>{busy ? "Signing…" : "Sign and publish the plan"}</button>
    </form>
  );
}
