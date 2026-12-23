import { fail, tooMany, within } from "@/server/api";
import { isAdmin, readFile } from "@/server/civic";

export async function GET(req: Request, { params }: { params: Promise<{ hash: string }> }) {
  if (!within(req, "file", 300)) return tooMany();
  const { hash } = await params;
  const f = /^[0-9a-f]{64}$/.test(hash) ? await readFile(hash, isAdmin(req)) : null;
  if (!f) return fail(404, "There is no such file.");
  // Sent in by strangers: never run, never guessed at, and a PDF is saved rather than opened on this site.
  return new Response(f.bytes as BodyInit, {
    headers: { "Content-Type": f.type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, max-age=600", "Content-Disposition": f.type === "image/jpeg" ? "inline" : `attachment; filename="${hash.slice(0, 12)}.pdf"` },
  });
}
