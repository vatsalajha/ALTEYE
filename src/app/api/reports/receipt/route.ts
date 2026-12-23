import { z } from "zod";
import { endpoint } from "@/server/api";
import { byReceipt, withdraw } from "@/server/civic";

export const POST = endpoint({ name: "receipt", perMinute: 20, schema: z.object({ code: z.string().trim().min(8).max(40), withdraw: z.boolean().default(false) }) }, async ({ code, withdraw: gone }) => {
  if (gone) await withdraw(code);
  const { id, status, reason, at, kind, hash } = await byReceipt(code);
  return { id, status, reason, at, kind, hash };
});
