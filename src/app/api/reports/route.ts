import { z } from "zod";
import { fail, tooMany, UserError, within } from "@/server/api";
import { addReport, REPORT_KINDS, type ReportKind } from "@/server/civic";
import { record } from "@/server/records";

const schema = z.object({
  record: z.string().max(200).optional(), kind: z.enum(Object.keys(REPORT_KINDS) as [ReportKind, ...ReportKind[]], "Choose what you saw."),
  body: z.string().trim().min(20, "Write at least a sentence about what you saw.").max(4000, "Please keep it under 4,000 characters."),
  place: z.string().trim().max(200).optional(), seen: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export async function POST(req: Request) {
  if (!within(req, "report", 6)) return tooMany();
  if (Number(req.headers.get("content-length") ?? 0) > 17_000_000) return fail(413, "The photos are too large together. Send fewer of them.");
  try {
    const form = await req.formData();
    const text = Object.fromEntries([...form].filter(([, v]) => typeof v === "string" && v !== ""));
    const x = schema.safeParse(text);
    if (!x.success) return fail(400, x.error.issues[0]!.message);
    const photos = form.getAll("photo").filter((p): p is File => p instanceof File);
    if (photos.length > 4) return fail(400, "Send four photos at most.");
    const about = x.data.record ? record(x.data.record) : null;
    if (x.data.record && !about) return fail(404, "There is no record with this id.");
    if (!about && !x.data.place) return fail(400, "Say where this is.");
    return Response.json(await addReport({ ...x.data, country: about?.rec.country, photos: await Promise.all(photos.map(async (p) => new Uint8Array(await p.arrayBuffer()))) }), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof UserError) return fail(e.status, e.message);
    console.error("[report]", e);
    return fail(500, "The report could not be saved. Nothing was sent. Please try again.");
  }
}
