import type { Metadata } from "next";
import { Lab } from "@/components/fund/Lab";
export const metadata: Metadata = { title: "Try to cheat an open fund" };
export default function Try() {
  return <main id="main" className="wrap stack-l"><h1>Try to cheat an open fund</h1><Lab /></main>;
}
