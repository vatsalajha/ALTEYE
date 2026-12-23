import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";

/**
 * The tree behind the public log, as specified for web certificates in RFC 6962.
 * One 32-byte root stands for every entry. A short list of hashes proves that an entry is
 * under that root, or that a newer log still contains all of an older one, unchanged.
 */
export type Hash = Uint8Array;

const LEAF = new Uint8Array([0]);
const NODE = new Uint8Array([1]);
export const leafHash = (data: string): Hash => sha256(concatBytes(LEAF, utf8ToBytes(data)));
const join = (l: Hash, r: Hash): Hash => sha256(concatBytes(NODE, l, r));
export const EMPTY: Hash = sha256(new Uint8Array());

/** Every level of the tree, leaves first. A node without a partner moves up as it is. */
export function levels(leaves: Hash[]): Hash[][] {
  const out = [leaves];
  while (out.at(-1)!.length > 1) {
    const below = out.at(-1)!;
    const up: Hash[] = [];
    for (let i = 0; i < below.length; i += 2) up.push(i + 1 < below.length ? join(below[i]!, below[i + 1]!) : below[i]!);
    out.push(up);
  }
  return out;
}
export const root = (leaves: Hash[]): Hash => (leaves.length ? levels(leaves).at(-1)![0]! : EMPTY);

/** The hashes beside the path from an entry to the root. `at(level, index)` reads the stored tree. */
export function inclusionPath(index: number, size: number, at: (level: number, index: number) => Hash): Hash[] {
  const out: Hash[] = [];
  for (let level = 0, i = index, n = size; n > 1; level++, i >>= 1, n = (n + 1) >> 1) if ((i ^ 1) < n) out.push(at(level, i ^ 1));
  return out;
}

export function rootFromPath(leaf: Hash, index: number, size: number, path: Hash[]): Hash | null {
  if (index < 0 || index >= size) return null;
  let h = leaf;
  let k = 0;
  for (let i = index, n = size; n > 1; i >>= 1, n = (n + 1) >> 1) {
    if ((i ^ 1) >= n) continue;
    const beside = path[k++];
    if (!beside) return null;
    h = i & 1 ? join(beside, h) : join(h, beside);
  }
  return k === path.length ? h : null;
}

const split = (n: number) => 2 ** (Math.ceil(Math.log2(n)) - 1);

/** Proof that the first `old` entries of today's log are exactly the log as it was then. */
export function consistencyPath(old: number, leaves: Hash[]): Hash[] {
  const walk = (m: number, d: Hash[], whole: boolean): Hash[] => {
    const n = d.length;
    if (m === n) return whole ? [] : [root(d)];
    const k = split(n);
    return m <= k ? [...walk(m, d.slice(0, k), whole), root(d.slice(k))] : [...walk(m - k, d.slice(k), false), root(d.slice(0, k))];
  };
  return old <= 0 || old >= leaves.length ? [] : walk(old, leaves, true);
}

export function verifyConsistency(old: number, size: number, oldRoot: Hash, newRoot: Hash, path: Hash[]): boolean {
  if (old > size || old < 0) return false;
  if (old === size) return path.length === 0 && same(oldRoot, newRoot);
  if (old === 0) return path.length === 0;
  const p = [...path];
  // When the old log was a complete tree its root is a node of the new one, and the proof leaves it out.
  if (Number.isInteger(Math.log2(old))) p.unshift(oldRoot);
  let fn = old - 1;
  let sn = size - 1;
  while (fn & 1) [fn, sn] = [fn >> 1, sn >> 1];
  const first = p.shift();
  if (!first) return false;
  let fr = first;
  let sr = first;
  for (const c of p) {
    if (sn === 0) return false;
    if (fn & 1 || fn === sn) {
      fr = join(c, fr);
      sr = join(c, sr);
      while (!(fn & 1) && fn !== 0) [fn, sn] = [fn >> 1, sn >> 1];
    } else sr = join(sr, c);
    [fn, sn] = [fn >> 1, sn >> 1];
  }
  return sn === 0 && same(fr, oldRoot) && same(sr, newRoot);
}

export const same = (a: Hash, b: Hash) => a.length === b.length && a.every((x, i) => x === b[i]);
