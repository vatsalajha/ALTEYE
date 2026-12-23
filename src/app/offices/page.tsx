import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter } from "@/components/Firms";
import { count, Money, Pager, plural } from "@/components/parts";
import { readQuery, toSearch, type Params } from "@/server/query";
import { BOOK_IDS, offices, PAGE, type OfficeSort } from "@/server/records";

export const metadata: Metadata = { title: "Offices" };
const SORTS: Record<OfficeSort, string> = { value: "Highest value", records: "Most records", share: "Largest share to one firm", name: "Name" };

export default async function Offices({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const { q, page = 1 } = readQuery(p);
  const country = BOOK_IDS().find((b) => b === p.country) ?? "IN";
  const sort = (typeof p.sort === "string" && p.sort in SORTS ? p.sort : "value") as OfficeSort;
  const { n, rows } = offices({ q, country, sort, page });
  return (
    <main id="main" className="wrap stack">
      <h1>Offices</h1>
      <p className="measure soft">{country === "WB" ? "The World Bank lists contracts by project, so each line here is a project." : "The offices that signed the contracts, and the firm each one has given the most money to."}</p>
      <ListFilter action="/offices" q={q} country={country} sort={sort} sorts={SORTS} hint="A town, district or department" />
      <p role="status">{plural(n, "office")}{sort === "share" && <span className="soft"> with at least 20 contracts</span>}</p>
      <div className="scroll"><table>
        <thead><tr><th>Office</th><th className="r">Records</th><th className="r">Contracts signed</th><th className="wide-only">Largest contractor</th><th className="r wide-only">Its share</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row"><Link href={`/offices/${r.id}`} prefetch={false}>{r.name}</Link>{r.buyer !== r.name && country !== "PH" && country !== "WB" && <span className="small soft" style={{ display: "block", fontWeight: 400 }}>{r.buyer}</span>}</th><td className="r">{count(r.records)}</td><td className="r">{r.total ? <Money amount={r.total} currency={r.currency} /> : "None published"}</td><td className="wide-only">{r.top && r.awards >= 5 ? <Link href={`/suppliers/${r.top}`} prefetch={false}>{r.topname}</Link> : <span className="soft">Too few contracts</span>}</td><td className="r wide-only">{r.top && r.awards >= 5 ? `${Math.round(r.topshare! * 100)}%` : ""}</td></tr>)}</tbody>
      </table></div>
      <Pager page={page} pages={Math.ceil(n / PAGE)} href={(x) => `/offices${toSearch({ country, q, sort, page: x })}`} />
    </main>
  );
}
