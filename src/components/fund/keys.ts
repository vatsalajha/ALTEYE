"use client";
import { useSyncExternalStore } from "react";
import { newKeys, publicOf, type Keys } from "@/core/sign";

/** A person's key lives in their own browser. It is what lets them act in a fund, so it can be saved to a file and brought to another device. */
const NAME = "alteye.key";
const heard = new Set<() => void>();
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { throw new Error("Your browser is blocking storage, so your key would be lost. Allow storage for this site, or leave private browsing."); } for (const f of heard) f(); };
const listen = (f: () => void) => { heard.add(f); addEventListener("storage", f); return () => { heard.delete(f); removeEventListener("storage", f); }; };

let last: { raw: string; keys: Keys } | null = null;
const now = (): Keys | null => { const raw = read(NAME); if (!raw) return null; if (last?.raw !== raw) last = { raw, keys: { secret: raw, public: publicOf(raw) } }; return last.keys; };
export const useKey = () => useSyncExternalStore(listen, now, () => null);
export function ensureKey(): Keys { const had = now(); if (had) return had; const k = newKeys(); write(NAME, k.secret); return k; }
export function bringKey(text: string): void {
  const m = /\b[0-9a-f]{64}\b/.exec(text.toLowerCase());
  if (!m) throw new Error("There is no key in this file.");
  write(NAME, m[0]);
}
export function saveKey(k: Keys): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([`Alteye key\n${k.secret}\n\nKeep this file private. Whoever has it can act as you in your funds.\nIf you lose it, nobody can restore it.\n`], { type: "text/plain" }));
  a.download = "alteye-key.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Things only this browser should know until the time comes: sealed prices and unused invitations. */
export const stash = <T,>(name: string, v: T) => write(`alteye.${name}`, JSON.stringify(v));
export const unstash = <T,>(name: string): T | null => JSON.parse(read(`alteye.${name}`) ?? "null") as T | null;
export const useStash = <T,>(name: string): T | null => { const raw = useSyncExternalStore(listen, () => read(`alteye.${name}`), () => null); return raw ? (JSON.parse(raw) as T) : null; };
