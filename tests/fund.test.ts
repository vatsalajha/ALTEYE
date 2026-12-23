import { beforeEach, describe, expect, it } from "vitest";
import { apply, fundId, headOf, joinText, leftIn, paid, questions, replay, roleOf, sealOf, signDraft, type Action, type Entry, type State } from "@/core/fund";
import { newKeys, sign, type Keys } from "@/core/sign";

const T0 = Date.parse("2026-01-01T09:00:00Z");
const HOUR = 3600000;
const file = { name: "photo.jpg", hash: "a".repeat(64) };
let owner: Keys, amy: Keys, ben: Keys, cat: Keys, x: Keys, y: Keys, invites: Keys[];
let log: Entry[], s: State | null, clock: number;

const act = (who: Keys, action: Action, later = 60000) => {
  clock += later;
  const d = signDraft({ fund: s?.id ?? fundId(action, who.public), seq: s ? s.seq + 1 : 0, prev: headOf(s), by: who.public, action }, who.secret);
  const e: Entry = { ...d, at: new Date(clock).toISOString() };
  s = apply(s, e);
  log.push(e);
  return e.seq;
};
const plan = (over: Partial<Extract<Action, { type: "create" }>> = {}): Action => ({
  type: "create", title: "Village school roof", purpose: "Replace the leaking roof before the rains.", place: "Majuli", country: "IN", currency: "INR", reserve: 500000, moneyFrom: "District fund", owner: "School committee",
  approvals: 2, checkers: ["Amy", "Ben", "Cat"].map((name, i) => ({ name, invite: invites[i]!.public })), milestones: [{ name: "Materials on site", share: 33 }, { name: "Roof finished", share: 67 }],
  bidding: { closes: new Date(T0 + 24 * HOUR).toISOString() }, nonce: "n", ...over,
});
const join = (who: Keys, seat: number, invite = invites[seat]!) => act(who, { type: "join", seat, proof: sign(joinText(s!.id, seat, who.public), invite.secret) });
const seal = (who: Keys, name: string, amount: number) => act(who, { type: "seal", name, seal: sealOf(s!.id, who.public, amount, `${name} salt`) });
const reveal = (who: Keys, name: string, amount: number) => act(who, { type: "reveal", amount, salt: `${name} salt` });
const toAward = () => {
  act(owner, plan()); join(amy, 0); join(ben, 1); join(cat, 2);
  seal(x, "X Roofing", 450000); seal(y, "Y Roofing", 400001);
  clock = T0 + 24 * HOUR;
  reveal(x, "X Roofing", 450000); reveal(y, "Y Roofing", 400001);
};
const award = (amount = 400001) => act(owner, { type: "award", payee: y.public, name: "Y Roofing", amount, reason: "Lowest of two bids." });

beforeEach(() => {
  [owner, amy, ben, cat, x, y] = Array.from({ length: 6 }, newKeys) as [Keys, Keys, Keys, Keys, Keys, Keys];
  invites = [newKeys(), newKeys(), newKeys()];
  log = []; s = null; clock = T0;
});

describe("a fund that goes well", () => {
  it("runs from plan to close, and replays to the same state", () => {
    toAward(); award();
    expect(leftIn(s!, 0) + leftIn(s!, 1)).toBeCloseTo(400001, 2);
    for (const m of [0, 1]) {
      const c = act(y, { type: "claim", milestone: m, amount: leftIn(s!, m), note: "Work done as agreed.", files: [file] });
      act(amy, { type: "check", claim: c, ok: true, note: "Seen on site.", files: [] });
      act(cat, { type: "check", claim: c, ok: true, note: "Bills match.", files: [] });
      act(owner, { type: "pay", claim: c, reference: `UTR ${m}` });
      act(y, { type: "received", claim: c, ok: true, note: "" });
    }
    act(owner, { type: "close", summary: "Roof finished before the rains." });
    expect(paid(s!)).toBe(400001);
    expect(questions(s!, clock)).toEqual([]);
    const again = replay(JSON.parse(JSON.stringify(log)) as Entry[]);
    expect(again.error).toBeNull();
    expect(again.state).toEqual(s);
  });
  it("lets the checkers agree to a change of amount", () => {
    toAward();
    const m = act(owner, { type: "amend", reserve: 600000, reason: "Steel prices went up." });
    act(amy, { type: "agree", amend: m, ok: true, note: "" });
    expect(s!.reserve).toBe(500000);
    act(ben, { type: "agree", amend: m, ok: true, note: "" });
    expect(s!.reserve).toBe(600000);
    expect(questions(s!, clock).join()).toContain("changed once");
  });
});

