import { z } from "zod";
import { FLAG_CODES } from "@/core/flags";
import { CATEGORIES, STAGES, type Category } from "@/core/record";
import { SORTS, type Query } from "./records";

const word = z.string().trim().max(120).optional().catch(undefined);
const n = z.coerce.number().positive().max(1e15).optional().catch(undefined);
/** Reads filters out of a web address. Anything that makes no sense is ignored, so an old or mistyped link still opens. */
export const querySchema = z.object({
  q: word, book: z.enum(["IN", "PH", "US", "WB"]).optional().catch(undefined), person: word, country: z.string().regex(/^[A-Z]{2}$/).optional().catch(undefined), region: word, category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]).optional().catch(undefined),
  stage: z.enum(STAGES).optional().catch(undefined), flag: z.enum(["any", ...FLAG_CODES]).optional().catch(undefined), office: word, supplier: word, from: n, to: n, min: n, max: n, price: n,
  box: z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/).optional().catch(undefined),
  sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS, ...(keyof typeof SORTS)[]]).optional().catch(undefined), page: z.coerce.number().int().min(1).max(4000).optional().catch(undefined),
});
export type Params = Record<string, string | string[] | undefined>;
export function readQuery(p: Params): Query {
  const flat = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, (Array.isArray(v) ? v[0] : v) || undefined]));
  return Object.fromEntries(Object.entries(querySchema.parse(flat)).filter(([, v]) => v !== undefined && v !== "")) as Query;
}
export const toSearch = (q: Record<string, unknown>) => {
  const s = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === undefined || v === "" || (k === "page" && v === 1) ? [] : [[k, String(v)]]))).toString();
  return s ? `?${s}` : "";
};
