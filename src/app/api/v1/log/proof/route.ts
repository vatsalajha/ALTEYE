import { z } from "zod";
import { endpoint } from "@/server/api";
import { proveEntry } from "@/server/civic";

export const GET = endpoint({ name: "proof", perMinute: 240, schema: z.object({ seq: z.coerce.number().int().min(0) }) }, ({ seq }) => proveEntry(seq));
