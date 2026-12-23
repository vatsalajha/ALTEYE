"use client";

import { CircleX, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { hashText } from "@/core/canonical";
import { apply, fundId, headOf, joinText, leftIn, replay, sealOf, signDraft, type Action, type Entry, type State } from "@/core/fund";
import { newKeys, sign, type Keys } from "@/core/sign";
import { says } from "../photo";
import { FundView, type Sealed } from "./FundView";

const HOUR = 3600000;
const PEOPLE = { owner: "Meera, runs the fund", amy: "Asha, checker", ben: "Bimal, checker", cat: "Chitra, checker", low: "Rao Builders", high: "Singh & Sons", cousin: "Meera's cousin" } as const;
type Who = keyof typeof PEOPLE;
type World = { keys: Record<Who, Keys>; entries: Entry[]; state: State; clock: number; bids: Record<string, Sealed> };

function add(w: World | null, keys: World["keys"], who: Who, action: Action, clock: number): { state: State; entry: Entry } {
  const s = w?.state ?? null;
  const d = signDraft({ fund: s?.id ?? fundId(action, keys[who].public), seq: s ? s.seq + 1 : 0, prev: headOf(s), by: keys[who].public, action }, keys[who].secret);
  const entry: Entry = { ...d, at: new Date(clock).toISOString() };
  return { entry, state: apply(s, entry) };
}
const step = (w: World, who: Who, action: Action, after = 7 * 60000): World => { const clock = w.clock + after; const { entry, state } = add(w, w.keys, who, action, clock); return { ...w, clock, state, entries: [...w.entries, entry] }; };

function begin(): World {
  const keys = Object.fromEntries(Object.keys(PEOPLE).map((k) => [k, newKeys()])) as World["keys"];
  const invites = [newKeys(), newKeys(), newKeys()];
  const clock = Date.now();
  const plan: Action = {
    type: "create", title: "New roof for the village school", purpose: "The roof of the primary school leaks over two classrooms. Replace the sheets and the beams before the rains.", place: "Rampur", country: "IN", currency: "INR", reserve: 500000, moneyFrom: "Ward development fund", owner: "Meera",
    approvals: 2, checkers: ["Asha", "Bimal", "Chitra"].map((name, i) => ({ name, invite: invites[i]!.public })), milestones: [{ name: "Materials on site", share: 40 }, { name: "Roof finished", share: 60 }], bidding: { closes: new Date(clock + 24 * HOUR).toISOString() }, nonce: "sandbox",
  };
  const { entry, state } = add(null, keys, "owner", plan, clock);
  let w: World = { keys, entries: [entry], state, clock, bids: {} };
  (["amy", "ben", "cat"] as const).forEach((who, seat) => { w = step(w, who, { type: "join", seat, proof: sign(joinText(w.state.id, seat, keys[who].public), invites[seat]!.secret) }); });
  for (const [who, amount] of [["low", 412000], ["high", 468000]] as const) {
    const b: Sealed = { name: PEOPLE[who], amount, salt: who };
    w = step({ ...w, bids: { ...w.bids, [keys[who].public]: b } }, who, { type: "seal", name: b.name, seal: sealOf(w.state.id, keys[who].public, amount, b.salt) });
  }
  return w;
}
const photo = (name: string) => ({ name, hash: hashText(name) });

/** The next honest move, whoever's turn it is. */
function honest(w: World): { say: string; go: (w: World) => World } | null {
  const s = w.state;
  const closes = Date.parse(s.plan.bidding!.closes);
  if (s.closed) return null;
  if (w.clock < closes) return { say: "Wait until bidding closes", go: (x) => ({ ...x, clock: closes + 60000 }) };
  const shut = s.bids.find((b) => b.amount === undefined);
  if (!s.award && shut) { const b = w.bids[shut.by]!; const who = shut.by === w.keys.low.public ? "low" : "high"; return { say: `${b.name} opens the sealed price`, go: (x) => step(x, who, { type: "reveal", amount: b.amount, salt: b.salt }) }; }
  if (!s.award) return { say: "Meera awards the work to the lowest bid", go: (x) => step(x, "owner", { type: "award", payee: x.keys.low.public, name: PEOPLE.low, amount: 412000, reason: "Lowest of two bids, and they roofed the clinic last year." }) };
  const payee: Who = s.award.payee === w.keys.low.public ? "low" : "high";
  const c = s.claims.find((x) => x.status !== "received" && x.status !== "refused");
  if (c) {
    if (c.status === "waiting") { const who = (["amy", "cat", "ben"] as const).find((k) => !c.checks.some((x) => x.by === w.keys[k].public))!; return { say: `${PEOPLE[who].split(",")[0]} visits the site and approves`, go: (x) => step(x, who, { type: "check", claim: c.seq, ok: true, note: "Went there and counted. It matches the bill.", files: [photo("site visit.jpg")] }, 20 * HOUR) }; }
    if (c.status === "approved") return { say: "Meera pays through the bank and records it", go: (x) => step(x, "owner", { type: "pay", claim: c.seq, reference: `UTR 88120${c.seq}` }, 3 * HOUR) };
    return { say: `${s.award.name} confirms the money arrived`, go: (x) => step(x, payee, { type: "received", claim: c.seq, ok: true, note: "" }, 5 * HOUR) };
  }
  const m = s.plan.milestones.findIndex((_, i) => leftIn(s, i) > 0);
  if (m >= 0) return { say: `${s.award.name} finishes "${s.plan.milestones[m]!.name}" and claims`, go: (x) => step(x, payee, { type: "claim", milestone: m, amount: leftIn(x.state, m), note: "Done as agreed. Bill and photos attached.", files: [photo(`bill ${m + 1}.pdf`), photo(`stage ${m + 1}.jpg`)] }, 90 * HOUR) };
  return { say: "Meera closes the fund", go: (x) => step(x, "owner", { type: "close", summary: "The roof was finished before the rains, and under the amount set aside." }) };
}

type Cheat = { say: string; who: Who; go: (w: World) => World };
const OPEN = "In the open: ";
const NEED = "Play it straight a little further first. There is nothing to cheat with yet.";
const claimIn = (w: World, ...status: string[]) => { const c = w.state.claims.findLast((x) => status.includes(x.status)); if (!c) throw new Error(NEED); return c; };
const CHEATS: Cheat[] = [
  { say: "Give the job to my cousin, who never bid", who: "owner", go: (w) => step(w, "owner", { type: "award", payee: w.keys.cousin.public, name: "Meera's cousin", amount: 490000, reason: "They will do a very good job." }) },
  { say: "Award now, before bidding closes", who: "owner", go: (w) => step(w, "owner", { type: "award", payee: w.keys.high.public, name: PEOPLE.high, amount: 468000, reason: "No need to wait for the others." }) },
  { say: "Lower my sealed bid after seeing the rival's price", who: "high", go: (w) => step(w, "high", { type: "reveal", amount: 411000, salt: "high" }) },
  { say: "Pay the contractor before anyone checks", who: "owner", go: (w) => { const c = claimIn(w, "waiting"); return step(w, "owner", { type: "pay", claim: c.seq, reference: "UTR 000" }); } },
  { say: "Approve the claim myself", who: "owner", go: (w) => { const c = claimIn(w, "waiting"); return step(w, "owner", { type: "check", claim: c.seq, ok: true, note: "Looks fine to me.", files: [] }); } },
  { say: "Pay the same bill twice", who: "owner", go: (w) => { const c = claimIn(w, "paid", "received"); return step(w, "owner", { type: "pay", claim: c.seq, reference: "UTR 001" }); } },
  { say: "Claim more than the stage is worth", who: "low", go: (w) => { if (!w.state.award) throw new Error(NEED); return step(w, "low", { type: "claim", milestone: 0, amount: 300000, note: "Prices went up a lot.", files: [photo("bill.pdf")] }); } },
  { say: "Quietly raise the budget to ₹9 lakh", who: "owner", go: (w) => { const x = step(w, "owner", { type: "amend", reserve: 900000, reason: "Costs are higher than we thought." }); throw new Error(`${OPEN}The change to ₹9,00,000 would be entry ${x.entries.length}, with its reason, and ${x.state.plan.approvals} checkers have to agree before a rupee moves.`); } },
  { say: "Close the fund and keep what is left", who: "owner", go: (w) => { claimIn(w, "waiting", "approved"); return step(w, "owner", { type: "close", summary: "All finished, nothing to see." }); } },
];

export function Lab() {
  const [w, setW] = useState<World | null>(null);
  const [who, setWho] = useState<Who>("owner");
  const [tried, setTried] = useState<{ say: string; why: string; word?: string; note?: boolean } | null>(null);
  const [forged, setForged] = useState(false);
  const shown = useMemo(() => {
    if (!w) return null;
    if (!forged) return { entries: w.entries, check: replay(w.entries) };
    // What an operator with full access to the database could do: open an old row and change a number.
    const entries = structuredClone(w.entries);
    const a = entries[0]!.action;
    if (a.type === "create") a.reserve = 900000;
    return { entries, check: replay(entries) };
  }, [w, forged]);
  if (!w || !shown) return <div className="panel stack"><h2>The scene</h2><p className="measure">Meera runs a ₹5 lakh fund to mend a school roof. Asha, Bimal and Chitra check the work, and two builders have sealed their bids. Play everyone. Move the work forward honestly, and at any point try to steal from it.</p><p className="soft">It all happens inside your browser, with the same rules real funds use. Nothing is sent or saved.</p><p><button className="btn" onClick={() => setW(begin())}>Start</button></p></div>;
  const n = honest(w);
  const cheat = (c: Cheat) => {
    try { const x = c.go(w); setTried({ say: c.say, why: "The rules allowed this, because at this point it is a fair move.", note: true }); setW(x); } catch (e) { const why = says(e); setTried(why.startsWith(OPEN) ? { say: c.say, word: "not quietly.", why: why.slice(OPEN.length) } : { say: c.say, why, note: why === NEED }); }
  };
  return (
    <div className="split">
      <div className="stack-l">
        {tried && <div className={`note ${tried.note ? "quiet panel" : ""}`} role="status"><p className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>{!tried.note && <ShieldCheck className="bad" aria-hidden="true" />}<span><strong>&ldquo;{tried.say}&rdquo;{!tried.note && `: ${tried.word ?? "refused."}`}</strong> {tried.why}</span></p></div>}
        {forged && <div className="note" role="status"><p className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><CircleX className="bad" aria-hidden="true" /><span><strong>Every visitor now sees this warning: entry {shown.check.good + 1} breaks the rules.</strong> {shown.check.error} Someone with full access to the server changed the amount in the first entry from ₹5 lakh to ₹9 lakh. They could not sign it again, because Meera&apos;s key is only on Meera&apos;s device.</span></p><p style={{ marginTop: 10 }}><button className="btn plain" onClick={() => setForged(false)}>Put it back</button></p></div>}
        {!forged && <FundView state={w.state} entries={w.entries} tools={{
          me: w.keys[who].public, now: w.clock, act: async (a) => { const next = step(w, who, a); setW((x) => ({ ...next, bids: x!.bids })); setTried(null); }, upload: async (f) => photo(f.name),
          keep: { get: () => w.bids[w.keys[who].public] ?? null, set: (_, b) => setW((x) => ({ ...x!, bids: { ...x!.bids, [x!.keys[who].public]: b } })) },
        }} />}
      </div>
      <aside className="aside lab-side">
        <div className="panel stack"><h3>Play it straight</h3>{n ? <button className="btn" style={{ width: "100%" }} disabled={forged} onClick={() => { setW(n.go(w)); setTried(null); }}>{n.say}</button> : <p>The roof is up and every rupee is accounted for.</p>}<button className="linkish" onClick={() => { setW(begin()); setTried(null); setForged(false); }}>Start over</button></div>
        <div className="panel stack"><h3>Try to cheat</h3><ul className="stack" style={{ display: "grid", gap: 8 }}>{CHEATS.map((c) => <li key={c.say} style={{ margin: 0 }}><button className="btn plain" style={{ width: "100%", justifyContent: "flex-start", textAlign: "left", fontWeight: 500 }} disabled={forged} onClick={() => cheat(c)}>{c.say}</button></li>)}<li style={{ margin: 0 }}><button className="btn plain" style={{ width: "100%", justifyContent: "flex-start", textAlign: "left", fontWeight: 500 }} disabled={forged} onClick={() => { setForged(true); setTried(null); }}>Break into the server and edit the past</button></li></ul></div>
        <div className="panel"><label className="field"><span>Act as</span><select value={who} onChange={(e) => setWho(e.target.value as Who)}>{Object.entries(PEOPLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><small>The fund on this page then shows that person&apos;s buttons.</small></label></div>
      </aside>
    </div>
  );
}
