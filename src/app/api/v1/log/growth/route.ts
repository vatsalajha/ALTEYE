import { z } from "zod";
import { endpoint } from "@/server/api";
import { proveGrowth } from "@/server/civic";

/** Proof that the log a visitor saw earlier is still inside today's, untouched. */
export const GET = endpoint({ name: "growth", perMinute: 240, schema: z.object({ from: z.coerce.number().int().min(1) }) }, ({ from }) => proveGrowth(from));
