import type { Metadata } from "next";
import { Receipt } from "@/components/Receipt";
export const metadata: Metadata = { title: "Check a report" };
export default function Status() {
  return <main id="main" className="wrap" style={{ maxWidth: 620 }}><div className="stack"><h1>Check a report</h1><p>Enter the code you were given when you sent it. You can also take the report back.</p><Receipt /></div></main>;
}
