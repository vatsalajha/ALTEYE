import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlagBars, Years } from "@/components/Profile";
import { count, inCountry, HBars, Money, plural, RecordList } from "@/components/parts";
import { search, supplier } from "@/server/records";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = supplier((await params).id);
  return s ? { title: s.name, description: `${plural(s.contracts, "public contract")} with ${plural(s.offices, "office")}` } : { title: "Contractor not found" };
}
export default async function SupplierPage({ params }: Props) {
  const s = supplier((await params).id);
  if (!s) notFound();
  const facts: [string, React.ReactNode][] = [["Total value", <Money key="m" amount={s.total} currency={s.currency} />], ["Contracts", count(s.contracts)], ["Offices", count(s.offices)], ["Contests entered", s.bids ? <>{count(s.bids)} <small className="small soft" style={{ fontWeight: 400 }}>won {count(s.wins ?? 0)}</small></> : null], ["Shared with other firms", s.joint ? count(s.joint) : null], ["Past the finish date", s.overdue ? count(s.overdue) : null], ["Active", s.first ? (s.first === s.last ? s.first : `${s.first} to ${s.last}`) : null]];
  return (
    <main id="main" className="wrap stack-l">
      <div><p className="crumbs"><Link href={`/suppliers?country=${s.country}`}>Contractors {inCountry(s.country)}</Link></p><h1>{s.name}</h1></div>
      {s.revoked > 0 && <p className="note"><strong>The department marks this firm&apos;s licence as revoked.</strong> It does not say when or why.</p>}
      {s.barred && <p className="note"><strong>The name matches a barred firm.</strong> {s.barred}. Different firms can share a name, so check the address before you rely on this. <a href="https://www.worldbank.org/en/projects-operations/procurement/debarred-firms" rel="noreferrer">See the World Bank&apos;s list</a></p>}
      <dl className="facts panel">{facts.filter(([, v]) => v !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="big num">{v}</dd></div>)}</dl>
      <div className="split">
        <div className="stack-l">
          <Years years={s.years} currency={s.currency} name={s.name} />
          {s.rivals.length > 0 && <section className="stack"><h2>Who it bids against</h2><div className="scroll"><table><thead><tr><th>Other bidder</th><th className="r">Met</th><th className="r">This firm won</th><th className="r">The other won</th></tr></thead><tbody>{s.rivals.map((r) => <tr key={r.id}><th scope="row"><Link href={`/suppliers/${r.id}`} prefetch={false}>{r.name}</Link></th><td className="r">{count(r.met)}</td><td className="r">{count(r.won)}</td><td className="r">{count(r.lost)}</td></tr>)}</tbody></table></div><p className="small soft">When neither won, a third firm did. Firms that meet often and never beat each other are worth asking about.</p></section>}
          <section className="stack"><h2>Records to look at first</h2><RecordList rows={search({ supplier: s.id }, 10)} hideSupplier />{s.contracts > 10 && <p><Link href={`/records?supplier=${s.id}`}>All {count(s.contracts)} records</Link></p>}</section>
        </div>
        <aside className="aside">
          {s.elsewhere.length > 0 && <div className="panel stack"><h3>The same name elsewhere</h3><ul className="stack">{s.elsewhere.map((e) => <li key={e.id}><Link href={`/suppliers/${e.id}`} prefetch={false}>{e.name}</Link><br /><span className="small soft">{plural(e.contracts, "contract")}{e.country === "WB" ? " " : ", "}{inCountry(e.country)}</span></li>)}</ul></div>}
          <div className="panel stack"><h3>Which offices pay it</h3><HBars rows={s.byOffice.map((o) => ({ key: o.id, label: <Link href={`/offices/${o.id}`} prefetch={false}>{o.name}</Link>, value: o.total, show: <Money amount={o.total} currency={s.currency} /> }))} /></div>
          <div className="panel stack"><h3>Warning signs on its contracts</h3><FlagBars flags={s.flags} href={(c) => `/records?supplier=${s.id}&flag=${c}`} /></div>
          {s.partners.length > 0 && <div className="panel stack"><h3>Firms it shares contracts with</h3><HBars rows={s.partners.map((o) => ({ key: o.id, label: <Link href={`/suppliers/${o.id}`} prefetch={false}>{o.name}</Link>, value: o.n, show: plural(o.n, "contract") }))} /></div>}
        </aside>
      </div>
    </main>
  );
}
