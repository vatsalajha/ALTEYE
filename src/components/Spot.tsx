"use client";
import dynamic from "next/dynamic";
const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), { ssr: false, loading: () => <div className="map" style={{ height: 220 }} /> });
export const Spot = ({ lat, lon }: { lat: number; lon: number }) => <MapView at={{ lat, lon, zoom: 14 }} pin height={220} />;
