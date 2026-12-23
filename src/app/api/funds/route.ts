import { z } from "zod";
import type { Action } from "@/core/fund";
import { endpoint } from "@/server/api";
import { addFundEntry } from "@/server/civic";

const hex = (n: number) => z.string().regex(new RegExp(`^[0-9a-f]{${n}}$`));
// The rules check what is inside `action`. This only makes sure it is a small, plain object.
export const POST = endpoint({ name: "fund", perMinute: 40, schema: z.object({ fund: hex(12), seq: z.number().int().min(0).max(5000), prev: hex(64), by: hex(64), sig: hex(128), action: z.looseObject({ type: z.string() }) }) },
  (d) => addFundEntry({ ...d, action: d.action as unknown as Action }));
