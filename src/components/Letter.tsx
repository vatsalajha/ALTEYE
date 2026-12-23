"use client";

import { Check, Copy, Printer } from "lucide-react";
import { useState } from "react";
import { letter } from "@/core/rights";
import type { Rec } from "@/core/record";

export function Letter({ rec, questions }: { rec: Rec; questions: string[] }) {
  const [on, setOn] = useState(questions.map(() => true));
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const [date] = useState(() => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }));
  const text = edited ?? letter(rec, questions.filter((_, i) => on[i]), date);
  const print = () => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0";
    document.body.append(f);
    const pre = f.contentDocument!.createElement("pre");
    pre.textContent = text;
    pre.style.cssText = "font:12pt/1.5 serif;white-space:pre-wrap;margin:12mm";
    f.contentDocument!.body.append(pre);
    f.contentWindow!.print();
    setTimeout(() => f.remove(), 60000);
  };
  return (
    <div className="stack">
      <fieldset className="stack"><legend className="label" style={{ marginBottom: 8 }}>Ask for</legend>
        {questions.map((q, i) => <label key={q} className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start", marginTop: 8 }}><input type="checkbox" checked={on[i]} style={{ marginTop: 5, accentColor: "var(--board)" }} onChange={() => { setOn(on.map((v, k) => (k === i ? !v : v))); setEdited(null); }} /><span>{q}</span></label>)}
      </fieldset>
      <label className="field"><span>Your letter, ready to edit</span><textarea className="letter" value={text} onChange={(e) => setEdited(e.target.value)} /></label>
      <div className="row">
        <button className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied("yes"), () => setCopied("no"))}>{copied === "yes" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}{copied === "yes" ? "Copied" : "Copy letter"}</button>
        <button className="btn plain" onClick={print}><Printer size={18} aria-hidden="true" />Print</button>
        {edited !== null && <button className="linkish" onClick={() => setEdited(null)}>Start over</button>}
      </div>
      {copied === "no" && <p className="error" role="alert">Your browser blocked copying. Select the text above and copy it by hand.</p>}
      <p className="small soft">The letter stays in your browser. Nothing you type here is sent to us.</p>
    </div>
  );
}
