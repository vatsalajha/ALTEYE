import { hashText, bytesToHex, sha256 } from "@/core/canonical";
import { verify } from "@/core/sign";
import { fail, tooMany, UserError, within } from "@/server/api";
import { addFundFile } from "@/server/civic";

/** Takes evidence from someone with a part in the fund, who signs for the exact file. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!within(req, "fund-file", 30)) return tooMany();
  if (Number(req.headers.get("content-length") ?? 0) > 4_200_000) return fail(413, "Files can be up to 4 MB each.");
  const { id } = await params;
  const [by, sig] = [req.headers.get("x-key") ?? "", req.headers.get("x-signature") ?? ""];
  try {
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!verify(`alteye file\n${hashText(id)}\n${bytesToHex(sha256(bytes))}`, sig, by)) return fail(403, "The signature on this file does not match.");
    return Response.json(await addFundFile(id, by, bytes));
  } catch (e) {
    if (e instanceof UserError) return fail(e.status, e.message);
    console.error("[fund-file]", e);
    return fail(500, "The file could not be saved.");
  }
}
