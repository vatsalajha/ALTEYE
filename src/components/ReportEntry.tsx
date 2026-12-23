/* eslint-disable @next/next/no-img-element -- Photos come from our own file route, already small, and must not pass through an optimiser cache after removal. */
import Link from "next/link";
import { REPORT_KINDS, type Report } from "@/server/civic";
import { showDate } from "./parts";

export function ReportEntry({ r, title }: { r: Report; title?: string }) {
  return (
    <article className="entry stack">
      <div><h3>{REPORT_KINDS[r.kind]}</h3><p className="small soft">{[r.seen && `Seen ${showDate(r.seen)}`, r.place, `Sent ${showDate(r.at)}`].filter(Boolean).join(" · ")}</p></div>
      {r.record && title && <p className="small">About <Link href={`/r/${r.record}`}>{title}</Link></p>}
      <p>{r.body}</p>
      {r.files.length > 0 && <div className="photos">{r.files.map((h, i) => <a key={h} href={`/api/files/${h}`}><img src={`/api/files/${h}`} alt={`Photo ${i + 1} sent with this report`} loading="lazy" /></a>)}</div>}
    </article>
  );
}
