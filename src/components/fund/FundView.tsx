"use client";

import { Flag } from "lucide-react";
import { useState } from "react";
import { approved, entryHash, leftIn, paid, questions, received, REVEAL_HOURS, roleOf, sealOf, type Action, type Claim, type Entry, type File as Evidence, type State } from "@/core/fund";
import { exact, short } from "@/core/money";
import { says } from "../photo";
import { stash, unstash } from "./keys";

export type Tools = { me: string | null; now: number; act: (a: Action) => Promise<void>; upload: (f: File) => Promise<Evidence>; fileHref?: (h: string) => string; keep?: { get: (id: string) => Sealed | null; set: (id: string, s: Sealed) => void } };
export type Sealed = { amount: number; salt: string; name: string };
const when = (s: string | number) => `${new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`;
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** A form that sends one entry, and shows the rule in the way if there is one. */
function Act({ label, make, tools, children, plain }: { label: string; make: (f: FormData) => Action | Promise<Action>; tools: Tools; children?: React.ReactNode; plain?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      setBusy(true); setError("");
      try { await tools.act(await make(new FormData(form))); form.reset(); } catch (x) { setError(says(x)); }
      setBusy(false);
    }}>
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className={plain ? "btn plain" : "btn"} disabled={busy}>{busy ? "Signing…" : label}</button>
    </form>
  );
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const files = (f: FormData, tools: Tools) => Promise.all(f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0).map(tools.upload));
const Text = ({ name, label, hint, need = true }: { name: string; label: string; hint?: string; need?: boolean }) => <label className="field"><span>{label}</span><textarea name={name} required={need} maxLength={3000} rows={3} />{hint && <small>{hint}</small>}</label>;
const Pick = ({ need, label = "Photos or bills" }: { need?: boolean; label?: string }) => <label className="field"><span>{label}</span><input type="file" name="files" multiple accept="image/*,application/pdf" required={need} /><small>Photos lose their location before they are sent. Everyone can see these files.</small></label>;
const Files = ({ list, href }: { list: Evidence[]; href?: Tools["fileHref"] }) => list.length ? <p className="small row">{list.map((f) => href ? <a key={f.hash} href={href(f.hash)}>{f.name}</a> : <span key={f.hash}>{f.name}</span>)}</p> : null;

const STATUS: Record<Claim["status"], string> = { waiting: "Waiting for checks", approved: "Approved, not paid yet", refused: "Refused", paid: "Paid, not confirmed yet", received: "Paid and received", missing: "Payment never arrived" };

function next(s: State, now: number): string {
  if (s.closed) return "This fund is closed.";
  const joined = s.seats.filter(Boolean).length;
  const closes = s.plan.bidding ? Date.parse(s.plan.bidding.closes) : 0;
  if (!s.award) {
    if (joined < s.plan.approvals) return `Waiting for checkers to join: ${joined} of ${s.plan.approvals} needed so far.`;
    if (now < closes) return `Taking sealed bids until ${when(closes)}. ${many(s.bids.length, "bid")} so far.`;
    if (s.plan.bidding && s.bids.some((b) => b.amount === undefined) && now < closes + REVEAL_HOURS * 3600000) return `Bidders are opening their prices, until ${when(closes + REVEAL_HOURS * 3600000)}.`;
    return `Waiting for ${s.plan.owner} to award the work.`;
  }
  const c = s.claims.find((x) => ["missing", "approved", "waiting", "paid"].includes(x.status));
  if (c) return `"${s.plan.milestones[c.milestone]!.name}": ${STATUS[c.status].toLowerCase()}.`;
  return s.plan.milestones.some((_, i) => leftIn(s, i) > 0) ? `Waiting for ${s.award.name} to finish the next stage and claim for it.` : `Everything is settled. ${s.plan.owner} can close the fund.`;
}

