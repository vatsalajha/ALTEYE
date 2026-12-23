"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [["/records", "Records"], ["/map", "Map"], ["/suppliers", "Contractors"], ["/offices", "Offices"], ["/mps", "MP funds"], ["/signs", "Warning signs"], ["/funds", "Open funds"]] as const;
export function Nav() {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  const links = LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{name}</Link>);
  return (
    <>
      <nav className="nav" aria-label="Main">{links}</nav>
      <details className="menu" ref={menu}><summary>Menu</summary><div>{links}<Link href="/report">Report what you saw</Link></div></details>
    </>
  );
}