describe("cheating", () => {
  const no = (f: () => unknown, words: RegExp) => expect(f).toThrow(words);
  it("cannot peek, swap or reopen bids", () => {
    act(owner, plan()); join(amy, 0); join(ben, 1); seal(x, "X Roofing", 450000);
    no(() => reveal(x, "X Roofing", 450000), /sealed until/);
    no(() => seal(x, "X Roofing", 300000), /already bid/);
    no(() => seal(owner, "Me", 1000), /cannot bid/);
    no(() => seal(amy, "Me", 1000), /cannot bid/);
    clock = T0 + 24 * HOUR;
    no(() => seal(y, "Y", 1000), /closed/);
    no(() => reveal(x, "X Roofing", 449999), /not the price/);
  });
  it("cannot award early, to insiders, above the reserve or at another price", () => {
    act(owner, plan()); join(amy, 0);
    no(() => award(), /Not enough checkers/);
    join(ben, 1); seal(y, "Y Roofing", 400001); seal(x, "X Roofing", 900000);
    no(() => award(), /still open/);
    clock = T0 + 24 * HOUR; reveal(y, "Y Roofing", 400001);
    no(() => award(), /hours after closing/);
    reveal(x, "X Roofing", 900000);
    no(() => award(420000), /exact name and price/);
    no(() => act(owner, { type: "award", payee: x.public, name: "X Roofing", amount: 900000, reason: "We like them more." }), /more than the fund/);
    no(() => act(owner, { type: "award", payee: amy.public, name: "Amy", amount: 100, reason: "She is on the panel." }), /cannot go to someone/);
    award();
    no(() => act(owner, { type: "award", payee: x.public, name: "X", amount: 1000, reason: "Changed our minds." }), /already awarded/);
  });
  it("cannot play two parts or reuse an invitation", () => {
    act(owner, plan());
    no(() => join(owner, 0), /cannot also check/);
    join(amy, 0);
    no(() => join(ben, 0), /works once/);
    no(() => join(amy, 1), /already have a part/);
    no(() => join(ben, 1, newKeys()), /not valid/);
    expect(roleOf(s!, amy.public)).toBe("checker");
  });
  it("cannot pay what was not approved, twice, or to excess", () => {
    toAward(); award();
    no(() => act(y, { type: "claim", milestone: 0, amount: 200000, note: "All of it please.", files: [file] }), /more than what is left/);
    no(() => act(y, { type: "claim", milestone: 0, amount: 1000, note: "Trust me on this.", files: [] }), /evidence/);
    no(() => act(x, { type: "claim", milestone: 0, amount: 1000, note: "I would like some.", files: [file] }), /awarded to/);
    const c = act(y, { type: "claim", milestone: 0, amount: 100000, note: "Sheets delivered.", files: [file] });
    no(() => act(owner, { type: "pay", claim: c, reference: "UTR" }), /2 approvals/);
    act(amy, { type: "check", claim: c, ok: true, note: "Seen on site.", files: [] });
    no(() => act(amy, { type: "check", claim: c, ok: true, note: "Seen again.", files: [] }), /already checked/);
    no(() => act(owner, { type: "check", claim: c, ok: true, note: "Fine by me.", files: [] }), /Only the fund's checkers/);
    act(ben, { type: "check", claim: c, ok: true, note: "Counted them.", files: [] });
    act(owner, { type: "pay", claim: c, reference: "UTR 1" });
    no(() => act(owner, { type: "pay", claim: c, reference: "UTR 2" }), /twice/);
    no(() => act(owner, { type: "note", text: "", files: [] }), /Write something/);
  });
  it("shows a payment that never arrived, and keeps the fund open", () => {
    toAward(); award();
    const c = act(y, { type: "claim", milestone: 0, amount: 100000, note: "Sheets delivered.", files: [file] });
    act(amy, { type: "check", claim: c, ok: true, note: "Seen on site.", files: [] });
    act(ben, { type: "check", claim: c, ok: true, note: "Seen on site.", files: [] });
    act(owner, { type: "pay", claim: c, reference: "UTR 1" });
    act(y, { type: "received", claim: c, ok: false, note: "Nothing in the bank." });
    no(() => act(owner, { type: "close", summary: "All done here now." }), /still open/);
    expect(questions(s!, clock).join()).toContain("never arrived");
  });
  it("frees a refused stage for a new claim, and never pays the refused one", () => {
    toAward(); award();
    const c = act(y, { type: "claim", milestone: 0, amount: 100000, note: "Sheets delivered.", files: [file] });
    act(amy, { type: "check", claim: c, ok: false, note: "Nothing there.", files: [] });
    act(ben, { type: "check", claim: c, ok: false, note: "Nothing there.", files: [] });
    no(() => act(owner, { type: "pay", claim: c, reference: "UTR" }), /refused/);
    expect(leftIn(s!, 0)).toBe(132000.33);
  });
  it("cannot rewrite, reorder, forge or drop history", () => {
    toAward(); award();
    const broken = (f: (l: Entry[]) => void) => { const l = JSON.parse(JSON.stringify(log)) as Entry[]; f(l); return replay(l); };
    expect(broken((l) => { (l[0]!.action as { reserve: number }).reserve = 900000; })).toMatchObject({ good: 0 });
    expect(broken((l) => { l[3]!.at = "2026-01-01T09:00:01.000Z"; }).error).not.toBeNull();
    expect(broken((l) => { l.splice(4, 1); })).toMatchObject({ good: 4 });
    expect(broken((l) => { [l[4], l[5]] = [l[5]!, l[4]!]; })).toMatchObject({ good: 4 });
    expect(broken((l) => { l[5]!.by = x.public; }).error).toMatch(/signature/);
  });
});
