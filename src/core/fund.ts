import { canonical, hashText, type Json } from "./canonical.ts";
import { sign, verify } from "./sign.ts";

/**
 * The rules of an open fund: what a smart contract would enforce, written as a plain function.
 * It takes the entries so far and one new entry, and either returns the new state or says why not.
 * The server runs it before accepting an entry. Every visitor's browser runs it again over the whole history,
 * so nobody has to trust the server to have followed the rules.
 */
export type File = { name: string; hash: string };
export type Seat = { name: string; invite: string };
export type Milestone = { name: string; share: number };

export type Action =
  | { type: "create"; title: string; purpose: string; place: string; country: string; currency: string; reserve: number; moneyFrom: string; owner: string; approvals: number; checkers: Seat[]; milestones: Milestone[]; bidding: { closes: string } | null; nonce: string }
  | { type: "join"; seat: number; proof: string }
  | { type: "seal"; name: string; seal: string }
  | { type: "reveal"; amount: number; salt: string }
  | { type: "award"; payee: string; name: string; amount: number; reason: string }
  | { type: "claim"; milestone: number; amount: number; note: string; files: File[] }
  | { type: "check"; claim: number; ok: boolean; note: string; files: File[] }
  | { type: "pay"; claim: number; reference: string }
  | { type: "received"; claim: number; ok: boolean; note: string }
  | { type: "amend"; reserve: number; reason: string }
  | { type: "agree"; amend: number; ok: boolean; note: string }
  | { type: "note"; text: string; files: File[] }
  | { type: "close"; summary: string };

/** What a person signs. `prev` ties it to the exact history they were looking at. */
export type Draft = { fund: string; seq: number; prev: string; by: string; action: Action };
/** `at` is the time the server took it in, and is covered by the entry's hash. */
export type Entry = Draft & { sig: string; at: string };

export const REVEAL_HOURS = 48;
const HOUR = 3600000;

export const draftText = (d: Draft) => `alteye fund entry\n${canonical({ fund: d.fund, seq: d.seq, prev: d.prev, by: d.by, action: d.action } as unknown as Json)}`;
export const signDraft = (d: Draft, secret: string): Draft & { sig: string } => ({ ...d, sig: sign(draftText(d), secret) });
export const entryHash = (e: Entry) => hashText(canonical(e as unknown as Json));
export const fundId = (create: Action, by: string) => hashText(canonical({ action: create, by } as unknown as Json)).slice(0, 12);
/** A sealed bid: the price stays secret, but cannot be changed once this is on record. */
export const sealOf = (fund: string, by: string, amount: number, salt: string) => hashText(canonical({ fund, by, amount, salt }));
export const joinText = (fund: string, seat: number, by: string) => `alteye join\n${fund}\n${seat}\n${by}`;

export type Bid = { by: string; name: string; seal: string; at: string; amount?: number };
export type Claim = { seq: number; milestone: number; amount: number; note: string; files: File[]; at: string; checks: { by: string; name: string; ok: boolean; note: string; files: File[]; at: string }[]; status: "waiting" | "approved" | "refused" | "paid" | "received" | "missing"; paidAt?: string; reference?: string };
export type Amend = { seq: number; reserve: number; from: number; reason: string; at: string; votes: { by: string; ok: boolean }[]; status: "waiting" | "agreed" | "refused" };
export type State = {
  id: string; seq: number; head: string; owner: string; plan: Extract<Action, { type: "create" }>; reserve: number; createdAt: string; lastAt: string;
  seats: (string | null)[]; bids: Bid[]; award: { payee: string; name: string; amount: number; reason: string; at: string; bidders: number; lowest: boolean } | null;
  claims: Claim[]; amends: Amend[]; closed: { summary: string; at: string } | null;
};
export type Role = "owner" | "checker" | "payee" | "bidder" | "visitor";

