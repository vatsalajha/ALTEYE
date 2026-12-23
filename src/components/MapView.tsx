"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibre from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

maplibre.setWorkerUrl("/vendor/maplibre/maplibre-gl-worker.mjs");
type Cell = { lat: number; lon: number; n: number; total: number; flagged: number; id: string | null; title: string | null };
export type View = { box: [number, number, number, number]; zoom: number };
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const EMPTY = { type: "FeatureCollection" as const, features: [] };

/** Works on a map. Near ones are gathered into one circle until the map is close enough to part them. */
export function MapView({ at, flag, pin, height, onView }: { at: { lat: number; lon: number; zoom: number }; flag?: string; pin?: boolean; height: number | string; onView?: (v: View) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibre.Map | null>(null);
  const wanted = useRef({ flag, onView });
  const [failed, setFailed] = useState(false);
  useEffect(() => { wanted.current = { flag, onView }; map.current?.fire("moveend"); }, [flag, onView]);

  useEffect(() => {
    let m: maplibre.Map;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    try {
      m = new maplibre.Map({ container: box.current!, style: `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`, center: [at.lon, at.lat], zoom: at.zoom, minZoom: 4, maxZoom: 18, cooperativeGestures: !!pin, attributionControl: { compact: true } });
    } catch { queueMicrotask(() => setFailed(true)); return; }
    map.current = m;
    m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
    if (pin) { new maplibre.Marker({ color: css("--board") }).setLngLat([at.lon, at.lat]).addTo(m); return () => m.remove(); }
    let turn = 0;
    const load = async () => {
      const src = m.getSource<maplibre.GeoJSONSource>("works");
      const b = m.getBounds();
      const view: View = { box: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], zoom: m.getZoom() };
      wanted.current.onView?.(view);
      if (!src) return;
      const mine = ++turn;
      const f = wanted.current.flag;
      const r = await fetch(`/api/v1/map?box=${view.box.map((x) => x.toFixed(4)).join(",")}&zoom=${view.zoom.toFixed(1)}${f ? `&flag=${f}` : ""}`).catch(() => null);
      if (!r?.ok || mine !== turn) return;
      const { cells } = (await r.json()) as { cells: Cell[] };
      src.setData({ type: "FeatureCollection", features: cells.map((c) => ({ type: "Feature", geometry: { type: "Point", coordinates: [c.lon, c.lat] }, properties: { ...c, hot: c.n === 1 ? c.flagged > 0 : !!f, label: c.n === 1 ? "" : c.n >= 1000 ? `${Math.round(c.n / 100) / 10}k` : String(c.n) } })) });
    };
    m.on("load", () => {
      m.addSource("works", { type: "geojson", data: EMPTY });
      m.addLayer({ id: "works", type: "circle", source: "works", paint: {
        "circle-color": ["case", ["get", "hot"], css("--oxide"), css("--mark")], "circle-opacity": 0.88, "circle-stroke-color": css("--paper"), "circle-stroke-width": 1.5,
        "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 1, 7, 10, 15, 100, 30],
      } });
      m.addLayer({ id: "counts", type: "symbol", source: "works", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true }, paint: { "text-color": css("--paper") } });
      void load();
    });
    m.on("moveend", () => void load());
    m.on("click", "works", (e) => {
      const p = e.features?.[0]?.properties as Cell | undefined;
      if (!p) return;
      if (!p.id && m.getZoom() < 17.5) return void m.easeTo({ center: [p.lon, p.lat], zoom: Math.min(18, m.getZoom() + 2) });
      const el = document.createElement("div");
      if (p.id) { const a = document.createElement("a"); a.href = `/r/${p.id}`; a.textContent = p.title; el.append(a); } else el.textContent = `${p.n} works share this spot. They are in the list.`;
      new maplibre.Popup({ maxWidth: "280px" }).setLngLat([p.lon, p.lat]).setDOMContent(el).addTo(m);
    });
    for (const [on, look] of [["mouseenter", "pointer"], ["mouseleave", ""]] as const) m.on(on, "works", () => { m.getCanvas().style.cursor = look; });
    return () => { turn = -1; map.current = null; m.remove(); };
  }, [at.lat, at.lon, at.zoom, pin]);

  return failed ? <p className="note quiet">This browser cannot draw the map. The list has the same works.</p> : <div ref={box} style={{ height }} className="map" role="region" aria-label="Map of works" />;
}
