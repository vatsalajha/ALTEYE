"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { hexToBytes } from "@/core/canonical";
import { verifyConsistency } from "@/core/merkle";
import { headText, verify, type SignedHead } from "@/core/sign";

const KEY = "alteye.head";
export type Watch = { state: "checking" | "first" | "same" | "grown" | "broken" | "offline"; since?: number; from?: number; head?: SignedHead; why?: string };

/** Remembers the log as this browser last saw it, and makes the server prove it has only been added to since. */
export async function watchLog(): Promise<Watch> {
  let seen: SignedHead | null = null;
  try { seen = JSON.parse(localStorage.getItem(KEY) ?? "null") as SignedHead | null; } catch { /* Unreadable or blocked storage counts as a first visit. */ }
  const r = await fetch(`/api/v1/log/growth?from=${seen?.size ?? 1}`);
  if (!r.ok) return { state: "offline" };
  const { head, path } = (await r.json()) as { head: SignedHead; path: string[] | null };
  if (!verify(headText(head), head.sig, head.key)) return { state: "broken", head, why: "The signature on the log does not check out." };
  if (seen) {
    if (seen.key !== head.key) return { state: "broken", head, since: seen.time, why: "The log is signed with a different key than before." };
    if (!path) return { state: "broken", head, since: seen.time, why: `The log had ${seen.size} entries when you last looked. It now has ${head.size}.` };
    if (!verifyConsistency(seen.size, head.size, hexToBytes(seen.root), hexToBytes(head.root), path.map(hexToBytes))) return { state: "broken", head, since: seen.time, why: "Entries you saw before have been changed or removed." };
  }
  try { localStorage.setItem(KEY, JSON.stringify(head)); } catch { /* The check still ran. It just cannot be compared next time. */ }
  return { state: !seen ? "first" : seen.size === head.size ? "same" : "grown", since: seen?.time, from: seen?.size, head };
}
export const watchSays = (w: Watch): string => {
  const since = w.since ? new Date(w.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  switch (w.state) {
    case "checking": return "Checking the public log…";
    case "offline": return "The public log could not be reached.";
    case "first": return `Public log: ${w.head!.size} entries, signature checked. Your browser will notice if any of them change later.`;
    case "same": return `Public log: ${w.head!.size} entries. Nothing has changed since your last visit.`;
    case "grown": return `Public log: ${w.head!.size - w.from!} new since ${since}. Everything you saw before is still there, unchanged.`;
    case "broken": return `Warning: ${w.why}`;
  }
};
export function LogWatch() {
  const [w, setW] = useState<Watch>({ state: "checking" });
  useEffect(() => {
    const t = setTimeout(() => watchLog().then(setW, () => setW({ state: "offline" })), 600);
    return () => clearTimeout(t);
  }, []);
  return <p className={w.state === "broken" ? "bad" : "soft"} role="status"><Link href="/log">{watchSays(w)}</Link></p>;
}
