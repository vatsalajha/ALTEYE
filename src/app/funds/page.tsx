import type { Metadata } from "next";
import Link from "next/link";
import { Money, showDate } from "@/components/parts";
import { paid } from "@/core/fund";
import { funds } from "@/server/civic";

export const metadata: Metadata = { title: "Open funds", description: "Set money aside for a task, and release it only when independent checkers approve the work." };
export const dynamic = "force-dynamic";
export default async function Funds() {
  const list = await funds();
  return (
    <main id="main" className="wrap stack-l">
      <div className="stack"><h1>Open funds</h1><p className="measure">For a council, a school, a charity or a whole ministry. You set money aside for one task, in public. After that the rules decide what can happen, and nobody can skip them, not even you or us.</p>
        <p className="row"><Link className="btn" href="/funds/new">Start an open fund</Link><Link className="btn plain" href="/funds/try">Try to cheat one first</Link></p></div>
      <section className="stack"><h2>How the money moves</h2>
        <ol className="trail panel">{[["Set aside", "The plan names the amount, the stages, and the people who will check. It is signed and cannot be edited."], ["Bid", "Builders seal their prices. Nobody can read them, the owner included, until bidding closes."], ["Award", "The owner picks a bid and gives a public reason. The price must be the one in the bid."], ["Check", "For each stage the builder shows photos and bills. Checkers go and look, then sign or refuse."], ["Pay", "Only an approved claim can be paid, once. The builder confirms that the money arrived, or says that it did not."]].map(([a, b]) => <li key={a}><div><h3>{a}</h3><p>{b}</p></div><span /></li>)}</ol></section>
      <section className="stack"><h2>Running now</h2>
        {list.length ? <ul className="list">{list.map((f) => <li key={f.id} className="item"><div><h3><Link href={`/funds/${f.id}`}>{f.title}</Link></h3><p className="small soft">{f.state.plan.owner}, {f.state.plan.place} · Last entry {showDate(f.updated)}</p></div><p className="amount"><Money amount={f.state.reserve} currency={f.state.plan.currency} /><small>{f.state.closed ? "Closed" : <>{paid(f.state) ? <Money amount={paid(f.state)} currency={f.state.plan.currency} /> : "Nothing"} paid so far</>}</small></p></li>)}</ul>
          : <p className="measure">No open fund is listed yet. A new one starts out unlisted, with an address you can share, and joins this list after a moderator has looked at it.</p>}</section>
      <section className="stack measure"><h2>Why not a blockchain?</h2><p>A smart contract does two useful things. It applies rules nobody can bend, and it keeps a history nobody can rewrite. Here the rules are a small public program that your own browser runs again over every entry, and the history is chained, signed and written to the <Link href="/log">public log</Link>. Nobody has to buy a coin to approve a school roof, and an ordinary bank transfer pays for it.</p></section>
    </main>
  );
}
