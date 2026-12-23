import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Flag } from "lucide-react";
import { Board } from "@/components/Board";
import { Letter } from "@/components/Letter";
import { Proof } from "@/components/Proof";
import { ReportEntry } from "@/components/ReportEntry";
import { Spot } from "@/components/Spot";
import { countryName, plural, showDate } from "@/components/parts";
import { canonical } from "@/core/canonical";
import { FLAGS, comparable } from "@/core/flags";
import { exact, short } from "@/core/money";
import { nameKey } from "@/core/names";
import { CATEGORIES, type Rec } from "@/core/record";
import { askFor, RIGHTS, WORLD_BANK } from "@/core/rights";
import { sourceOf } from "@/core/sources";
import { removedFor, reports, snapshotSeq } from "@/server/civic";
import { record } from "@/server/records";

type Props = { params: Promise<{ source: string; id: string }> };
const load = cache(async ({ params }: Props) => {
  const { source, id } = await params;
  let name = id;
  try { name = decodeURIComponent(id); } catch { /* A broken escape cannot match a record, so it ends as "not found". */ }
  return record(`${source}/${name}`);
});
export async function generateMetadata(p: Props): Promise<Metadata> {
  const r = await load(p);
  if (!r) return { title: "Record not found" };
  const money = r.row.worth ? short(r.row.worth, r.rec.currency) : "";
  return { title: r.rec.title.slice(0, 90), description: [money, r.rec.office ?? r.rec.buyer, r.rec.suppliers[0], r.flags.length ? plural(r.flags.length, "warning sign") : ""].filter(Boolean).join(" · ") };
}

const RESULT = { won: "Won the contract", outbid: "Lost", disqualified: "Rejected before prices were compared", unknown: "Result not published" };
const FIELD: Record<string, string> = { awarded: "Contract price", reserved: "Estimate", stage: "Status", progress: "Progress", due: "Finish date", suppliers: "Contractor", title: "Name of work", record: "Whole record" };

function Trail({ rec }: { rec: Rec }) {
  const cur = rec.currency;
  const mp = rec.source === "in-mplads";
  const est = rec.source === "ph-dpwh" ? "budget ceiling" : "estimate";
  const diff = comparable(rec) ? rec.awarded! / rec.reserved! - 1 : null;
  const steps: { name: string; gap?: boolean; say?: React.ReactNode; amount?: number }[] = [
    rec.reserved ? { name: mp && rec.stage === "planned" ? "Asked for" : "Set aside", amount: rec.reserved, say: mp ? `Put forward ${showDate(rec.announced)}${rec.awardedOn ? `, approved ${showDate(rec.awardedOn)}` : ", not approved yet"}` : rec.announced && `Announced ${showDate(rec.announced)}` } : { name: "Set aside", gap: true, say: "The office's estimate is not published." },
    rec.awarded ? { name: "Promised", amount: rec.awarded, say: <>{rec.suppliers.join(", ") || "The contractor is not named."}{diff !== null && Math.abs(diff) >= 0.0005 && `${rec.suppliers.length ? ". " : " "}${(Math.abs(diff) * 100).toFixed(1)}% ${diff > 0 ? "above" : "below"} the ${est}.`}{rec.reserved && diff === null && rec.suppliers.length > 0 && ". This looks like a unit rate or a percentage, so it is not compared with the estimate."}</> }
      : { name: "Promised", gap: true, say: mp ? "The contract with the vendor is not published." : rec.stage === "tender" ? "No winner has been published for this tender." : "The contract price is not published." },
    rec.paid !== undefined ? { name: "Paid", amount: rec.paid, say: <>{rec.awarded ? `${Math.round((rec.paid / rec.awarded) * 100)}% of the price` : rec.reserved ? `${Math.round((rec.paid / rec.reserved) * 100)}% of the approved sum` : ""}{rec.payments && <span className="pays">{rec.payments.slice(0, 40).map((b, i) => <span key={i}><span>{showDate(b.on)}</span><span>{b.to ?? "Vendor not named"}</span><span className="num">{exact(b.amount, cur)}</span></span>)}{rec.payments.length > 40 && <span>and {rec.payments.length - 40} more</span>}</span>}</> } : { name: "Paid", gap: true, say: mp ? "No payment has been published for this work." : "Payments are not published by this source." },
  ];
  return (
    <ol className="trail">
      {steps.map((s) => <li key={s.name} className={s.gap ? "gap" : undefined}><div><h3>{s.name}</h3>{s.say && <p className="soft">{s.say}</p>}</div>{s.amount !== undefined && <p className="figure num">{exact(s.amount, cur)}</p>}</li>)}
      <li className={rec.progress === undefined && !rec.ended ? "gap" : undefined}><div><h3>Built</h3><p className="soft">{rec.progress === undefined ? (rec.ended ? `Marked finished on ${showDate(rec.ended)}, by the office's own report.` : "Progress is not published by this source.") : `${rec.progress}% done, by the office's own report.`}</p>{rec.progress !== undefined && <div className="meter" aria-hidden="true"><i style={{ width: `${rec.progress}%` }} /></div>}</div></li>
    </ol>
  );
}

