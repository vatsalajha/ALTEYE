import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export type Keys = { secret: string; public: string };

export function newKeys(): Keys {
  const secret = ed25519.utils.randomSecretKey();
  return { secret: bytesToHex(secret), public: bytesToHex(ed25519.getPublicKey(secret)) };
}
export const publicOf = (secret: string) => bytesToHex(ed25519.getPublicKey(hexToBytes(secret)));
export const sign = (text: string, secret: string) => bytesToHex(ed25519.sign(utf8ToBytes(text), hexToBytes(secret)));
export function verify(text: string, signature: string, publicKey: string): boolean {
  try {
    return ed25519.verify(hexToBytes(signature), utf8ToBytes(text), hexToBytes(publicKey));
  } catch {
    return false;
  }
}

/** The log's promise at one moment: this many entries, summed up by this root. */
export type Head = { size: number; root: string; time: number };
export type SignedHead = Head & { sig: string; key: string };
export const headText = (h: Head) => `alteye log\nsize ${h.size}\nroot ${h.root}\ntime ${h.time}\n`;