export class RuleBroken extends Error {}
function must(ok: unknown, say: string): asserts ok { if (!ok) throw new RuleBroken(say); }
const cents = (n: number) => Math.round(n * 100);
const plus = (list: number[]) => list.reduce((a, b) => a + cents(b), 0) / 100;
const isMoney = (n: unknown) => typeof n === "number" && n > 0 && n <= 1e14 && Math.abs(cents(n) - n * 100) < 1e-3;
const text = (s: unknown, max: number, least = 1) => typeof s === "string" && s.trim().length >= least && s.length <= max;
const HEX64 = /^[0-9a-f]{64}$/;
const checkFiles = (files: File[]) => must(Array.isArray(files) && files.length <= 12 && files.every((f) => text(f.name, 200) && HEX64.test(f.hash)), "Each attached file needs a name and a fingerprint, 12 files at most.");

export function roleOf(s: State, key: string): Role {
  if (key === s.owner) return "owner";
  if (s.seats.includes(key)) return "checker";
  if (s.award?.payee === key) return "payee";
  return s.bids.some((b) => b.by === key) ? "bidder" : "visitor";
}
/** The part of a milestone that can still be claimed. */
export const leftIn = (s: State, i: number) => {
  if (!s.award) return 0;
  const last = i === s.plan.milestones.length - 1;
  const cap = (n: number) => Math.floor(cents(s.award!.amount) * s.plan.milestones[n]!.share / 100);
  // Rounding leftovers land in the last milestone, so the parts always add up to the award.
  const whole = last ? cents(s.award.amount) - s.plan.milestones.slice(0, -1).reduce((a, _, n) => a + cap(n), 0) : cap(i);
  return (whole - s.claims.filter((c) => c.milestone === i && c.status !== "refused").reduce((a, c) => a + cents(c.amount), 0)) / 100;
};
export const approved = (s: State) => plus(s.claims.filter((c) => c.status !== "waiting" && c.status !== "refused").map((c) => c.amount));
export const paid = (s: State) => plus(s.claims.filter((c) => c.paidAt).map((c) => c.amount));
export const received = (s: State) => plus(s.claims.filter((c) => c.status === "received").map((c) => c.amount));

export const headOf = (s: State | null) => s?.head ?? "0".repeat(64);

/** Takes one entry. Throws RuleBroken, in words meant for the person who tried. */
export function apply(s: State | null, e: Entry): State {
  must(verify(draftText(e), e.sig, e.by), "The signature does not match. This entry was not written by the key it names.");
  must(e.seq === (s ? s.seq + 1 : 0) && e.prev === headOf(s), "Someone added to this fund while you were working. Look at the new entry, then try again.");
  must(!Number.isNaN(Date.parse(e.at)) && (!s || e.at >= s.lastAt), "The time runs backwards.");
  const a = e.action;
  const next = s ? advance(structuredClone(s), e, a) : begin(e, a);
  next.seq = e.seq;
  next.head = entryHash(e);
  next.lastAt = e.at;
  return next;
}

