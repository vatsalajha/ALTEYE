import { z } from "zod";
import { endpoint } from "@/server/api";
import { latestHead, logEntries } from "@/server/civic";

export const GET = endpoint({ name: "log", perMinute: 120, schema: z.object({ before: z.coerce.number().int().min(0).optional(), size: z.coerce.number().int().min(1).max(500).default(50) }) },
  async ({ before, size }) => ({ head: await latestHead(), entries: await logEntries(before, size) }));
