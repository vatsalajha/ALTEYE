import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlagBars } from "@/components/Profile";
import { count, HBars, Money, plural, RecordList } from "@/components/parts";
import { CATEGORIES } from "@/core/record";
import { person, search } from "@/server/records";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = person((await params).id);
  return p ? { title: `${p.name}, MP funds`, description: `${plural(p.works, "work")} put forward for ${p.place || p.region}` } : { title: "Member not found" };
}
export default async function Member({ params }: Props) {
  const p = person((await params).id);
  if (!p) notFound();
  const sum = (...s: string[]) => p.stages.filter((x) => s.includes(x.stage)).reduce((a, x) => ({ n: a.n + x.n, total: a.total + (x.total ?? 0) }), { n: 0, total: 0 });
  const approved = sum("awarded", "underway", "finished");
  const steps = [
    { name: "Asked for", v: p.approved, say: plural(p.works, "work") }, { name: "Approved by the district", v: approved.total, say: plural(approved.n, "work") },
    { name: "Paid out", v: p.paid, say: `To ${plural(p.vendors, "vendor")}` }, { name: "Marked finished", v: sum("finished").total, say: `${plural(sum("finished").n, "work")}, at the sum approved for them` },
  ];
  return (
    <main id="main" className="wrap stack-l">
      <div><p className="crumbs"><Link href="/mps">India&apos;s MP funds</Link></p><h1>{p.name}</h1><p className="soft">{[p.place !== p.region && p.place, p.region, p.house].filter(Boolean).join(", ")}</p></div>
      <section className="panel stack"><h2>Where the money stands</h2><HBars rows={steps.map((s) => ({ key: s.name, label: <><strong>{s.name}</strong> <span className="soft">{s.say}</span></>, value: s.v, show: <Money amount={s.v} currency="INR" /> }))} /></section>
      <div className="split">
        <section className="stack"><h2>Works to look at first</h2><RecordList rows={search({ person: p.id }, 12)} /><p><Link href={`/records?person=${p.id}`}>All {count(p.works)} works</Link></p></section>
        <aside className="aside">
          {p.vendors > 0 && <div className="panel stack"><h3>Who was paid</h3><HBars rows={p.vendorList.map((v) => ({ key: v.id, label: <Link href={`/suppliers/${v.id}`} prefetch={false}>{v.name}</Link>, value: v.total ?? 0, show: <Money amount={v.total ?? 0} currency="INR" /> }))} /></div>}
          <div className="panel stack"><h3>What it is for</h3><HBars rows={p.categories.filter((c) => c.total).map((c) => ({ key: c.category, label: <Link href={`/records?person=${p.id}&category=${c.category}`} prefetch={false}>{CATEGORIES[c.category]}</Link>, value: c.total, show: <Money amount={c.total} currency="INR" /> }))} /></div>
          <div className="panel stack"><h3>Warning signs</h3><FlagBars flags={p.flags} href={(c) => `/records?person=${p.id}&flag=${c}`} /></div>
        </aside>
      </div>
    </main>
  );
}