function begin(e: Entry, a: Action): State {
  must(a.type === "create", "A fund starts with its plan.");
  must(e.fund === fundId(a, e.by), "The fund's name does not match its plan.");
  must(text(a.title, 160, 4) && text(a.purpose, 3000, 10), "Say what the money is for: a title, and a sentence or two.");
  must(text(a.owner, 120, 2) && text(a.moneyFrom, 200, 2), "Name who runs the fund and where the money comes from.");
  must(text(a.place, 160) && /^[A-Z]{2}$/.test(a.country) && /^[A-Z]{3}$/.test(a.currency), "Say where the work is and in which currency.");
  must(isMoney(a.reserve), "Enter the amount set aside.");
  must(a.checkers.length >= 1 && a.checkers.length <= 9 && a.checkers.every((c) => text(c.name, 120, 2) && HEX64.test(c.invite)), "Name between one and nine checkers.");
  must(new Set(a.checkers.map((c) => c.invite)).size === a.checkers.length, "Each checker needs their own invitation.");
  must(Number.isInteger(a.approvals) && a.approvals >= 1 && a.approvals <= a.checkers.length, "The approvals needed cannot be more than the number of checkers.");
  must(a.milestones.length >= 1 && a.milestones.length <= 12 && a.milestones.every((m) => text(m.name, 200, 2) && Number.isInteger(m.share) && m.share > 0), "Each stage of the work needs a name and a share of the money.");
  must(a.milestones.reduce((n, m) => n + m.share, 0) === 100, "The shares must add up to 100%.");
  if (a.bidding) must(Date.parse(a.bidding.closes) - Date.parse(e.at) >= HOUR, "Bidding must stay open for at least an hour.");
  return { id: e.fund, seq: 0, head: "", owner: e.by, plan: a, reserve: a.reserve, createdAt: e.at, lastAt: e.at, seats: a.checkers.map(() => null), bids: [], award: null, claims: [], amends: [], closed: null };
}

