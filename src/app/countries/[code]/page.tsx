import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Limits } from "@/components/Limits";
import { FlagBars, Years } from "@/components/Profile";
import { count, countryName, inCountry, HBars, Money, plural, RecordList, showDate } from "@/components/parts";
import { FLAG_CODES } from "@/core/flags";
import { CATEGORIES } from "@/core/record";
import { SOURCES } from "@/core/sources";
import { bankFacts, batchOf, countryFacts, search, sheet, type CountryFacts } from "@/server/records";

type Props = { params: Promise<{ code: string }> };
const load = (raw: string) => { const code = raw.toUpperCase(); return { code, own: code === "WB" ? sheet("WB") : countryFacts(code), bank: code === "WB" ? null : bankFacts(code) }; };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code, own, bank } = load((await params).code);
  return { title: own || bank ? (code === "WB" ? "World Bank contracts" : `Public works ${inCountry(code)}`) : "Country not found" };
}

/** One ledger: totals, years, what stands out. A country with its own records and World Bank contracts gets two, never one sum of both. */
function Ledger({ f, code, book, name }: { f: CountryFacts; code: string; book: string; name: string }) {
  const cur = f.records.currency;
  const base = { ...(code === "WB" ? {} : { country: code }), book };
  const link = (more: Record<string, string>) => `/records?${new URLSearchParams({ ...base, ...more })}`;
  const facts: [string, React.ReactNode][] = [["Records", count(f.records.n)], ["Total value", f.records.total ? <Money key="m" amount={f.records.total} currency={cur} /> : null], [book === "WB" ? "Projects" : "Offices", count(f.offices)], ["Contractors", count(f.suppliers)], ["With a warning sign", count(f.records.flagged)]];
  return (
    <>
      <dl className="facts panel">{facts.filter(([, v]) => v !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="big num">{v}</dd></div>)}</dl>
      {f.limits.length > 0 && <Limits facts={f} />}
      <div className="split">
        <div className="stack-l">
          <Years years={f.years.map((y) => ({ ...y, total: y.total ?? 0 }))} currency={cur} name={name} />
          <section className="stack"><h2>Records to look at first</h2><RecordList rows={search({ ...base, flag: "any" }, 10)} /><p><Link href={link({})}>All {plural(f.records.n, "record")}</Link></p></section>
        </div>
        <aside className="aside">
          <div className="panel stack"><h3>What the money is for</h3><HBars rows={f.categories.filter((c) => c.total).map((c) => ({ key: c.category, label: <Link href={link({ category: c.category })} prefetch={false}>{CATEGORIES[c.category]}</Link>, value: c.total!, show: <Money amount={c.total!} currency={cur} /> }))} /></div>
          <div className="panel stack"><h3>Warning signs</h3><FlagBars flags={FLAG_CODES.map((c) => ({ code: c, n: f.flags[c].n })).filter((x) => x.n)} href={(c) => link({ flag: c })} /></div>
          {f.regions.length > 1 && <div className="panel stack"><h3>{code === "WB" ? "Countries" : "Regions"}</h3><HBars rows={f.regions.slice(0, 18).map((r) => ({ key: r.region, label: <Link href={code === "WB" ? `/countries/${r.region.toLowerCase()}` : link({ region: r.region })} prefetch={false}>{code === "WB" ? countryName(r.region) : r.region}</Link>, value: r.total ?? 0, show: <Money amount={r.total ?? 0} currency={cur} /> }))} /></div>}
        </aside>
      </div>
    </>
  );
}

const Notes = ({ book }: { book: string }) => SOURCES.filter((s) => s.book === book && batchOf(s.id)).map((s) => <p key={s.id} className="measure"><strong>{s.name}.</strong> {s.covers} <span className="soft">{s.gaps} Read on {showDate(batchOf(s.id)!.asOf)}.</span></p>);

export default async function Country({ params }: Props) {
  const { code, own, bank } = load((await params).code);
  if (!own && !bank) notFound();
  return (
    <main id="main" className="wrap stack-l">
      <div className="stack"><h1>{code === "WB" ? "World Bank contracts" : `Public works ${inCountry(code)}`}</h1><Notes book={own ? code : "WB"} />{code === "IN" && <p><Link href="/mps">Look up what your MP did with their fund</Link></p>}{code === "PH" && <p><Link href="/map">See the works on a map</Link></p>}</div>
      {own && <Ledger f={own} code={code} book={code} name={countryName(code)} />}
      {bank && own && <section className="stack-l sect"><div className="stack"><h2>World Bank contracts {inCountry(code)}</h2><Notes book="WB" /></div><Ledger f={bank} code={code} book="WB" name={`World Bank contracts ${inCountry(code)}`} /></section>}
      {bank && !own && <Ledger f={bank} code={code} book="WB" name={`World Bank contracts ${inCountry(code)}`} />}
    </main>
  );
}
