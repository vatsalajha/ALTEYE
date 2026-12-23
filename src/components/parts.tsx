import Link from "next/link";
import { Flag as FlagIcon } from "lucide-react";
import { FLAGS, type FlagCode } from "@/core/flags";
import { exact, short } from "@/core/money";
import { STAGE_NAMES } from "@/core/record";
import type { Row } from "@/server/records";

export const COUNTRY_NAMES: Record<string, string> = { IN: "India", PH: "Philippines", US: "United States", BD: "Bangladesh", NP: "Nepal", PK: "Pakistan", LK: "Sri Lanka", ID: "Indonesia", BT: "Bhutan", MV: "Maldives", AF: "Afghanistan", MM: "Myanmar", KH: "Cambodia", LA: "Laos", VN: "Vietnam", TH: "Thailand", MY: "Malaysia", TL: "Timor-Leste", WB: "World Bank contracts" };
export const countryName = (c: string) => COUNTRY_NAMES[c] ?? c;
export const inCountry = (c: string) => c === "WB" ? "paid by the World Bank" : `in ${["PH", "US", "MV"].includes(c) ? "the " : ""}${countryName(c)}`;
export const recordHref = (id: string) => `/r/${id}`;
export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const showDate = (d: string | null | undefined) => (d ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "Not published");
export const showTime = (d: string | number) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

export const Money = ({ amount, currency }: { amount: number; currency: string }) => <span className="num" title={exact(amount, currency)}>{short(amount, currency)}</span>;
export const Eye = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M2 16C6.5 8.6 11 6 16 6s9.5 2.6 14 10c-4.5 7.4-9 10-14 10S6.5 23.4 2 16Z" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    <circle cx="16" cy="16" r="6" fill="currentColor" /><path d="M13.5 13.3h5M13.5 15.7h5M15 13.3c3.4 0 3.4 3.9 0 3.9h-1l3.4 3" stroke="var(--paper)" strokeWidth="1.3" fill="none" />
  </svg>
);
export const FlagTag = ({ code, note }: { code: FlagCode; note?: string }) => <span className="tag" title={note}><FlagIcon size={13} aria-hidden="true" />{FLAGS[code].name}</span>;

export function RecordItem({ r, hideOffice, hideSupplier }: { r: Row; hideOffice?: boolean; hideSupplier?: boolean }) {
  const meta = [r.book === "WB" && countryName(r.country), !hideOffice && r.officeName, !hideSupplier && r.supplierName, r.year].filter(Boolean).join(" · ");
  return (
    <li className="item">
      <div>
        <h3><Link href={recordHref(r.id)} prefetch={false}>{r.title}</Link></h3>
        <p className="small soft">{meta}</p>
      </div>
      <p className="amount">{r.worth ? <Money amount={r.worth} currency={r.currency} /> : "No price"}<small>{STAGE_NAMES[r.stage]}</small></p>
      {r.flags.length > 0 && <div className="tags">{r.flags.map((f) => <FlagTag key={f} code={f} />)}</div>}
    </li>
  );
}
export const RecordList = ({ rows, ...rest }: { rows: Row[]; hideOffice?: boolean; hideSupplier?: boolean }) => <ul className="list">{rows.map((r) => <RecordItem key={r.id} r={r} {...rest} />)}</ul>;

export function HBars({ rows, hot }: { rows: { key: string; label: React.ReactNode; value: number; show: React.ReactNode }[]; hot?: boolean }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return <ul className="hbars">{rows.map((r) => <li key={r.key}><div className="row"><span>{r.label}</span><span className="num soft">{r.show}</span></div><div className={hot ? "track hot" : "track"} aria-hidden="true"><i style={{ width: `${(r.value / max) * 100}%` }} /></div></li>)}</ul>;
}
export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      {page > 1 ? <Link className="btn plain" href={href(page - 1)} prefetch={false}>Previous</Link> : <span />}
      <span className="small soft">Page {count(page)} of {count(pages)}</span>
      {page < pages ? <Link className="btn plain" href={href(page + 1)} prefetch={false}>Next</Link> : <span />}
    </nav>
  );
}