function advance(s: State, e: Entry, a: Action): State {
  const role = roleOf(s, e.by);
  const now = Date.parse(e.at);
  must(e.fund === s.id, "This entry belongs to a different fund.");
  must(!s.closed || a.type === "note", "This fund is closed. Only notes can be added.");
  const only = (r: Role, say: string) => must(role === r, say);
  const claim = (seq: number) => { const c = s.claims.find((x) => x.seq === seq); must(c, "There is no such claim."); return c; };
  const closes = s.plan.bidding ? Date.parse(s.plan.bidding.closes) : 0;

  switch (a.type) {
    case "create": throw new RuleBroken("This fund already has its plan. To change the amount, propose a change and give the reason.");
    case "join": {
      const seat = s.plan.checkers[a.seat];
      must(seat, "There is no such checker's seat.");
      must(!s.seats[a.seat], `${seat.name} has already joined. An invitation works once.`);
      must(role === "visitor", role === "owner" ? "The person who runs the fund cannot also check it." : "You already have a part in this fund, so you cannot check it as well.");
      must(verify(joinText(s.id, a.seat, e.by), a.proof, seat.invite), "This invitation is not valid for this seat.");
      s.seats[a.seat] = e.by;
      return s;
    }
    case "seal":
      must(s.plan.bidding, "This fund does not take bids.");
      must(now < closes, "Bidding has closed.");
      must(role === "visitor", role === "bidder" ? "You have already bid. A sealed bid cannot be swapped for another." : "People who run or check the fund cannot bid in it.");
      must(text(a.name, 120, 2) && HEX64.test(a.seal), "A bid needs your name and a sealed price.");
      s.bids.push({ by: e.by, name: a.name, seal: a.seal, at: e.at });
      return s;
    case "reveal": {
      const b = s.bids.find((x) => x.by === e.by);
      must(b, "Only someone who bid can open a bid.");
      must(now >= closes, "Prices stay sealed until bidding closes.");
      must(b.amount === undefined, "Your price is already open.");
      must(!s.award, "The work has been awarded.");
      must(now < closes + REVEAL_HOURS * HOUR, `Prices had to be opened within ${REVEAL_HOURS} hours of closing.`);
      must(isMoney(a.amount) && sealOf(s.id, e.by, a.amount, a.salt) === b.seal, "This is not the price you sealed.");
      b.amount = a.amount;
      return s;
    }
    case "award": {
      only("owner", "Only the person who runs the fund can award the work.");
      must(!s.award, "The work is already awarded. An award cannot be moved to someone else.");
      must(s.seats.filter(Boolean).length >= s.plan.approvals, "Not enough checkers have joined yet. Nothing can be awarded without them.");
      must(isMoney(a.amount) && a.amount <= s.reserve, "This is more than the fund has set aside.");
      must(text(a.name, 120, 2) && HEX64.test(a.payee) && text(a.reason, 2000, 10), "Name who gets the work, and give the reason in a sentence.");
      must(a.payee !== s.owner && !s.seats.includes(a.payee), "The work cannot go to someone who runs or checks the fund.");
      let lowest = true;
      if (s.plan.bidding) {
        must(now >= closes, "Bidding is still open. Wait until it closes.");
        must(s.bids.every((b) => b.amount !== undefined) || now >= closes + REVEAL_HOURS * HOUR, `Bidders have ${REVEAL_HOURS} hours after closing to open their prices. Some have not done so yet.`);
        const b = s.bids.find((x) => x.by === a.payee);
        must(b?.amount !== undefined, "The work can only go to someone whose bid is open.");
        must(b.amount === a.amount && b.name === a.name, "The award must be for the exact name and price in the bid.");
        lowest = b.amount <= Math.min(...s.bids.flatMap((x) => (x.amount === undefined ? [] : [x.amount])));
      }
      s.award = { payee: a.payee, name: a.name, amount: a.amount, reason: a.reason, at: e.at, bidders: s.bids.length, lowest };
      return s;
    }
    case "claim":
      only("payee", "Only the person the work was awarded to can ask for payment.");
      must(s.plan.milestones[a.milestone], "There is no such stage.");
      must(isMoney(a.amount) && a.amount <= leftIn(s, a.milestone), "This is more than what is left for this stage.");
      must(text(a.note, 3000, 10), "Say what was done.");
      checkFiles(a.files);
      must(a.files.length > 0, "Attach at least one photo or bill as evidence.");
      s.claims.push({ seq: e.seq, milestone: a.milestone, amount: a.amount, note: a.note, files: a.files, at: e.at, checks: [], status: "waiting" });
      return s;
    case "check": {
      only("checker", "Only the fund's checkers can approve or refuse a claim.");
      const c = claim(a.claim);
      must(c.status === "waiting", "This claim is already decided.");
      must(!c.checks.some((x) => x.by === e.by), "You have already checked this claim.");
      must(text(a.note, 3000, 5), "Say what you checked, or why you refuse.");
      checkFiles(a.files);
      c.checks.push({ by: e.by, name: s.plan.checkers[s.seats.indexOf(e.by)]!.name, ok: a.ok, note: a.note, files: a.files, at: e.at });
      if (c.checks.filter((x) => x.ok).length >= s.plan.approvals) c.status = "approved";
      else if (c.checks.filter((x) => !x.ok).length > s.plan.checkers.length - s.plan.approvals) c.status = "refused";
      return s;
    }
    case "pay": {
      only("owner", "Only the person who runs the fund can record a payment.");
      const c = claim(a.claim);
      must(!c.paidAt, "This claim is already paid. It cannot be paid twice.");
      must(c.status !== "refused", "The checkers refused this claim, so it cannot be paid.");
      must(c.status === "approved", `This claim needs ${s.plan.approvals === 1 ? "a checker's approval" : `${s.plan.approvals} approvals`} before it can be paid.`);
      must(text(a.reference, 200, 2), "Give the bank or transfer reference, so the payment can be traced.");
      must(plus([paid(s), c.amount]) <= s.reserve, "The fund does not have this much left.");
      Object.assign(c, { status: "paid", paidAt: e.at, reference: a.reference });
      return s;
    }
    case "received": {
      only("payee", "Only the person who was paid can say whether the money arrived.");
      const c = claim(a.claim);
      must(c.status === "paid" || (c.status === "missing" && a.ok), "There is no payment waiting for your answer here.");
      must(typeof a.note === "string" && a.note.length <= 2000 && (a.ok || a.note.trim().length >= 5), "Say what is missing.");
      c.status = a.ok ? "received" : "missing";
      return s;
    }
    case "amend":
      only("owner", "Only the person who runs the fund can propose a change.");
      must(!s.amends.some((x) => x.status === "waiting"), "An earlier change is still waiting for the checkers.");
      must(isMoney(a.reserve) && a.reserve !== s.reserve, "Enter the new amount.");
      must(a.reserve >= (s.award?.amount ?? 0), "The fund cannot go below what is already promised.");
      must(text(a.reason, 2000, 10), "Give the reason for the change in a sentence.");
      s.amends.push({ seq: e.seq, reserve: a.reserve, from: s.reserve, reason: a.reason, at: e.at, votes: [], status: "waiting" });
      return s;
    case "agree": {
      only("checker", "Only the fund's checkers can agree to a change.");
      const m = s.amends.find((x) => x.seq === a.amend);
      must(m?.status === "waiting", "This change is already decided.");
      must(!m.votes.some((v) => v.by === e.by), "You have already answered.");
      must(typeof a.note === "string" && a.note.length <= 2000, "The note is too long.");
      m.votes.push({ by: e.by, ok: a.ok });
      if (m.votes.filter((v) => v.ok).length >= s.plan.approvals) {
        // The work may have been awarded, or paid for, since the change was proposed.
        must(m.reserve >= (s.award?.amount ?? 0), "The fund cannot go below what is already promised.");
        m.status = "agreed";
        s.reserve = m.reserve;
      } else if (m.votes.filter((v) => !v.ok).length > s.plan.checkers.length - s.plan.approvals) m.status = "refused";
      return s;
    }
    case "note":
      must(role !== "visitor", "Only people with a part in this fund can add notes. Anyone can send a citizen report instead.");
      must(text(a.text, 3000, 2), "Write something first.");
      checkFiles(a.files);
      return s;
    case "close":
      only("owner", "Only the person who runs the fund can close it.");
      must(!s.claims.some((c) => c.status === "waiting" || c.status === "approved" || c.status === "missing"), "A claim is still open. It has to be checked, paid and settled before the fund can close.");
      must(text(a.summary, 3000, 10), "Say how it ended.");
      s.closed = { summary: a.summary, at: e.at };
      return s;
    default:
      throw new RuleBroken("Unknown kind of entry.");
  }
}

