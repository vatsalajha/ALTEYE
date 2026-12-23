import { batchOf, lines } from "@/server/records";
import { fail, OPEN, tooMany, within } from "@/server/api";

/** The snapshot exactly as it was fingerprinted, one record a line, so anyone can rebuild the root. */
export async function GET(req: Request, { params }: { params: Promise<{ source: string }> }) {
  if (!within(req, "snapshot", 6)) return tooMany();
  const { source } = await params;
  const b = batchOf(source);
  if (!b) return fail(404, "There is no such source.");
  let at = 0;
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      const part = lines(source, at, 2000);
      at += part.length;
      if (part.length) c.enqueue(enc.encode(`${part.join("\n")}\n`));
      if (part.length < 2000) c.close();
    },
  });
  return new Response(body, { headers: { ...OPEN, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Merkle-Root": b.root, "X-Records": String(b.records), "Cache-Control": "public, max-age=3600" } });
}
