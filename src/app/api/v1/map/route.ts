import { z } from "zod";
import { LRUCache } from "lru-cache";
import { FLAG_CODES } from "@/core/flags";
import { endpoint } from "@/server/api";
import { cells, type Cell } from "@/server/records";

const schema = z.object({
  box: z.string().transform((s, c) => { const v = s.split(",").map(Number); if (v.length !== 4 || v.some((x) => !Number.isFinite(x))) { c.addIssue("box takes four numbers: south, west, north, east"); return z.NEVER; } return v as [number, number, number, number]; }),
  zoom: z.coerce.number().min(0).max(22), flag: z.enum(["any", ...FLAG_CODES]).optional(),
});
const kept = new LRUCache<string, Cell[]>({ max: 400 });
/** Works on the map, gathered into cells about 60 pixels wide at the zoom asked for. */
export const GET = endpoint({ name: "map", perMinute: 240, cache: 3600, schema }, ({ box: [s, w, n, e], zoom, flag }) => {
  const size = 360 / 2 ** Math.floor(zoom) / 8;
  const low = (v: number) => Math.floor(v / size) * size;
  // Edges are moved out to whole cells, so small moves of the map ask for the same thing again.
  const box: [number, number, number, number] = [low(s), low(w), low(n) + size, low(e) + size];
  const key = JSON.stringify([box, size, flag]);
  let rows = kept.get(key);
  if (!rows) kept.set(key, (rows = cells(box, size, flag)));
  return { cells: rows };
});