export type Replay = { state: State | null; good: number; error: string | null };
/** Runs a whole history through the rules again. Stops at the first entry that does not hold. */
export function replay(entries: Entry[]): Replay {
  let state: State | null = null;
  for (const [i, e] of entries.entries()) {
    try {
      state = apply(state, e);
    } catch (err) {
      return { state, good: i, error: err instanceof Error ? err.message : "This entry could not be read." };
    }
  }
  return { state, good: entries.length, error: null };
}

/** Things the rules allow but the public should notice. */
export function questions(s: State, now: number): string[] {
  const out: string[] = [];
  const DAY = 24 * HOUR;
  if (s.award && s.plan.bidding && s.award.bidders === 1) out.push("Only one bid came in.");
  if (s.award && !s.award.lowest) out.push("The work did not go to the lowest bid. The reason given is on the award.");
  if (s.award && !s.plan.bidding) out.push("The work was given out without bidding.");
  for (const c of s.claims) {
    const name = s.plan.milestones[c.milestone]!.name;
    if (c.status === "missing") out.push(`${s.award!.name} says the payment for "${name}" never arrived.`);
    if (c.status === "paid" && now - Date.parse(c.paidAt!) > 7 * DAY) out.push(`The payment for "${name}" has not been confirmed as received.`);
    if (c.status === "approved" && now - Date.parse(c.checks.at(-1)!.at) > 14 * DAY) out.push(`"${name}" was approved over two weeks ago and is still unpaid.`);
    if (c.status === "waiting" && now - Date.parse(c.at) > 14 * DAY) out.push(`The claim for "${name}" has waited over two weeks for a check.`);
  }
  const up = s.amends.filter((m) => m.status === "agreed");
  if (up.length) out.push(`The amount set aside changed ${up.length === 1 ? "once" : `${up.length} times`} after the fund began.`);
  return out;
}
