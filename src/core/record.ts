import { z } from "zod";

export const STAGES = ["planned", "tender", "awarded", "underway", "finished", "ended", "stopped"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_NAMES: Record<Stage, string> = { planned: "Planned", tender: "Out to tender", awarded: "Awarded", underway: "Under way", finished: "Marked finished", ended: "Contract period over", stopped: "Stopped" };

export const CATEGORIES = {
  roads: "Roads and bridges", water: "Water and sanitation", flood: "Flood control and rivers", buildings: "Public buildings", schools: "Schools", health: "Health",
  power: "Power and lighting", farming: "Farming and irrigation", goods: "Goods and supplies", services: "Services and studies", other: "Other works",
} as const;
export type Category = keyof typeof CATEGORIES;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().nonnegative();

/** One piece of public spending, in the same shape whichever government published it. */
export const recordSchema = z.object({
  id: z.string(),
  source: z.string(),
  country: z.string().length(2),
  title: z.string(),
  /** The full official wording, when the title is a shortened form of it. */
  about: z.string().optional(),
  category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]),
  stage: z.enum(STAGES),
  /** Whose money it is. */
  buyer: z.string(),
  /** The office that runs the work, when it is not the buyer. */
  office: z.string().optional(),
  region: z.string().optional(),
  place: z.string().optional(),
  currency: z.string().length(3),
  reserved: money.optional(),
  awarded: money.optional(),
  paid: money.optional(),
  progress: z.number().min(0).max(100).optional(),
  announced: day.optional(),
  closes: day.optional(),
  awardedOn: day.optional(),
  starts: day.optional(),
  due: day.optional(),
  ended: day.optional(),
  method: z.string().optional(),
  /** How many separate bids came in. Partners in one joint bid count once. */
  bidders: z.number().int().nonnegative().optional(),
  bids: z.array(z.object({ name: z.string(), result: z.enum(["won", "outbid", "disqualified", "unknown"]) })).optional(),
  suppliers: z.array(z.string()),
  /** Firms the source itself marks as having lost their licence. */
  revoked: z.array(z.string()).optional(),
  /** The parent project, for lenders that fund contracts under one. */
  project: z.string().optional(),
  /** Payments as published, when there are any. */
  payments: z.array(z.object({ to: z.string().optional(), on: day.optional(), amount: money })).optional(),
  /** Official papers listed by the source. */
  papers: z.array(z.object({ name: z.string(), url: z.url({ protocol: /^https$/ }) })).optional(),
  /** The politician who chose the work, for constituency funds. */
  chosenBy: z.string().optional(),
  fund: z.string().optional(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  /** Reference number at the source, and a page there when one exists. */
  ref: z.string().optional(),
  url: z.string().optional(),
});
export type Rec = z.infer<typeof recordSchema>;

/** The best single figure for how much a record is worth. */
export const worth = (r: Pick<Rec, "awarded" | "reserved" | "paid">): number | undefined => r.awarded ?? r.reserved ?? r.paid;

const WORDS: [Category, RegExp][] = [
  ["flood", /flood|river ?(control|wall|improve|protect)|revetment|embank|erosion|dike|dyke|drainage structure|slope protection|sea ?wall|\bspurs?\b|\bbund\b|erois|bank protection|sabo|esplanade/i],
  ["schools", /school|vidyalaya|college|classroom|class room|anganwadi|hostel|madrassa|education|university|library|l\.?p\.? ?s|shala/i],
  ["health", /hospital|health|medical|medicine|ambulance|dispensary|clinic|\bphc\b|\bchc\b|vaccin|sanitary napkin|drugs?\b|rural health/i],
  ["water", /water|sewer|drain|toilet|sanitation|\bwss\b|tube ?well|hand ?pump|borewell|bore well|pipeline|pump|septic|latrine|\bpws/i],
  ["farming", /irrigat|farm|agricult|fisher|fish |canal|livestock|veterinar|seed|horticult|check dam/i],
  ["roads", /road|\brds?\b|bridge|highway|culvert|pavement|paving|asphalt|flyover|overpass|pathway|footpath|street(?! ?light)|\bnh\b|\brcc bridge|\blanes?\b|widening|\bbt\b|black ?top|paver block|viaduct|underpass/i],
  ["power", /electri|solar|light|power|transformer|\bkv\b|substation|high ?mast|energy/i],
  ["buildings", /building|\bmbp\b|godown|warehouse|police station|hall|office|centre|center|market|shed|boundary wall|quarters?\b|court|stadium|gym|park|facility|facilities|construction of (a )?(house|residen)|crematori|bhawan|bhavan|compound wall|gate|multi.?purpose/i],
  ["goods", /supply|purchase|procure|furniture|computer|vehicle|equipment|material|printing|stationer/i],
  ["services", /consult|survey|hiring|service|maintenance of|security|study|catering|audit|operation/i],
];
/** The word that comes first says what the job is: "repair of a court building with drinking water" is a building. */
export function categoryOf(text: string): Category {
  let best: Category = "other";
  let at = Infinity;
  for (const [c, re] of WORDS) {
    const i = text.search(re);
    if (i >= 0 && i < at) [best, at] = [c, i];
  }
  return best;
}
