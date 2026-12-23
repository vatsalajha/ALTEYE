import { z } from "zod";
import { endpoint } from "@/server/api";
import { suggest } from "@/server/records";

export const GET = endpoint({ name: "suggest", perMinute: 240, cache: 3600, schema: z.object({ q: z.string().trim().min(2).max(120) }) }, ({ q }) => suggest(q));
