import Link from "next/link";
import { AutoForm } from "./AutoForm";
import { BOOK_IDS } from "@/server/records";
import { countryName } from "./parts";

/** The one-line filter shared by the contractor and office lists. */
export const ListFilter = ({ action, q, country, sort, sorts, hint }: { action: string; q?: string; country: string; sort: string; sorts: Record<string, string>; hint: string }) => (
  <>
    <div className="chips">{BOOK_IDS().map((c) => <Link key={c} className="chip" aria-current={c === country} href={`${action}?country=${c}`}>{countryName(c)}</Link>)}</div>
    <AutoForm action={action} className="two" key={`${q}${country}${sort}`}>
      <input type="hidden" name="country" value={country} />
      <label className="field"><span>Name</span><input type="search" name="q" defaultValue={q} placeholder={hint} /></label>
      <label className="field"><span>Order</span><select name="sort" defaultValue={sort}>{Object.entries(sorts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    </AutoForm>
  </>
);
