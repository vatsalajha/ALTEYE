import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { AutoForm } from "@/components/AutoForm";
import { count, countryName, Money, Pager, plural, RecordList } from "@/components/parts";
import { FLAGS, FLAG_CODES, type FlagCode } from "@/core/flags";
import { exact } from "@/core/money";
import { CATEGORIES, STAGE_NAMES, STAGES, type Category, type Stage } from "@/core/record";
import { readQuery, toSearch, type Params } from "@/server/query";
import { count as counting, ALL_COUNTRIES, bankFacts, countryFacts, person, office, PAGE, search, supplier, type Query } from "@/server/records";

export const metadata: Metadata = { title: "Records" };
const SORT_NAMES = { attention: "Most warning signs", value: "Highest value", newest: "Newest", oldest: "Oldest", late: "Longest overdue" };

export default async function Records({ searchParams }: { searchParams: Promise<Params> }) {
  const q = readQuery(await searchParams);
  const totals = counting(q);
  const rows = search(q);
  const n = totals.reduce((a, t) => a + t.n, 0);
  const flagged = totals.reduce((a, t) => a + t.flagged, 0);
  const without = (...keys: (keyof Query)[]) => `/records${toSearch(Object.fromEntries(Object.entries(q).filter(([k]) => k !== "page" && !keys.includes(k as keyof Query))))}`;
  const regions = q.country ? (countryFacts(q.country)?.regions ?? []) : [];
  const cur = q.country ? ((countryFacts(q.country) ?? bankFacts(q.country))?.records.currency ?? "USD") : "";
  const money = (v: number) => (cur ? exact(v, cur) : count(v));
  const chips: [string, string][] = [
    q.q && [`“${q.q}”`, without("q")], q.country && [countryName(q.country), without("country", "region")], q.region && [q.region, without("region")], q.category && [CATEGORIES[q.category as Category], without("category")],
    q.stage && [STAGE_NAMES[q.stage as Stage], without("stage")], q.flag && [q.flag === "any" ? "Any warning sign" : FLAGS[q.flag as FlagCode].name, without("flag")], q.office && [office(q.office)?.name ?? "Unknown office", without("office")],
    q.supplier && [supplier(q.supplier)?.name ?? "Unknown contractor", without("supplier")], q.person && [person(q.person)?.name ?? "Unknown member", without("person")], q.book && [q.book === "WB" ? "World Bank contracts" : `${countryName(q.book)}'s own records`, without("book")], q.box && ["Inside a map view", without("box")], q.price && [`Sum of exactly ${money(q.price)}`, without("price")], q.from && [`From ${q.from}`, without("from")], q.to && [`Until ${q.to}`, without("to")],
    q.min && [`At least ${money(q.min)}`, without("min")], q.max && [`At most ${money(q.max)}`, without("max")],
  ].filter((x): x is [string, string] => !!x);

  return (
    <main id="main" className="wrap stack">
      <h1>Records</h1>
      <AutoForm action="/records" className="filters panel" key={JSON.stringify(q)}>
        <div className="two">
          <label className="field" style={{ gridColumn: "1 / -1" }}><span>Search</span><input name="q" type="search" defaultValue={q.q} placeholder="Words in the title, an office, a contractor, a place or a reference" /></label>
          <label className="field"><span>Country</span><select name="country" defaultValue={q.country ?? ""}><option value="">All</option>{ALL_COUNTRIES().map((c) => <option key={c} value={c}>{countryName(c)}</option>)}</select></label>
          <label className="field"><span>Kind of work</span><select name="category" defaultValue={q.category ?? ""}><option value="">All</option>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="field"><span>Warning sign</span><select name="flag" defaultValue={q.flag ?? ""}><option value="">Not filtered</option><option value="any">Any</option>{FLAG_CODES.map((c) => <option key={c} value={c}>{FLAGS[c].name}</option>)}</select></label>
          <label className="field"><span>Order</span><select name="sort" defaultValue={q.sort ?? "attention"}>{Object.entries(SORT_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <details open={!!(q.stage || q.region || q.from || q.to || q.min || q.max)}><summary>More filters</summary>
          <div className="two" style={{ marginTop: 8 }}>
            <label className="field"><span>Status</span><select name="stage" defaultValue={q.stage ?? ""}><option value="">All</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_NAMES[s]}</option>)}</select></label>
            {regions.length > 1 && <label className="field"><span>Region</span><select name="region" defaultValue={q.region ?? ""}><option value="">All</option>{regions.map((r) => r.region).sort().map((r) => <option key={r}>{r}</option>)}</select></label>}
            <label className="field"><span>From year</span><input name="from" inputMode="numeric" defaultValue={q.from} placeholder="2016" /></label>
            <label className="field"><span>Until year</span><input name="to" inputMode="numeric" defaultValue={q.to} placeholder="2025" /></label>
            <label className="field"><span>Value at least{cur && ` (${cur})`}</span><input name="min" inputMode="numeric" defaultValue={q.min} /></label>
            <label className="field"><span>Value at most{cur && ` (${cur})`}</span><input name="max" inputMode="numeric" defaultValue={q.max} /></label>
          </div>
        </details>
        {(["office", "supplier", "price", "person", "book", "box"] as const).map((k) => q[k] && <input key={k} type="hidden" name={k} value={q[k]} />)}
        <div><button className="btn">Search</button></div>
      </AutoForm>
      {chips.length > 0 && <div className="chips" aria-label="Filters in use">{chips.map(([name, href]) => <Link className="chip" key={name} href={href} scroll={false} prefetch={false} aria-label={`Remove filter: ${name}`}>{name}<X size={14} aria-hidden="true" /></Link>)}</div>}
      <div className="row between">
        <p role="status"><strong className="num">{plural(n, "record")}</strong>{totals.filter((t) => t.total).map((t, i, all) => <span key={t.currency}>{i === 0 ? ", worth " : i === all.length - 1 ? " and " : ", "}<Money amount={t.total!} currency={t.currency} /></span>)}{n > 0 && !q.flag && <span className="soft">. {count(flagged)} with a warning sign.</span>}</p>
        {n > 0 && <a href={`/api/v1/records.csv${toSearch(q)}`} download>Download {n > 5000 ? "the first 5,000 " : ""}as CSV</a>}
      </div>
      {n ? <RecordList rows={rows} hideOffice={!!q.office} hideSupplier={!!q.supplier} /> : <div className="panel stack"><h2>Nothing matches</h2><p className="measure">Every word has to appear in the record. Try fewer words, or a town, a road name, or part of a contractor&apos;s name. The site only holds the sources listed under <Link href="/about">About</Link>.</p><p><Link className="btn plain" href="/records">Clear everything</Link></p></div>}
      <Pager page={q.page ?? 1} pages={Math.min(Math.ceil(n / PAGE), 4000)} href={(p) => `/records${toSearch({ ...q, page: p })}`} />
    </main>
  );
}
