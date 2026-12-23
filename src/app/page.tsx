import Link from "next/link";
import { Board } from "@/components/Board";
import { Find } from "@/components/Find";
import { Limits } from "@/components/Limits";
import { count, countryName, Money, plural, RecordList, showDate } from "@/components/parts";
import { FLAGS } from "@/core/flags";
import { funds, reports } from "@/server/civic";
import { sourceOf } from "@/core/sources";
import { BANK_COUNTRIES, batches, COUNTRIES, countryFacts, record, search, sheet, suppliers } from "@/server/records";

export const dynamic = "force-dynamic";

const dayNumber = () => Math.floor(Date.now() / 86400000);

export default async function Home() {
  const countries = COUNTRIES().map((code) => ({ code, f: countryFacts(code)! }));
  const ph = countryFacts("PH");
  // A different record every day, taken from those with the most warning signs and a contractor's name.
  const pool = countries.flatMap(({ code }) => search({ country: code, flag: "any", sort: "attention" }, 40)).filter((r) => r.supplierName && r.title.length > 25 && r.title.length < 110);
  const today = pool.length ? record(pool[dayNumber() % pool.length]!.id) : null;
  const look = ["PH", "IN", "WB"].flatMap((book) => search({ book, flag: "any", sort: "attention" }, 80).filter((r, i, l) => r.id !== today?.rec.id && l.findIndex((x) => x.office === r.office) === i).slice(0, 3));
  const [sent, open] = await Promise.all([reports({ limit: 3 }), funds()]);
  const bank = sheet("WB");
  const places = new Set([...COUNTRIES(), ...BANK_COUNTRIES()]).size;
  const all = countries.reduce((n, c) => n + c.f.records.n, bank?.records.n ?? 0);
  const losers = suppliers({ country: "PH", sort: "losing" });
  const readOn = (book: string) => showDate(batches().filter((b) => sourceOf(b.source).book === book).map((b) => b.asOf).sort().at(-1));

  return (
    <main id="main" className="home">
      <section className="hero"><div className="wrap">
        <div className="hero-say">
          <h1>Follow public money from budget to builder</h1>
          <p className="lead">Look up a road, a school or a contractor near you. See what it cost, who was paid, and what the office never explained.</p>
          <Find />
          <p className="small soft">{count(all)} real records from {places} countries. Try <Link href="/records?q=school+building">school building</Link>, <Link href="/records?q=flood+control&country=PH">flood control</Link> or <Link href="/records?q=Majuli">Majuli</Link>. Or look on <Link href="/map">the map</Link>.</p>
        </div>
        {today && <div className="hero-board"><p className="small soft" style={{ marginBottom: 10 }}>Today&apos;s board: {today.flags.length === 1 ? "one warning sign" : `${today.flags.length} warning signs`}, starting with &ldquo;{FLAGS[today.flags[0]!.code].name.toLowerCase()}&rdquo;</p><Board rec={today.rec} row={today.row} link /><div className="posts" aria-hidden="true"><i /><i /></div></div>}
      </div></section>
      <div className="wrap">
        {ph && ph.limits.length > 0 && <section className="sect"><Limits facts={ph} /></section>}
        <section className="sect stack">
          <h2>Where the records come from</h2>
          <div className="scroll"><table>
            <thead><tr><th>Country</th><th className="r">Records</th><th className="r">Total value</th><th className="r">With a warning sign</th><th className="r wide-only">Read from the source</th></tr></thead>
            <tbody>{countries.map(({ code, f }) => <tr key={code}><th scope="row"><Link href={`/countries/${code.toLowerCase()}`}>{countryName(code)}</Link></th><td className="r">{count(f.records.n)}</td><td className="r">{f.records.total ? <Money amount={f.records.total} currency={f.records.currency} /> : "Mixed currencies"}</td><td className="r">{count(f.records.flagged)}</td><td className="r wide-only">{readOn(code)}</td></tr>)}</tbody>
          </table></div>
          {bank && <><h3 style={{ marginTop: "var(--s5)" }}>Paid for by the World Bank</h3>
          <p className="measure">{count(bank.records.n)} contracts worth <Money amount={bank.records.total!} currency="USD" />, from its loans and grants to {bank.regions.length} countries in South and Southeast Asia. <Link href="/countries/wb">See them together</Link></p>
          <ul className="chips">{bank.regions.map((r) => <li key={r.region}><Link className="chip" href={`/countries/${r.region.toLowerCase()}`} prefetch={false}>{countryName(r.region)} <span className="soft num">{count(r.n)}</span></Link></li>)}</ul></>}
        </section>
        <section className="sect split">
          <div className="stack">
            <h2>Where did your MP&apos;s money go?</h2>
            <p className="measure">Every member of India&apos;s parliament can choose local works worth ₹5 crore a year. Look up yours and see each work, the sum approved, and every payment with the name of who got it.</p>
            <form action="/mps" className="find" style={{ maxWidth: 520 }}><input name="q" aria-label="Name of an MP or a constituency" placeholder="Name of your MP or constituency" /><button className="btn">Look up</button></form>
          </div>
          {losers.n > 0 && <div className="stack">
            <h3>Bidders who hardly ever win</h3>
            <p>{losers.rows[0]!.name} entered {count(losers.rows[0]!.bids!)} Philippine contests and won {losers.rows[0]!.wins || "none"}. {count(losers.n - 1)} other firms look much the same.</p>
            <p><Link href="/suppliers?country=PH&sort=losing">See who keeps losing</Link></p>
          </div>}
        </section>
        <section className="sect stack">
          <h2>Worth a closer look</h2>
          <p className="measure soft">These records carry the most warning signs. One is shown per office. Each sign has an ordinary explanation too, and you can read both on the record.</p>
          <RecordList rows={look} />
          <p><Link href="/records?flag=any">All records with a warning sign</Link></p>
        </section>
        <section className="sect split">
          <div className="stack">
            <h2>Run a fund nobody can quietly bend</h2>
            <p className="measure">Published records show what went wrong afterwards. An open fund stops it beforehand. Set aside an amount, take sealed bids, and release money only when independent checkers approve the work. Every step is signed, public and permanent. It needs no coins, no wallet and no blockchain.</p>
            <p className="row"><Link className="btn" href="/funds/try">Try to cheat one</Link><Link href="/funds">{open.length ? `See ${plural(open.length, "open fund")}` : "Start an open fund"}</Link></p>
          </div>
          <div className="stack">
            <h3>Seen it yourself?</h3>
            <p>If the road was never built, say so. No name or account is needed, and photos lose their location before they leave your phone.</p>
            {sent.length > 0 && <p className="soft small">Latest: {sent.map((r) => r.place ?? r.record).filter(Boolean).join("; ")}</p>}
            <p><Link href="/report">Report what you saw</Link></p>
          </div>
        </section>
      </div>
    </main>
  );
}
