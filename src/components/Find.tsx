"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { short } from "@/core/money";

type Hit = { href: string; text: string; side: string };
type Answer = { records: { id: string; title: string; worth: number | null; currency: string }[]; suppliers: { id: string; name: string; contracts: number }[]; offices: { id: string; name: string; records: number }[] };

/** Works as a plain form without scripts. With them, it suggests as you type. */
export function Find({ start = "" }: { start?: string }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(start);
  const [typed, setTyped] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (!typed || q.trim().length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(q.trim())}`, { signal: stop.signal });
        if (!r.ok) return;
        const a = (await r.json()) as Answer;
        setHits([
          ...a.suppliers.map((s) => ({ href: `/suppliers/${s.id}`, text: s.name, side: `Contractor, ${s.contracts} contract${s.contracts === 1 ? "" : "s"}` })),
          ...a.offices.map((o) => ({ href: `/offices/${o.id}`, text: o.name, side: "Office" })),
          ...a.records.map((x) => ({ href: `/r/${x.id}`, text: x.title, side: x.worth ? short(x.worth, x.currency) : "" })),
        ]);
        setAt(-1);
      } catch { /* A slow or dropped suggestion is not worth an error. Pressing Enter still searches. */ }
    }, 160);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q, typed]);
  const open = typed && hits.length > 0 && q.trim().length >= 2;
  const go = (href: string) => { setTyped(false); router.push(href); };
  return (
    <form className="find" action="/records" role="search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setTyped(false); }}>
      <label className="sr" htmlFor={id}>Search works, contractors and offices</label>
      <input id={id} name="q" value={q} autoComplete="off" placeholder="A road, a school, a contractor, a town" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && at >= 0 ? `${id}-${at}` : undefined}
        onChange={(e) => { setQ(e.target.value); setTyped(true); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setTyped(false);
          if (!open) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % hits.length); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((at <= 0 ? hits.length : at) - 1); }
          if (e.key === "Enter" && at >= 0) { e.preventDefault(); go(hits[at]!.href); }
        }} />
      <button className="btn" aria-label="Search"><Search size={20} aria-hidden="true" /></button>
      {open && <ul id={`${id}-list`} role="listbox" aria-label="Suggestions">{hits.map((h, i) => <li key={h.href} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); go(h.href); }}><span>{h.text}</span><span className="small soft">{h.side}</span></li>)}</ul>}
    </form>
  );
}
