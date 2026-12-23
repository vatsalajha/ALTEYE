import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

/** One spelling for one value: keys sorted, no spaces, absent fields left out. The same fact always hashes the same. */
export function canonical(v: Json): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k] as Json)}`).join(",")}}`;
  }
  if (typeof v === "number" && !Number.isFinite(v)) throw new Error("Only finite numbers can be recorded.");
  return JSON.stringify(v);
}

export const hashText = (s: string): string => bytesToHex(sha256(utf8ToBytes(s)));
export { bytesToHex, hexToBytes, sha256, utf8ToBytes };
