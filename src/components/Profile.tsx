import Link from "next/link";
import { FLAGS, type FlagCode } from "@/core/flags";
import { short } from "@/core/money";
import { Chart } from "./Chart";
import { count, HBars, plural } from "./parts";

export function Years({ years, currency, name }: { years: { year: number; n: number; total: number }[]; currency: string; name: string }) {
  if (years.length < 2) return null;
  const first = years[0]!.year;
  const all = Array.from({ length: years.at(-1)!.year - first + 1 }, (_, i) => years.find((y) => y.year === first + i) ?? { year: first + i, n: 0, total: 0 });
  const top = all.reduce((b, y, i) => (y.total > all[b]!.total ? i : b), 0);
  return (
    <section className="stack"><h2>Value by year</h2>
      <Chart caption={`${name}, contract value by year`} unit="Year" height={190} labelEvery={all.length > 14 ? 2 : 1} bars={all.map((y, i) => ({ key: String(y.year), label: String(y.year), value: y.total ?? 0, tone: i === top ? undefined : "quiet", say: `${y.year}: ${short(y.total ?? 0, currency)}, ${plural(y.n, "record")}` }))} />
    </section>
  );
}
export const FlagBars = ({ flags, href }: { flags: { code: FlagCode; n: number }[]; href: (c: FlagCode) => string }) => flags.length ? <HBars hot rows={[...flags].sort((a, b) => b.n - a.n).map((f) => ({ key: f.code, label: <Link href={href(f.code)} prefetch={false}>{FLAGS[f.code].name}</Link>, value: f.n, show: count(f.n) }))} /> : <p className="soft">None.</p>;