export function FundView({ state: s, entries, tools }: { state: State; entries: Entry[]; tools: Tools }) {
  const cur = s.plan.currency;
  const role = tools.me ? roleOf(s, tools.me) : "visitor";
  const keep = tools.keep ?? { get: (id: string) => unstash<Sealed>(`bid.${id}.${tools.me}`), set: (id: string, v: Sealed) => stash(`bid.${id}.${tools.me}`, v) };
  const closes = s.plan.bidding ? Date.parse(s.plan.bidding.closes) : 0;
  const mine = s.bids.find((b) => b.by === tools.me);
  const ask = questions(s, tools.now);
  const amend = s.amends.find((m) => m.status === "waiting");
  const candidates = s.bids.filter((b) => b.amount !== undefined).sort((a, b) => a.amount! - b.amount!);
  const awardable = role === "owner" && !s.award && !s.closed;

  return (
    <div className="stack-l">
      <div className="board"><div className="board-in">
        <div className="board-head"><p>Open fund</p><h1>{s.plan.title}</h1></div>
        <dl>
          <div className="wide long"><dt>Run by</dt><dd>{s.plan.owner}<small>Money from {s.plan.moneyFrom}</small></dd></div>
          <div className="wide long"><dt>Contractor</dt><dd>{s.award?.name ?? "Not awarded yet"}</dd></div>
          <div className="wide"><dt>Set aside</dt><dd>{short(s.reserve, cur)}<small className="num">{exact(s.reserve, cur)}</small></dd></div>
          <div className="wide"><dt>Contract price</dt><dd>{s.award ? <>{short(s.award.amount, cur)}<small className="num">{exact(s.award.amount, cur)}</small></> : "Not awarded yet"}</dd></div>
          <div className="full"><dt>Now</dt><dd>{next(s, tools.now)}</dd></div>
        </dl>
      </div></div>

      {ask.length > 0 && <section className="stack"><h2>Worth asking about</h2><ul className="signs" style={{ gap: 10 }}>{ask.map((q) => <li className="sign" key={q}><Flag size={20} aria-hidden="true" />{q}</li>)}</ul></section>}

      <section className="stack"><h2>The money</h2>
        <div className="panel"><ol className="trail">
          {([["Set aside", s.reserve, ""], ["Promised", s.award?.amount, "After the award"], ["Approved by the checkers", approved(s), ""], ["Paid", paid(s), "As recorded by the owner, with a bank reference"], ["Received", received(s), "As confirmed by the contractor"]] as const).map(([name, n, say]) => <li key={name} className={n ? undefined : "gap"}><div><h3>{name}</h3>{say && <p className="soft small">{say}</p>}</div><p className="figure num">{n ? exact(n, cur) : "None yet"}</p></li>)}
        </ol></div>
      </section>

      {s.award && <section className="stack"><h2>Stages of the work</h2>
        {s.plan.milestones.map((m, i) => {
          const claims = s.claims.filter((c) => c.milestone === i);
          const left = leftIn(s, i);
          return (
            <div className="panel stack" key={i}>
              <div className="row between"><h3>{m.name}</h3><p className="soft">{m.share}% of the price, {left > 0 ? `${exact(left, cur)} not claimed yet` : "fully claimed"}</p></div>
              {claims.map((c) => (
                <div key={c.seq} className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                  <div className="row between"><p><strong className="num">{exact(c.amount, cur)}</strong> claimed {when(c.at)}</p><strong className={c.status === "missing" || c.status === "refused" ? "bad" : c.status === "received" ? "ok" : undefined}>{STATUS[c.status]}</strong></div>
                  <p>{c.note}</p><Files list={c.files} href={tools.fileHref} />
                  {c.checks.map((k) => <div key={k.by}><p><strong className={k.ok ? "ok" : "bad"}>{k.ok ? "Approved" : "Refused"}</strong> by {k.name}: {k.note}</p><Files list={k.files} href={tools.fileHref} /></div>)}
                  {c.paidAt && <p className="small soft">Paid {when(c.paidAt)}, reference {c.reference}</p>}
                  {role === "checker" && c.status === "waiting" && !c.checks.some((k) => k.by === tools.me) && <Act tools={tools} label="Sign my check" make={async (f) => ({ type: "check", claim: c.seq, ok: str(f, "ok") === "yes", note: str(f, "note"), files: await files(f, tools) })}>
                    <div className="two"><label className="choice"><input type="radio" name="ok" value="yes" required />Approve: I have seen it</label><label className="choice"><input type="radio" name="ok" value="no" />Refuse</label></div>
                    <Text name="note" label="What did you check?" /><Pick label="Your own photos (optional)" /></Act>}
                  {role === "owner" && c.status === "approved" && <Act tools={tools} label={`Record payment of ${exact(c.amount, cur)}`} make={(f) => ({ type: "pay", claim: c.seq, reference: str(f, "ref") })}><label className="field"><span>Bank or transfer reference</span><input name="ref" required maxLength={200} /><small>Pay through your bank first. This records the payment and does not send money.</small></label></Act>}
                  {role === "payee" && (c.status === "paid" || c.status === "missing") && <div className="two">
                    <Act tools={tools} label="Yes, the money arrived" make={() => ({ type: "received", claim: c.seq, ok: true, note: "" })} />
                    {c.status === "paid" && <Act tools={tools} plain label="It did not arrive" make={(f) => ({ type: "received", claim: c.seq, ok: false, note: str(f, "note") })}><label className="field"><span>What is missing?</span><input name="note" required minLength={5} maxLength={2000} /></label></Act>}</div>}
                </div>))}
              {role === "payee" && left > 0 && !s.closed && <details><summary>Claim for this stage</summary><Act tools={tools} label="Sign and send claim" make={async (f) => ({ type: "claim", milestone: i, amount: Number(str(f, "amount")), note: str(f, "note"), files: await files(f, tools) })}>
                <label className="field"><span>Amount ({cur})</span><input name="amount" type="number" step="0.01" min="0.01" max={left} defaultValue={left} required /></label><Text name="note" label="What was done?" /><Pick need /></Act></details>}
            </div>);
        })}
      </section>}

      {s.plan.bidding && <section className="stack"><h2>Bids</h2>
        {s.bids.length ? <div className="scroll"><table><thead><tr><th>Bidder</th><th>Sealed</th><th className="r">Price</th></tr></thead><tbody>{s.bids.map((b) => <tr key={b.by}><th scope="row">{b.name}{s.award?.payee === b.by && <span className="ok"> (awarded)</span>}</th><td>{when(b.at)}</td><td className="r">{b.amount === undefined ? "Sealed" : exact(b.amount, cur)}</td></tr>)}</tbody></table></div> : <p>No bids yet.</p>}
        {!s.closed && tools.now < closes && role === "visitor" && <div className="panel"><Act tools={tools} label="Seal my bid" make={(f) => { const v: Sealed = { name: str(f, "name"), amount: Number(str(f, "amount")), salt: random() }; keep.set(s.id, v); return { type: "seal", name: v.name, seal: sealOf(s.id, tools.me!, v.amount, v.salt) }; }}>
          <h3>Bid for this work</h3><p>Your price stays in this browser. Only its seal is published now. After {when(closes)} come back on this same device and open it.</p>
          <div className="two"><label className="field"><span>Your name or firm</span><input name="name" required minLength={2} maxLength={120} /></label><label className="field"><span>Your price ({cur})</span><input name="amount" type="number" step="0.01" min="0.01" required /></label></div></Act></div>}
        {mine && mine.amount === undefined && !s.award && tools.now < closes && <p className="note quiet">Your bid is sealed. Come back on this device after {when(closes)} to open the price.</p>}
        {mine && mine.amount === undefined && !s.award && tools.now >= closes && (keep.get(s.id) ? <div className="panel"><Act tools={tools} label={`Open my price: ${exact(keep.get(s.id)!.amount, cur)}`} make={() => { const v = keep.get(s.id)!; return { type: "reveal", amount: v.amount, salt: v.salt }; }} /></div> : <p className="error">Your price was sealed in a different browser. Open it there.</p>)}
      </section>}

      {awardable && <section className="panel"><Act tools={tools} label="Sign the award" make={(f) => {
        if (!s.plan.bidding) return { type: "award", payee: str(f, "payee"), name: str(f, "name"), amount: Number(str(f, "amount")), reason: str(f, "reason") };
        const b = candidates.find((x) => x.by === str(f, "payee"))!;
        return { type: "award", payee: b.by, name: b.name, amount: b.amount!, reason: str(f, "reason") };
      }}>
        <h2>Award the work</h2>
        {s.plan.bidding ? (candidates.length ? <fieldset className="stack"><legend className="sr">Choose a bid</legend>{candidates.map((b, i) => <label className="choice" key={b.by}><input type="radio" name="payee" value={b.by} required />{b.name}, {exact(b.amount!, cur)}{i === 0 && " (lowest)"}</label>)}</fieldset> : <p>No open bids to choose from yet.</p>)
          : <div className="two"><label className="field"><span>Contractor</span><input name="name" required maxLength={120} /></label><label className="field"><span>Price ({cur})</span><input name="amount" type="number" step="0.01" min="0.01" required /></label><label className="field" style={{ gridColumn: "1/-1" }}><span>The contractor&apos;s code</span><input name="payee" required pattern="[0-9a-f]{64}" /><small>They find it at the bottom of this page, under &ldquo;Your key&rdquo;.</small></label></div>}
        <Text name="reason" label="Reason" hint="If it is not the lowest bid, say why. This is public and stays." />
      </Act></section>}
      {s.award && <section className="stack"><h2>Why {s.award.name}</h2><p className="measure">{s.award.reason}</p><p className="small soft">Awarded {when(s.award.at)}{s.plan.bidding ? `, ${many(s.award.bidders, "bid")}${s.award.lowest ? ", this was the lowest" : ", this was not the lowest"}` : ", without bidding"}.</p></section>}

      <section className="stack"><h2>What it is for</h2><p className="measure" style={{ whiteSpace: "pre-line" }}>{s.plan.purpose}</p>
        <dl className="facts"><div><dt>Place</dt><dd>{s.plan.place}</dd></div><div><dt>Checkers</dt><dd>{s.plan.checkers.map((c, i) => `${c.name}${s.seats[i] ? "" : " (not joined yet)"}`).join(", ")}</dd></div><div><dt>Approvals needed for each payment</dt><dd>{s.plan.approvals} of {s.plan.checkers.length}</dd></div><div><dt>Stages</dt><dd>{s.plan.milestones.map((m) => `${m.name} ${m.share}%`).join(", ")}</dd></div></dl></section>

      {amend && <section className="panel stack"><h2>A change is waiting</h2><p>{s.plan.owner} wants to change the amount set aside from {exact(amend.from, cur)} to <strong>{exact(amend.reserve, cur)}</strong>. Reason: {amend.reason}</p>
        {role === "checker" && !amend.votes.some((v) => v.by === tools.me) && <div className="two"><Act tools={tools} label="Agree" make={() => ({ type: "agree", amend: amend.seq, ok: true, note: "" })} /><Act tools={tools} plain label="Do not agree" make={() => ({ type: "agree", amend: amend.seq, ok: false, note: "" })} /></div>}</section>}

      {role !== "visitor" && !s.closed && <section className="stack"><h2>More</h2>
        {role === "owner" && !amend && <details><summary>Change the amount set aside</summary><Act tools={tools} label="Propose the change" make={(f) => ({ type: "amend", reserve: Number(str(f, "n")), reason: str(f, "reason") })}><label className="field"><span>New amount ({cur})</span><input name="n" type="number" step="0.01" min="0.01" required /></label><Text name="reason" label="Reason" hint="The checkers have to agree before it takes effect." /></Act></details>}
        <details><summary>Add a public note</summary><Act tools={tools} label="Sign the note" make={async (f) => ({ type: "note", text: str(f, "text"), files: role === "bidder" ? [] : await files(f, tools) })}><Text name="text" label="Note" />{role !== "bidder" && <Pick />}</Act></details>
        {role === "owner" && <details><summary>Close the fund</summary><Act tools={tools} label="Close for good" make={(f) => ({ type: "close", summary: str(f, "text") })}><Text name="text" label="How did it end?" /></Act></details>}
      </section>}

      <Timeline entries={entries} s={s} href={tools.fileHref} />
    </div>
  );
}

