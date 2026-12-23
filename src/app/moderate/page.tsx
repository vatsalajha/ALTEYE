import type { Metadata } from "next";
import { Moderate } from "@/components/Moderate";
export const metadata: Metadata = { title: "Moderate", robots: { index: false } };
export default function Page() {
  return <main id="main" className="wrap" style={{ maxWidth: 820 }}><div className="stack"><h1>Moderate</h1><p className="measure">Publish first-hand reports. Refuse those that name private people, show faces, or only repeat rumours. Every decision and its reason goes into the public log.</p><Moderate /></div></main>;
}
