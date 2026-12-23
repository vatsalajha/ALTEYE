import type { Metadata } from "next";
import Link from "next/link";
import { ReportForm } from "@/components/ReportForm";
import { Find } from "@/components/Find";
import { REPORT_KINDS } from "@/server/civic";
import type { Params } from "@/server/query";
import { record } from "@/server/records";

export const metadata: Metadata = { title: "Report what you saw" };
export default async function ReportPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const r = typeof p.record === "string" ? record(p.record) : null;
  return (
    <main id="main" className="wrap" style={{ maxWidth: 760 }}><div className="stack-l">
      <div className="stack"><h1>Report what you saw</h1>
        {r ? <p>About <Link href={`/r/${r.rec.id}`}>{r.rec.title}</Link></p> : <><p>If the work has a record here, find it first. Your report will then stand next to the official figures. If it has none, just say where it is.</p><Find /></>}
      </div>
      <ReportForm record={r?.rec.id} title={r?.rec.title} kinds={REPORT_KINDS} />
    </div></main>
  );
}
