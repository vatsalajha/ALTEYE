import { z } from "zod";
import { endpoint, UserError } from "@/server/api";
import { record } from "@/server/records";

export const GET = endpoint({ name: "record", perMinute: 240, cache: 3600, schema: z.object({ id: z.string().max(200) }) }, ({ id }) => {
  const r = record(id);
  if (!r) throw new UserError("There is no record with this id.", 404);
  return { record: r.rec, warningSigns: r.flags, changes: r.changes, proof: { ...r.proof, leaf: r.line } };
});
