import "server-only";
import { existsSync, readFileSync } from "node:fs";

export type Anchor = { size: number; root: string; at: string; file: string };
/** Written by `npm run anchor`, next to the proof files it saves in public/anchors. */
export function anchors(): Anchor[] {
  const file = "public/anchors/index.json";
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Anchor[]).toReversed() : [];
}
