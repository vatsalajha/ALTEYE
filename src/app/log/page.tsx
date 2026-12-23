import type { Metadata } from "next";
import Link from "next/link";
import { LogView } from "@/components/LogView";
import { showDate } from "@/components/parts";
import { SOURCES } from "@/core/sources";
import { latestHead, logEntries } from "@/server/civic";
import { anchors } from "@/server/anchors";

export const metadata: Metadata = { title: "Public log", description: "Everything this site has ever recorded, in a list that can only grow." };
export const dynamic = "force-dynamic";
export default async function Log() {
  const [head, first] = await Promise.all([latestHead(), logEntries(undefined, 50)]);
  const marks = anchors();
  return (
    <main id="main" className="wrap split">
      <div className="stack-l"><div className="stack"><h1>Public log</h1><p className="measure">Everything the site takes in is written here, in a list that can only grow. Your browser checks that for itself. It compares the log with the one it saw on your last visit, and asks for proof that nothing older has changed.</p></div>
        <LogView first={first} total={head.size} names={Object.fromEntries(SOURCES.map((s) => [s.id, s.name]))} /></div>
      <aside className="aside">
        <div className="panel stack"><h3>Who watches the watcher?</h3><p>You do, and so does everyone who comes back. A forged log would have to match what each of those browsers already remembers.</p><p>You can also write down the long number above and compare it on another device, or with a friend. Two people who see different numbers for the same size have caught a lie.</p></div>
        <div className="panel stack"><h3>Marked in Bitcoin, at no cost</h3>{marks.length ? <><p>The log&apos;s fingerprint has been stamped through <a href="https://opentimestamps.org" rel="noreferrer">OpenTimestamps</a>, a free service that ties it to the Bitcoin chain.</p><ul className="stack small">{marks.map((m) => <li key={m.size}>{showDate(m.at)}, {m.size} entries: <a href={`/anchors/${m.file}`} download>proof file</a></li>)}</ul></> : <p>Not yet. Whoever runs this site can stamp the log through <a href="https://opentimestamps.org" rel="noreferrer">OpenTimestamps</a>, a free service that ties it to the Bitcoin chain. Nobody has to buy a coin.</p>}</div>
        <p className="small"><Link href="/developers">Check the log with your own code</Link></p>
      </aside>
    </main>
  );
}
