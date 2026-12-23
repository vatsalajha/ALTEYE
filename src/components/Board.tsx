import Link from "next/link";
import { exact, short } from "@/core/money";
import { STAGE_NAMES, type Rec } from "@/core/record";
import type { Row } from "@/server/records";
import { showDate } from "./parts";

const small = (n: number, c: string) => { const [a, b] = [short(n, c), exact(n, c)]; return a === b ? null : <small className="num">{b}</small>; };

/** The board that should stand at every site. Anything the office has not published says so, in the same place every time. */
export function Board({ rec, row, link }: { rec: Rec; row: Row; link?: boolean }) {
  const Title = link ? "h2" : "h1";
  // An MP's fund publishes the sum approved and each payment, but no contract price.
  const mp = rec.source === "in-mplads";
  const price = (n: number | undefined) => (n ? <>{short(n, rec.currency)}{small(n, rec.currency)}</> : "Not published");
  return (
    <div className="board"><div className="board-in">
      <div className="board-head"><p>Name of work</p><Title style={link ? { fontSize: "1.45rem" } : undefined}>{link ? <Link href={`/r/${rec.id}`}>{rec.title}</Link> : rec.title}</Title></div>
      <dl>
        <div className="wide long"><dt>Office</dt><dd><Link href={`/offices/${row.office}`}>{rec.office ?? rec.buyer}</Link></dd></div>
        <div className="wide long"><dt>{mp ? "Paid to" : "Contractor"}</dt><dd>{rec.suppliers.length ? (row.supplier && !link ? <Link href={`/suppliers/${row.supplier}`}>{rec.suppliers[0]}</Link> : rec.suppliers[0]) : mp ? "Nobody yet" : rec.stage === "tender" || rec.stage === "planned" ? "No award published" : "Not named"}{rec.suppliers.length > 1 && <small>with {rec.suppliers.slice(1).join(", ")}</small>}</dd></div>
        <div className="wide"><dt>{mp ? (rec.stage === "planned" ? "Asked for" : "Sum approved") : rec.source === "ph-dpwh" ? "Budget ceiling" : "Estimated cost"}</dt><dd>{price(rec.reserved)}</dd></div>
        <div className="wide"><dt>{mp ? "Paid so far" : "Contract price"}</dt><dd>{mp && !rec.paid ? "Nothing yet" : price(mp ? rec.paid : rec.awarded)}</dd></div>
        <div><dt>{rec.starts ? "Started" : rec.awardedOn ? (mp ? "Approved on" : "Awarded") : mp ? "Put forward" : "Announced"}</dt><dd>{showDate(rec.starts ?? rec.awardedOn ?? rec.announced)}</dd></div>
        {mp ? <div><dt>Chosen by</dt><dd>{rec.chosenBy ?? "Not named"}</dd></div> : <div><dt>{rec.stage === "tender" ? "Bidding closed" : "Finish by"}</dt><dd>{showDate(rec.stage === "tender" ? rec.closes : rec.due)}</dd></div>}
        <div className="long"><dt>Status</dt><dd>{STAGE_NAMES[rec.stage]}{rec.progress !== undefined && rec.stage === "underway" && <small>{rec.progress}% reported done</small>}</dd></div>
      </dl>
    </div></div>
  );
}
