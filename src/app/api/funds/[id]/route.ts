import { fail, OPEN, tooMany, within } from "@/server/api";
import { fund, fundEntries } from "@/server/civic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!within(req, "fund-read", 300)) return tooMany();
  const { id } = await params;
  const f = await fund(id);
  if (!f) return fail(404, "There is no such fund.");
  return Response.json({ id: f.id, listed: f.listed, entries: await fundEntries(id) }, { headers: { ...OPEN, "Cache-Control": "no-store" } });
}
