import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/AutoForm";
import { count, Money, Pager, plural } from "@/components/parts";
import { readQuery, toSearch, type Params } from "@/server/query";
import { PAGE, people, peopleRegions, type PersonSort } from "@/server/records";

export const metadata: Metadata = { title: "India's MP funds", description: "What each member of parliament put forward for their area, what was approved, and what was paid." };
const SORTS: Record<PersonSort, string> = { approved: "Most money asked for", paid: "Most money paid out", slow: "Smallest share paid out", stalled: "Most works without a finish", name: "Name" };

export default async function Mps({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const { q, region, page = 1 } = readQuery(p);
  const sort = (typeof p.sort === "string" && p.sort in SORTS ? p.sort : "approved") as PersonSort;
  const { n, rows } = people({ q, region, sort, page });
  return (
    <main id="main" className="wrap stack">
      <h1>India&apos;s MP funds</h1>
      <p className="measure">Each member of parliament can put forward works worth ₹5 crore a year for their area. The district authority approves them, hires the builder and pays the bills. So a slow fund can be the district&apos;s doing as much as the MP&apos;s.</p>
      <AutoForm action="/mps" className="two" key={`${q}${region}${sort}`}>
        <label className="field"><span>Name or constituency</span><input type="search" name="q" defaultValue={q} placeholder="Your MP, or where you vote" /></label>
        <label className="field"><span>State</span><select name="region" defaultValue={region ?? ""}><option value="">All</option>{peopleRegions().map((r) => <option key={r}>{r}</option>)}</select></label>
        <label className="field"><span>Order</span><select name="sort" defaultValue={sort}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </AutoForm>
      <p role="status">{plural(n, "member")}{sort === "slow" && <span className="soft"> with at least 20 works</span>}</p>
      <div className="scroll"><table>
        <thead><tr><th>Member</th><th className="wide-only">Constituency</th><th className="r">Works</th><th className="r">Asked for</th><th className="r">Paid out</th><th className="r wide-only">Finished</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row"><Link href={`/mps/${r.id}`} prefetch={false}>{r.name}</Link></th><td className="wide-only">{[r.place || r.house, r.region].filter(Boolean).join(", ")}</td><td className="r">{count(r.works)}</td><td className="r"><Money amount={r.approved} currency="INR" /></td><td className="r">{r.paid ? <><Money amount={r.paid} currency="INR" /> <span className="soft">({Math.round((r.paid / (r.approved || 1)) * 100)}%)</span></> : "Nothing yet"}</td><td className="r wide-only">{count(r.finished)}</td></tr>)}</tbody>
      </table></div>
      <Pager page={page} pages={Math.ceil(n / PAGE)} href={(x) => `/mps${toSearch({ q, region, sort, page: x })}`} />
    </main>
  );
}
