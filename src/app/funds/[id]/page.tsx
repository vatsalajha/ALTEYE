import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveFund } from "@/components/fund/LiveFund";
import { fund, fundEntries } from "@/server/civic";
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await fund((await params).id);
  return { title: f?.title ?? "Fund not found", robots: f?.listed ? undefined : { index: false } };
}
export default async function FundPage({ params }: Props) {
  const { id } = await params;
  const f = await fund(id);
  if (!f) notFound();
  return <main id="main" className="wrap" style={{ maxWidth: 940 }}><p className="crumbs"><Link href="/funds">Open funds</Link></p><LiveFund id={id} first={await fundEntries(id)} listed={f.listed} /></main>;
}