export default async function RecordPage(p: Props) {
  const r = await load(p);
  if (!r) notFound();
  const { rec, row, flags, proof, changes } = r;
  const src = sourceOf(r.source);
  const rights = RIGHTS[rec.country];
  const [seq, sent, removed] = await Promise.all([snapshotSeq(r.source, proof.batch.root), reports({ record: rec.id }), removedFor(rec.id)]);
  const questions = askFor(rec, flags);
  const facts: [string, React.ReactNode][] = [
    ["Kind of work", CATEGORIES[rec.category]], ["Paid by", rec.buyer], ["Project", r.source === "wb" && <Link href={`/offices/${row.office}`}>{rec.office}</Link>], ["Place", [rec.place, rec.region, countryName(rec.country)].filter(Boolean).join(", ")], ["Budget line", rec.fund], ["How it was bought", rec.method],
    ["Chosen by", rec.chosenBy && (r.person ? <Link href={`/mps/${r.person}`}>{rec.chosenBy}</Link> : rec.chosenBy)], ["Finished", rec.ended && showDate(rec.ended)], ["Reference", rec.ref && <span className="mono">{rec.ref}</span>], ["Bidding", rec.announced && rec.closes && `${showDate(rec.announced)} to ${showDate(rec.closes)}`],
  ];
  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link href={`/countries/${rec.country.toLowerCase()}`}>{countryName(rec.country)}</Link> / <Link href={`/offices/${row.office}`}>{rec.office ?? rec.buyer}</Link></p>
      <Board rec={rec} row={row} />
      <div className="split" style={{ marginTop: "var(--s6)" }}>
        <div className="stack-l">
          <section className="stack">
            <h2>{flags.length ? plural(flags.length, "warning sign") : "No warning signs"}</h2>
            {flags.length ? <div className="signs">{flags.map((f) => <div className="sign" key={f.code}><Flag size={20} aria-hidden="true" /><h3>{FLAGS[f.code].name}</h3><p><strong>{f.note}</strong> {FLAGS[f.code].why}</p><p className="soft">Or it may be ordinary: {FLAGS[f.code].innocent.charAt(0).toLowerCase() + FLAGS[f.code].innocent.slice(1)}</p></div>)}</div>
              : <p className="measure">Nothing in the published figures stands out. That only covers what the office chose to publish, so the gaps below still matter.</p>}
            {rec.awarded && flags.some((f) => f.code === "same-price") && <p><Link href={`/records?country=${rec.country}&office=${row.office}&price=${rec.reserved ?? rec.awarded}`}>See this office&apos;s other contracts at {exact(rec.reserved ?? rec.awarded, rec.currency)}</Link></p>}
          </section>
          <section className="stack"><h2>The money</h2><div className="panel"><Trail rec={rec} /></div></section>
          {rec.bids && <section className="stack"><h2>{plural(rec.bidders ?? rec.bids.length, "bid")}</h2><div className="scroll"><table><thead><tr><th>Firm</th><th>Result</th></tr></thead><tbody>{rec.bids.map((b) => <tr key={b.name}><th scope="row"><Link prefetch={false} href={b.result === "won" ? `/suppliers/${row.book.toLowerCase()}-${nameKey(b.name)}` : `/records?q=${encodeURIComponent(b.name)}`}>{b.name}</Link></th><td className={b.result === "disqualified" ? "bad" : undefined}>{RESULT[b.result]}</td></tr>)}</tbody></table></div><p className="small soft">{rec.bidders !== undefined && rec.bidders < rec.bids.length ? "Some firms bid together, so there are more names than bids. " : ""}The prices of losing bids are not published by this source.</p></section>}
          <section className="stack"><h2>Details</h2>{rec.about && <p className="measure"><span className="soft">Full official wording: </span>{rec.about}</p>}<dl className="facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
          {rec.papers && <section className="stack"><h2>Papers</h2><ul className="chips">{rec.papers.map((x) => <li key={x.name}><a className="chip" href={x.url} rel="noreferrer nofollow">{x.name}</a></li>)}</ul><p className="small soft">Scans on the department&apos;s own server. Some open as a compressed archive.</p></section>}
          <section className="stack" id="reports">
            <h2>What people saw there</h2>
            {sent.map((s) => <ReportEntry key={s.id} r={s} />)}
            {removed.map((s) => <p key={s.id} className="entry soft small">A report from {showDate(s.at)} was taken down. Reason: {s.reason}</p>)}
            {!sent.length && <p>Nobody has reported on this work yet. If you live near it, a photo of what stands there today is worth more than anything on this page.</p>}
            <p><Link className="btn" href={`/report?record=${encodeURIComponent(rec.id)}`}>Report what you saw</Link></p>
          </section>
          <section className="stack" id="ask">
            <h2>Ask the office</h2>
            <p className="measure">{rights ? <>The {rights.law} gives you the right to ask{rights.reply && <>, and the office has {rights.reply} to answer</>}. {rights.how}{rights.apply && <> <a href={rights.apply.url} rel="noreferrer">{rights.apply.name}</a></>}</> : "Ask the office in writing. Many countries give everyone the right to an answer."}</p>
            <div className="panel"><Letter rec={rec} questions={questions} /></div>
          </section>
        </div>
        <aside className="aside">
          {rec.lat !== undefined && rec.lon !== undefined && <div className="panel stack"><h3>Where it is</h3><Spot lat={rec.lat} lon={rec.lon} /><p className="small"><Link href={`/map?lat=${rec.lat}&lon=${rec.lon}`}>Other works around it</Link></p></div>}
          <div className="panel stack"><h3>Can this page be trusted?</h3><p>This is the record as <a href={src.url} rel="noreferrer">{src.publisher}</a> published it, read on {showDate(proof.batch.asOf)}{src.via && ` through ${src.via}`}.</p>{seq !== undefined && <Proof line={r.line} index={proof.index} size={proof.batch.records} path={proof.path} root={proof.batch.root} seq={seq} />}</div>
          <div className="panel stack"><h3>Changes since we first saw it</h3>{changes.length ? <ul className="stack small">{changes.map((c) => <li key={c.at + c.field}><strong>{FIELD[c.field] ?? c.field}</strong>, {showDate(c.at)}<br /><del>{typeof c.was === "string" ? c.was : canonical(c.was)}</del> → {typeof c.now === "string" ? c.now : canonical(c.now)}</li>)}</ul> : <p className="soft">None. When the office edits this record, the old version stays here beside the new one.</p>}</div>
          {rights && <div className="panel stack"><h3>Where to complain</h3><ul className="stack">{[...rights.complain.filter((c) => !c.region || c.region === rec.region), ...(r.source === "wb" ? [WORLD_BANK] : [])].map((c) => <li key={c.name}><a href={c.url} rel="noreferrer">{c.name}</a><br /><span className="small soft">For {c.for}</span></li>)}</ul></div>}
        </aside>
      </div>
    </main>
  );
}
