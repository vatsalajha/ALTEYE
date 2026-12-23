import "@fontsource-variable/anek-latin/wdth.css";
import "@/styles/tokens.css";
import "@/styles/app.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { LogWatch } from "@/components/LogWatch";
import { Nav } from "@/components/Nav";
import { Eye } from "@/components/parts";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "Alteye: follow public money from budget to builder", template: "%s · Alteye" },
  description: "Search real public works contracts, see which ones deserve a closer look, ask the office by law, and run funds that can only move by the rules.",
  openGraph: { siteName: "Alteye", type: "website" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#121b2d" }] };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top"><div className="wrap"><Link className="logo" href="/"><Eye />Alteye</Link><Nav /><Link className="btn" href="/report">Report what you saw</Link></div></header>
        {children}
        <footer className="foot"><div className="wrap">
          <div className="stack"><p className="measure">A warning sign is a question, not a verdict. Everything here comes from published records, which can be late, incomplete or wrong.</p><LogWatch /></div>
          <ul><li><Link href="/about">About and sources</Link></li><li><Link href="/signs">How warning signs work</Link></li><li><Link href="/developers">Open data and API</Link></li></ul>
          <ul><li><Link href="/report">Report what you saw</Link></li><li><Link href="/report/status">Check a report</Link></li><li><Link href="/funds/try">Try to cheat an open fund</Link></li></ul>
        </div></footer>
      </body>
    </html>
  );
}
