import type { Metadata } from "next";
import { Around } from "@/components/Around";
import { FLAGS } from "@/core/flags";
import { countryFacts } from "@/server/records";
import type { Params } from "@/server/query";

export const metadata: Metadata = { title: "Map", description: "Public works around you, with what they cost and who built them." };
export default async function MapPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const [lat, lon] = [Number(p.lat), Number(p.lon)];
  const here = p.lat && p.lon && lat > 4 && lat < 22 && lon > 116 && lon < 127 ? { lat, lon, zoom: 15 } : undefined;
  const ph = countryFacts("PH");
  const names = Object.fromEntries(Object.entries(FLAGS).filter(([c]) => ph?.flags[c as keyof typeof FLAGS]?.n).map(([c, f]) => [c, f.name]));
  return (
    <main id="main" className="wrap stack">
      <h1>Works on the map</h1>
      <p className="measure soft">Only the Philippine records carry map points. The office typed them in, so some are off by a street or a town.</p>
      <Around from={here} names={names} />
    </main>
  );
}
