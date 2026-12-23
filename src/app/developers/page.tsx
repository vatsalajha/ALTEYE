import type { Metadata } from "next";
import { SOURCES } from "@/core/sources";
import { batchOf } from "@/server/records";

export const metadata: Metadata = { title: "Open data and API" };
const ROUTES = [
  ["/api/v1/records?q=bridge&country=PH&flag=overdue", "Search. Takes the same filters as the records page, 25 a page. Also: region, category, stage, office, supplier, person, from, to, min, max, price, sort, page. book=WB keeps to World Bank contracts, and box=south,west,north,east to a piece of the map."],
  ["/api/v1/records.csv?flag=one-bidder", "The same search as a spreadsheet, up to 5,000 rows."],
  ["/api/v1/record?id=in-assam/2021_WPTBC_23211_1", "One record in full, with its warning signs, past changes and proof."],
  ["/api/v1/map?box=14.5,120.9,14.7,121.1&zoom=13", "Works in a piece of the map, gathered into cells about 60 pixels wide at that zoom."],
  ["/api/v1/log?size=20", "The latest log entries and the signed head."],
  ["/api/v1/log/proof?seq=0", "Proof that an entry is in the log."],
  ["/api/v1/log/growth?from=1", "Proof that an older log is still inside today's."],
] as const;
export default function Developers() {
  return (
    <main id="main" className="wrap stack-l">
      <div className="stack measure"><h1>Open data and API</h1><p>No key, no sign-up. Every answer is JSON unless noted, and any website may read it. Please stay under 120 requests a minute. For everything at once, take a snapshot instead.</p></div>
      <section><h2 className="sr">Addresses</h2><ul className="list">{ROUTES.map(([href, say]) => <li key={href} className="entry"><a className="mono" href={href}>{href}</a><p className="soft">{say}</p></li>)}</ul></section>
      <section className="stack"><h2>Whole snapshots</h2><p className="measure">One record per line, in the exact form that was fingerprinted. Hash each line, build the tree described in <a href="https://www.rfc-editor.org/rfc/rfc6962#section-2.1">RFC 6962</a>, and you should arrive at the root in the public log.</p>
        <ul className="stack">{SOURCES.map((s) => { const b = batchOf(s.id); return b && <li key={s.id}><a href={`/api/v1/snapshots/${s.id}`}>{s.name}</a> <span className="soft">({s.licence})</span><p className="mono soft">{b.root}</p></li>; })}</ul></section>
    </main>
  );
}
