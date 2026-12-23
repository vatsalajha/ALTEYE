import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlagBars, Years } from "@/components/Profile";
import { count, countryName, inCountry, HBars, Money, plural, RecordList } from "@/components/parts";
import { exact } from "@/core/money";
import { office, search } from "@/server/records";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = office((await params).id);
  return o ? { title: o.name, description: `${plural(o.records, "record")}, ${plural(o.suppliers, "contractor")}` } : { title: "Office not found" };
}
export default async function OfficePage({ params }: Props) {
  const o = office((await params).id);
  if (!o) notFound();
  const facts: [string, React.ReactNode][] = [["Contracts signed", o.total ? <Money key="m" amount={o.total} currency={o.currency} /> : "None published"], ["Records", count(o.records)], ["Contractors", count(o.suppliers)], ["With a warning sign", count(o.flagged)]];
  return (
    <main id="main" className="wrap stack-l">
      <div><p className="crumbs"><Link href={`/offices?country=${o.country}`}>{o.country === "WB" ? "World Bank projects" : `Offices ${inCountry(o.country)}`}</Link></p><h1>{o.name}</h1>{(o.buyer !== o.name || o.region) && <p className="soft">{[o.buyer !== o.name && o.buyer, o.country === "WB" && o.region ? countryName(o.region) : o.region].filter(Boolean).join(", ")}</p>}</div>
      <dl className="facts panel">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="big num">{v}</dd></div>)}</dl>
      <div className="split">
        <div className="stack-l">
          <Years years={o.years} currency={o.currency} name={o.name} />
          <section className="stack"><h2>Records to look at first</h2><RecordList rows={search({ office: o.id }, 10)} hideOffice />{o.records > 10 && <p><Link href={`/records?office=${o.id}`}>All {count(o.records)} records</Link></p>}</section>
        </div>
        <aside className="aside">
          {o.firms.length > 0 && <div className="panel stack"><h3>Who gets the money</h3><HBars rows={o.firms.map((f) => ({ key: f.id, label: <Link href={`/suppliers/${f.id}`} prefetch={false}>{f.name}</Link>, value: f.total, show: <Money amount={f.total} currency={o.currency} /> }))} />{o.awards < 20 && <p className="small soft">Based on only {plural(o.awards, "contract")}.</p>}</div>}
          {o.prices.length > 0 && <div className="panel stack"><h3>Sums it uses again and again</h3><HBars hot rows={o.prices.map((p) => ({ key: String(p.price), label: <Link className="num" href={`/records?office=${o.id}&price=${p.price}`} prefetch={false}>{exact(p.price, o.currency)}</Link>, value: p.n, show: plural(p.n, "contract") }))} /></div>}
          <div className="panel stack"><h3>Warning signs</h3><FlagBars flags={o.flags} href={(c) => `/records?office=${o.id}&flag=${c}`} /></div>
        </aside>
      </div>
    </main>
  );
}
