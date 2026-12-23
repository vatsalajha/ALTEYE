import { describe, expect, it } from "vitest";
import { canonical, hashText, bytesToHex } from "@/core/canonical";
import { flagsFor } from "@/core/flags";
import { consistencyPath, inclusionPath, leafHash, levels, root, rootFromPath, same, verifyConsistency } from "@/core/merkle";
import { exact, short } from "@/core/money";
import { calmName, nameKey } from "@/core/names";
import { categoryOf, type Rec } from "@/core/record";
import { askFor, letter } from "@/core/rights";
import { newKeys, sign, verify } from "@/core/sign";

describe("canonical text", () => {
  it("does not depend on key order or absent fields", () => {
    expect(canonical({ b: 1, a: [true, null, "é"], c: undefined })).toBe('{"a":[true,null,"é"],"b":1}');
    expect(canonical({ a: [true, null, "é"], b: 1 })).toBe(canonical({ b: 1, a: [true, null, "é"], c: undefined }));
  });
  it("hashes like everyone else's SHA-256", () => expect(hashText("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
});

describe("the log tree", () => {
  const leaves = Array.from({ length: 70 }, (_, i) => leafHash(`entry ${i}`));
  it("matches the RFC 6962 test vectors", () => {
    const d = ["", "00", "10", "2021", "3031", "40414243", "5051525354555657", "606162636465666768696a6b6c6d6e6f"].map((h) => leafHash(String.fromCharCode(...(h.match(/../g) ?? []).map((x) => parseInt(x, 16)))));
    expect(bytesToHex(root([]))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(bytesToHex(root(d.slice(0, 1)))).toBe("6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d");
    expect(bytesToHex(root(d.slice(0, 7)))).toBe("ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c");
    expect(bytesToHex(root(d))).toBe("5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328");
  });
  it("proves every entry of every size, and nothing else", () => {
    for (let n = 1; n <= 70; n++) {
      const t = levels(leaves.slice(0, n));
      const top = t.at(-1)![0]!;
      for (let i = 0; i < n; i++) {
        const p = inclusionPath(i, n, (l, k) => t[l]![k]!);
        expect(same(rootFromPath(leaves[i]!, i, n, p)!, top)).toBe(true);
        const wrong = rootFromPath(leafHash("forged"), i, n, p);
        expect(wrong && same(wrong, top)).toBeFalsy();
      }
    }
  });
  it("proves that every older log is still inside every newer one", () => {
    for (let n = 1; n <= 40; n++) for (let m = 1; m <= n; m++) {
      const [a, b] = [root(leaves.slice(0, m)), root(leaves.slice(0, n))];
      expect(verifyConsistency(m, n, a, b, consistencyPath(m, leaves.slice(0, n)))).toBe(true);
    }
  });
  it("catches a rewritten past", () => {
    const old = root(leaves.slice(0, 13));
    const edited = [...leaves.slice(0, 5), leafHash("changed later"), ...leaves.slice(6, 40)];
    expect(verifyConsistency(13, 40, old, root(edited), consistencyPath(13, edited))).toBe(false);
  });
});

it("signs and checks", () => {
  const k = newKeys();
  const s = sign("hello", k.secret);
  expect(verify("hello", s, k.public)).toBe(true);
  expect(verify("hellO", s, k.public)).toBe(false);
  expect(verify("hello", s, newKeys().public)).toBe(false);
  expect(verify("hello", "zz", "nonsense")).toBe(false);
});

describe("names", () => {
  it("brings spellings of one firm together", () => {
    for (const n of ["M/S. Sunrise Construction Pvt. Ltd.", "SUNRISE CONST", "Sunrise Construction", "M/s Sunrise Construction (Formerly: Old Name)"]) expect(nameKey(n)).toBe("sunrise-construction");
    expect(nameKey("Sunset Construction")).not.toBe(nameKey("Sunrise Construction"));
  });
  it("sets down capitals and keeps initials", () => {
    expect(calmName("QM BUILDERS")).toBe("QM Builders");
    expect(calmName("CONSTRUCTION OF ROAD, BRGY. SAN JOSE, PHASE II")).toBe("Construction of Road, Brgy. San Jose, Phase II");
    expect(calmName("sp singla constructions pvt ltd")).toBe("SP Singla Constructions Pvt Ltd");
    expect(calmName("Already Fine LLC")).toBe("Already Fine LLC");
  });
  it("sorts work by what comes first", () => {
    expect(categoryOf("Repair of court building including drinking water")).toBe("buildings");
    expect(categoryOf("Construction of flood control along the access road")).toBe("flood");
    expect(categoryOf("Concreting of road leading to school")).toBe("roads");
  });
});

it("writes money the way people there say it", () => {
  expect(short(8779900, "INR")).toBe("₹87.8 lakh");
  expect(short(1728973928376, "INR")).toBe("₹1.73 lakh crore");
  expect(short(96500000, "PHP")).toBe("₱96.5 million");
  expect(exact(8779900, "INR")).toBe("₹87,79,900");
  expect(exact(96500000, "PHP")).toBe("₱96,500,000");
});

describe("warning signs", () => {
  const base: Rec = { id: "x/1", source: "x", country: "IN", title: "Road", category: "roads", stage: "awarded", buyer: "PWD", currency: "INR", suppliers: ["A"] };
  const codes = (r: Partial<Rec>, c = {}) => flagsFor({ ...base, ...r }, { asOf: "2025-11-11", ...c }).map((f) => f.code);
  it("stays quiet on an ordinary contract", () => {
    expect(codes({ reserved: 1000000, awarded: 900000, bidders: 3, announced: "2025-01-01", closes: "2025-01-25", bids: [{ name: "A", result: "won" }, { name: "B", result: "outbid" }, { name: "C", result: "disqualified" }] })).toEqual([]);
  });
  it("sees competition that was not there", () => {
    expect(codes({ bidders: 1 })).toEqual(["one-bidder"]);
    expect(codes({ bidders: 3, bids: [{ name: "A", result: "won" }, { name: "B", result: "disqualified" }, { name: "C", result: "disqualified" }] })).toEqual(["rivals-out"]);
  });
  it("compares prices only when they are comparable", () => {
    expect(codes({ reserved: 8779908, awarded: 8779900 })).toEqual(["near-estimate"]);
    expect(codes({ reserved: 1000000, awarded: 1100000 })).toEqual(["above-estimate"]);
    expect(codes({ reserved: 1000000, awarded: 12.5 })).toEqual([]);
    expect(codes({ reserved: 1000, awarded: 9000000 })).toEqual([]);
  });
  it("judges lateness by when the source was read", () => {
    expect(codes({ stage: "underway", due: "2025-01-01", progress: 40 })).toEqual(["overdue"]);
    expect(codes({ stage: "underway", due: "2025-12-01", progress: 40 })).toEqual([]);
    expect(codes({ stage: "finished", due: "2025-01-01", progress: 100 })).toEqual([]);
  });
  it("sees money running ahead of work", () => {
    expect(codes({ stage: "underway", awarded: 100, paid: 90, progress: 30 })).toEqual(["paid-ahead"]);
    expect(codes({ stage: "underway", awarded: 100, paid: 45, progress: 30 })).toEqual([]);
  });
  it("notices rivals who have never won, and only after ten meetings", () => {
    expect(codes({}, { neverBeat: 9 })).toEqual([]);
    expect(codes({}, { neverBeat: 10 })).toEqual(["usual-losers"]);
    expect(codes({}, { neverBeat: 0 })).toEqual([]);
  });
  it("reads the method, the licence and the barred list", () => {
    expect(codes({ method: "Direct Selection" })).toEqual(["no-contest"]);
    expect(codes({ method: "Request for Bids" })).toEqual([]);
    expect(codes({ revoked: ["A"] })).toEqual(["revoked"]);
    expect(codes({}, { barred: "A LTD: Fraud, 2020-01-01 to 2025-01-01" })).toEqual(["barred"]);
  });
  it("follows an MP's work from approval to payment", () => {
    const mp: Partial<Rec> = { source: "in-mplads", reserved: 100000, announced: "2025-06-01" };
    expect(codes({ ...mp, stage: "finished", paid: 100000, awardedOn: "2025-07-01", ended: "2025-09-20" })).toEqual([]);
    expect(codes({ ...mp, stage: "finished", paid: 100000, awardedOn: "2025-07-01", ended: "2025-07-01" })).toEqual(["instant"]);
    expect(codes({ ...mp, stage: "finished", awardedOn: "2025-07-01", ended: "2025-09-20" })).toEqual(["unpaid"]);
    expect(codes({ ...mp, stage: "underway", paid: 130000 })).toEqual(["overpaid"]);
    expect(codes({ ...mp, stage: "awarded", announced: "2023-01-01" })).toEqual(["stalled"]);
    expect(codes({ ...mp, stage: "planned", announced: "2023-01-01" })).toEqual([]);
  });
  it("turns gaps into a letter", () => {
    const r: Rec = { ...base, reserved: 8779908, awarded: 8779900, ref: "2021_X" };
    const q = askFor(r, flagsFor(r, { asOf: "2025-11-11" }));
    const l = letter(r, q, "1 January 2026");
    expect(l).toContain("Right to Information Act, 2005");
    expect(l).toContain("₹87,79,900");
    expect(q.some((x) => x.includes("payment"))).toBe(true);
  });
});
