import Link from "next/link";
import type { CountryFacts } from "@/server/records";
import { Chart } from "./Chart";
import { count } from "./parts";

const LIMITS = [50, 100, 150];
/** Philippine budget ceilings, counted in steps of 2.5 million pesos. */
export function Limits({ facts }: { facts: CountryFacts }) {
  const b = facts.limits;
  const at = (x: number) => b.find((v) => v.at === x)?.n ?? 0;
  const even = b.reduce((n, x) => n + x.even, 0);
  const peaks = [47.5, 95, 142.5];
  return (
    <div className="stack">
      <h2>Budgets stop just short of the limit</h2>
      <p className="measure">A Philippine district office can sign off contracts by itself only up to a set price. Depending on the year and the office, that limit was ₱50 million, ₱100 million or ₱150 million. Budgets pile up just under each of the three. {count(at(47.5))} projects were given between ₱47.5 and ₱50 million, and {count(at(50))} got the next ₱2.5 million up. <Link href="/records?country=PH&price=96500000">{count(even)} projects have a budget of exactly ₱96.5 million</Link>.</p>
      <Chart caption="Number of Philippine public works projects by budget ceiling, in steps of 2.5 million pesos, since 2016" unit="Budget ceiling in million pesos" height={280} labelEvery={8}
        bars={b.map((x) => ({ key: String(x.at), label: `₱${x.at}M`, value: x.n, say: `₱${x.at} to ${x.at + 2.5} million: ${count(x.n)} projects`, tone: peaks.includes(x.at) ? "hot" : undefined }))}
        limits={LIMITS.map((l) => ({ after: b.findIndex((x) => x.at === l), label: `₱${l}M limit` }))} direct={peaks.map((p) => b.findIndex((x) => x.at === p))} />
      <div className="two small">
        <p><strong>The ordinary explanation.</strong> The department may keep up to 3.5% of a project for overhead. A project given exactly ₱100 million in the budget is left with ₱96.5 million, the most common budget in this range.</p>
        <p><strong>The question that remains.</strong> Why did so many different roads, walls and buildings need the same round sum? Splitting one job into several to stay under a limit is against the rules.</p>
      </div>
      <p className="small soft">Limits: <a href="https://dpwh.gov.ph/DPWH/sites/default/files/issuances/DO_153_s2022.pdf">Department Order 153 of 2022</a> (₱50 and ₱100 million) and <a href="https://dpwh.gov.ph/DPWH/sites/default/files/issuances/do_250_s2022.pdf">250 of 2022</a> (₱150 million, and the ban on splitting). Overhead: <a href="https://dpwh.gov.ph/DPWH/sites/default/files/issuances/do_007_s2025.pdf">Department Order 7 of 2025</a>.</p>
    </div>
  );
}