function tell(e: Entry, s: State): string {
  const a = e.action;
  const cur = s.plan.currency;
  const stage = (seq: number) => { const c = s.claims.find((x) => x.seq === seq); return c ? `"${s.plan.milestones[c.milestone]!.name}"` : "a claim"; };
  const who = e.by === s.owner ? s.plan.owner : (s.plan.checkers[s.seats.indexOf(e.by)]?.name ?? s.bids.find((b) => b.by === e.by)?.name ?? s.award?.name ?? "Someone");
  switch (a.type) {
    case "create": return `${who} set aside ${exact(a.reserve, cur)}`;
    case "join": return `${who} joined as a checker`;
    case "seal": return `${a.name} sealed a bid`;
    case "reveal": return `${who} opened their price: ${exact(a.amount, cur)}`;
    case "award": return `${who} awarded the work to ${a.name} for ${exact(a.amount, cur)}`;
    case "claim": return `${who} claimed ${exact(a.amount, cur)} for ${stage(e.seq)}`;
    case "check": return `${who} ${a.ok ? "approved" : "refused"} the claim for ${stage(a.claim)}`;
    case "pay": return `${who} paid the claim for ${stage(a.claim)}`;
    case "received": return `${who} ${a.ok ? "confirmed" : "did not receive"} the payment for ${stage(a.claim)}`;
    case "amend": return `${who} proposed changing the amount to ${exact(a.reserve, cur)}`;
    case "agree": return `${who} ${a.ok ? "agreed to" : "refused"} the change of amount`;
    case "note": return `${who} noted: ${a.text}`;
    case "close": return `${who} closed the fund: ${a.summary}`;
  }
}
const Timeline = ({ entries, s, href }: { entries: Entry[]; s: State; href?: Tools["fileHref"] }) => (
  <section className="stack"><h2>Everything that happened</h2>
    <ol className="list">{[...entries].reverse().map((e) => <li key={e.seq} className="entry"><p>{tell(e, s)}</p>{e.action.type === "note" && <Files list={e.action.files} href={href} />}<p className="small soft">{when(e.at)} · <span className="mono" title={entryHash(e)}>{entryHash(e).slice(0, 16)}</span></p></li>)}</ol>
  </section>
);
