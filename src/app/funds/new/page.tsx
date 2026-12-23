import type { Metadata } from "next";
import { NewFund } from "@/components/fund/NewFund";
import { COUNTRY_NAMES } from "@/components/parts";
export const metadata: Metadata = { title: "Start an open fund" };
const MONEY: Record<string, string> = { IN: "INR", PH: "PHP", US: "USD", BD: "BDT", NP: "NPR", PK: "PKR", LK: "LKR", ID: "IDR", BT: "BTN", MV: "MVR", AF: "AFN", MM: "MMK", KH: "KHR", LA: "LAK", VN: "VND", TH: "THB", MY: "MYR", TL: "USD" };
export default function New() {
  return <main id="main" className="wrap" style={{ maxWidth: 760 }}><div className="stack-l"><h1>Start an open fund</h1><NewFund countries={Object.entries(COUNTRY_NAMES).map(([c, n]) => [c, n, MONEY[c]!])} /></div></main>;
}
