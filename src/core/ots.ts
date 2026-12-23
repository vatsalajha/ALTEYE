/** Just enough of the OpenTimestamps format to save a proof file that the standard `ots` tool can check. */
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const MAGIC = concatBytes(new Uint8Array([0]), utf8ToBytes("OpenTimestamps"), new Uint8Array([0, 0]), utf8ToBytes("Proof"), new Uint8Array([0, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94, 1]));
const SHA256 = new Uint8Array([0x08]);

/** Wraps the calendars' answers for one SHA-256 digest. Each answer is a branch of the proof; all but the last are marked 0xff. */
export function proofFile(digest: Uint8Array, answers: Uint8Array[]): Uint8Array {
  if (digest.length !== 32 || !answers.length) throw new Error("A proof needs a 32-byte digest and at least one answer.");
  return concatBytes(MAGIC, SHA256, digest, ...answers.flatMap((a, i) => (i < answers.length - 1 ? [new Uint8Array([0xff]), a] : [a])));
}
