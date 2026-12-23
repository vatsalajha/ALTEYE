import { batches } from "@/server/records";
import { latestHead } from "@/server/civic";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json({ ok: true, records: batches().reduce((n, b) => n + b.records, 0), log: (await latestHead()).size });
  } catch (e) {
    console.error("[health]", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
