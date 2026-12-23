"use client";

import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import { useState } from "react";
import { bytesToHex, hexToBytes } from "@/core/canonical";
import { leafHash, rootFromPath, same } from "@/core/merkle";
import { headText, verify, type SignedHead } from "@/core/sign";

type Step = { say: string; ok: boolean | null };
export type LogProof = { entry: string; path: string[]; head: SignedHead; seq: number };
const STEPS = ["This record, exactly as shown, has a fingerprint", "The fingerprint is part of the snapshot", "The snapshot is in the public log", "The log's signature is valid"];

export const checkLogEntry = (p: LogProof): [boolean, boolean] => {
  const top = rootFromPath(leafHash(p.entry), p.seq, p.head.size, p.path.map(hexToBytes));
  return [!!top && same(top, hexToBytes(p.head.root)), verify(headText(p.head), p.head.sig, p.head.key)];
};
export const Steps = ({ steps }: { steps: Step[] }) => <ol className="checks">{steps.map((s) => <li key={s.say}>{s.ok === null ? <CircleDashed size={20} className="soft" aria-label="Not checked yet" /> : s.ok ? <CircleCheck size={20} className="ok" aria-label="Checked" /> : <CircleX size={20} className="bad" aria-label="Failed" />}<span>{s.say}</span></li>)}</ol>;

/** All four steps run here, in the visitor's browser. The server only hands over the hashes. */
export function Proof({ line, index, size, path, root, seq }: { line: string; index: number; size: number; path: string[]; root: string; seq: number }) {
  const [steps, setSteps] = useState<Step[]>(STEPS.map((say) => ({ say, ok: null })));
  const [state, setState] = useState<"idle" | "busy" | "done" | "offline">("idle");
  const leaf = bytesToHex(leafHash(line));
  const run = async () => {
    setState("busy");
    try {
      const top = rootFromPath(leafHash(line), index, size, path.map(hexToBytes));
      const inSnapshot = !!top && bytesToHex(top) === root;
      const r = await fetch(`/api/v1/log/proof?seq=${seq}`);
      if (!r.ok) throw new Error("offline");
      const p = (await r.json()) as LogProof;
      const [inLog, signed] = checkLogEntry(p);
      const names = (JSON.parse(p.entry) as { body: { root?: string } }).body.root === root;
      setSteps([true, inSnapshot, inLog && names, signed].map((ok, i) => ({ say: STEPS[i]!, ok })));
      setState("done");
    } catch { setState("offline"); }
  };
  const good = steps.every((s) => s.ok);
  return (
    <div className="stack">
      <Steps steps={steps} />
      {state === "done" && <p className={good ? "ok" : "error"} role="status">{good ? "All four checks passed in your browser. If this record is ever edited, the change will show." : "A check failed. This page does not match the public log."}</p>}
      {state === "offline" && <p className="error" role="alert">The log could not be reached. Try again in a moment.</p>}
      <button className="btn plain" disabled={state === "busy"} onClick={run}>{state === "idle" ? "Check it now" : "Check again"}</button>
      <details className="small"><summary>Show the numbers</summary><p className="soft">Fingerprint</p><p className="mono">{leaf}</p><p className="soft">Record {(index + 1).toLocaleString("en-US")} of {size.toLocaleString("en-US")}, snapshot root</p><p className="mono">{root}</p></details>
    </div>
  );
}
