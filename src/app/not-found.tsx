import Link from "next/link";
import { Find } from "@/components/Find";
export default function NotFound() {
  return <main id="main" className="wrap stack"><h1>There is nothing at this address</h1><p className="measure">The link may be mistyped, or the source may have dropped the record. Search for it, or go to <Link href="/records">all records</Link>.</p><div style={{ maxWidth: 560 }}><Find /></div></main>;
}
