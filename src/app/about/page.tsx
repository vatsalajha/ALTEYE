import type { Metadata } from "next";
import Link from "next/link";
import { count, plural, showDate } from "@/components/parts";
import { SOURCES } from "@/core/sources";
import { batchOf } from "@/server/records";

export const metadata: Metadata = { title: "About and sources" };
export default function About() {
  return (
    <main id="main" className="wrap stack-l">
      <div className="stack measure"><h1>About and sources</h1>
        <p>Governments announce how much a road will cost. They seldom make it easy to see who got the money, what was built, or what changed on the way. Alteye puts published records side by side, points at the ones worth asking about, and gives you the means to ask.</p>
        <p>It began as a hackathon project to put public funds on a blockchain. What mattered in that idea was that nobody can quietly change the past, and that money moves only when conditions are met. Both can be done without coins, so this version does.</p></div>
      <section className="stack"><h2>Sources</h2><div className="signs">{SOURCES.map((s) => { const b = batchOf(s.id); return b && <div className="panel stack" key={s.id}><h3><a href={s.url} rel="noreferrer">{s.name}</a></h3><p>{s.covers}</p><p><strong>What is missing:</strong> {s.gaps}</p><p className="small soft">{plural(b.records, "record")}, read on {showDate(b.asOf)}. Published by {s.publisher}{s.via && `, gathered by ${s.via}`}. Licence: {s.licenceUrl ? <a href={s.licenceUrl}>{s.licence}</a> : s.licence}.</p></div>; })}</div><p className="small soft measure">The list of barred firms is the World Bank&apos;s, gathered by <a href="https://www.opensanctions.org/datasets/worldbank_debarred/">OpenSanctions</a> under CC BY-NC 4.0. Map data © OpenStreetMap contributors.</p></section>
      <section className="stack measure"><h2>How the past is kept fixed</h2>
        <p>Every import, report and fund entry is written to a <Link href="/log">public log</Link>. The log can only grow. Each entry&apos;s fingerprint is folded into one number, which the site signs. Changing any old entry would change that number.</p>
        <p>Your browser remembers the number from your last visit and asks for proof that the log has only been added to since. If this site ever rewrote its history, everyone who had visited before would see a warning.</p>
        <p>A blockchain does the same with thousands of strangers&apos; computers and a coin to pay them. Here the watchers are the visitors, and it costs nothing.</p></section>
      <section className="stack measure"><h2>What this site cannot promise</h2>
        <p>It can prove that a record is what the government published on a given day. It cannot prove that what the government published was true.</p>
        <p>An open fund proves who approved what and when. It cannot stop an owner from inviting friends as checkers, so the checkers&apos; names are public from the first day. It records payments but does not move money. The bank does that.</p></section>
      <section className="stack measure"><h2>Privacy</h2><p>No accounts, no advertising, no tracking. Addresses of visitors are used in memory to stop floods of requests and are never written down. Reports carry the hour they were sent, not the minute, and photos are stripped of hidden details twice: on your device, then on the server. Map backgrounds come from <a href="https://openfreemap.org">OpenFreeMap</a>, so that service sees your address when you open a page with a map.</p></section>
      <p className="small soft">{count(SOURCES.reduce((n, s) => n + (batchOf(s.id)?.records ?? 0), 0))} records in total. The code is open source under the MIT licence. Each data source keeps its own licence.</p>
    </main>
  );
}
