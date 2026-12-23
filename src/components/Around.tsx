"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LocateFixed } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { short } from "@/core/money";
import type { Row, Total } from "@/server/records";
import type { View } from "./MapView";

const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), { ssr: false, loading: () => <div className="map" style={{ height: "min(66vh, 620px)" }} /> });
const START = { lat: 12.4, lon: 122.6, zoom: 5.2 };

/** The map, and beside it the works in view that carry the most warning signs. */
export function Around({ from, names }: { from?: { lat: number; lon: number; zoom: number }; names: Record<string, string> }) {
  const [at, setAt] = useState(from ?? START);
  const [flag, setFlag] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [seen, setSeen] = useState<{ rows: Row[]; totals: Total[] } | null>(null);
  const [say, setSay] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const moved = useCallback((v: View) => { clearTimeout(timer.current); timer.current = setTimeout(() => setView(v), 250); }, []);
  const box = view?.box.map((x) => x.toFixed(4)).join(",");
  const query = box && `box=${box}${flag ? `&flag=${flag}` : ""}`;
  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    fetch(`/api/v1/records?${query}`, { signal: stop.signal }).then((r) => (r.ok ? (r.json() as Promise<{ records: Row[]; totals: Total[] }>) : null)).then((d) => d && setSeen({ rows: d.records.slice(0, 12), totals: d.totals })).catch(() => {});
    return () => stop.abort();
  }, [query]);
  function near() {
    if (!navigator.geolocation) return setSay("This browser does not share its position.");
    setSay("Finding you…");
    navigator.geolocation.getCurrentPosition((p) => {
      const [lat, lon] = [p.coords.latitude, p.coords.longitude];
      if (!(lat > 4 && lat < 21.5 && lon > 116 && lon < 127)) return setSay("Only Philippine records carry map points so far, and you seem to be elsewhere.");
      setSay("");
      setAt({ lat, lon, zoom: 14 });
    }, () => setSay("Your position was not shared. You can still move the map by hand."), { timeout: 10000, maximumAge: 600000 });
  }
  const n = seen?.totals.reduce((a, t) => a + t.n, 0) ?? 0;
  return (
    <div className="stack">
      <div className="row">
        <button className="btn" onClick={near}><LocateFixed size={18} aria-hidden="true" />Show works near me</button>
        <label className="row" style={{ gap: 8 }}><span className="label">Show</span><select className="input" style={{ width: "auto" }} value={flag} onChange={(e) => setFlag(e.target.value)}><option value="">All works</option><option value="any">Any warning sign</option>{Object.entries(names).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <span className="small soft" role="status">{say || "The site only sees which part of the map you open. It does not keep it."}</span>
      </div>
      <div className="split">
        <MapView at={at} flag={flag || undefined} height="min(66vh, 620px)" onView={moved} />
        <section className="stack" aria-live="polite">
          <h2 style={{ fontSize: "var(--t-l)" }}>{seen ? `${n.toLocaleString("en-US")} ${n === 1 ? "work" : "works"} in view` : "Works in view"}</h2>
          <ul className="list">{seen?.rows.map((r) => <li className="entry" key={r.id} style={{ paddingBlock: 12 }}><Link href={`/r/${r.id}`} prefetch={false}>{r.title}</Link><p className="small soft">{[r.worth && short(r.worth, r.currency), r.supplierName, r.year].filter(Boolean).join(" · ")}</p>{r.flags.length > 0 && <p className="small bad">{r.flags.map((f) => names[f]).join(", ")}</p>}</li>)}</ul>
          {query && n > 12 && <p><Link href={`/records?${query}`} prefetch={false}>See all of them as a list</Link></p>}
        </section>
      </div>
    </div>
  );
}
