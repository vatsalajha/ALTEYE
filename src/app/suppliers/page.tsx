import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter } from "@/components/Firms";
import { count, Money, Pager, plural } from "@/components/parts";
import { readQuery, toSearch, type Params } from "@/server/query";
import { BOOK_IDS, PAGE, suppliers, type FirmSort } from "@/server/records";

export const metadata: Metadata = { title: "Contractors" };
const SORTS: Record<FirmSort, string> = { value: "Highest value", contracts: "Most contracts", offices: "Most offices", overdue: "Most overdue", losing: "Bids often, almost never wins", name: "Name" };

export default async function Suppliers({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const { q, page = 1 } = readQuery(p);
  const country = BOOK_IDS().find((b) => b === p.country) ?? "IN";
  const sort = (typeof p.sort === "string" && p.sort in SORTS ? p.sort : "value") as FirmSort;
  const { n, rows } = suppliers({ q, country, sort, page });
  const losing = sort === "losing";
  const late = !losing && rows.some((r) => r.overdue);
  return (
    <main id="main" className="wrap stack">
      <h1>Contractors</h1>
      <p className="measure soft">Spellings of the same name are counted together. Two different firms can share a name, so check the records before you draw conclusions.</p>
      <ListFilter action="/suppliers" q={q} country={country} sort={sort} sorts={SORTS} hint="Part of a name" />
      {losing && <p className="note measure">These firms entered at least 50 contests and won one in fifty or fewer. Preparing a bid costs money, so ask why a firm keeps doing it. Some do sell to other buyers, or bid to stay registered.</p>}
      <p role="status">{plural(n, "contractor")}</p>
      <div className="scroll"><table>
        <thead><tr><th>Contractor</th>{losing && <><th className="r">Bids</th><th className="r">Won</th></>}<th className="r">Contracts</th><th className="r">Total value</th><th className="r wide-only">Offices</th>{late && <th className="r wide-only">Past finish date</th>}<th className="r wide-only">With a warning sign</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row"><Link href={`/suppliers/${r.id}`} prefetch={false}>{r.name}</Link></th>{losing && <><td className="r">{count(r.bids!)}</td><td className="r">{count(r.wins!)}</td></>}<td className="r">{count(r.contracts)}</td><td className="r"><Money amount={r.total} currency={r.currency} /></td><td className="r wide-only">{count(r.offices)}</td>{late && <td className="r wide-only">{count(r.overdue)}</td>}<td className="r wide-only">{count(r.flagged)}</td></tr>)}</tbody>
      </table></div>
      <Pager page={page} pages={Math.ceil(n / PAGE)} href={(x) => `/suppliers${toSearch({ country, q, sort, page: x })}`} />
    </main>
  );
}
