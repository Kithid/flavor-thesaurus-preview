"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SearchBar } from "./SearchBar";

const LINKS = [
  { href: "/search", label: "Explore" },
  { href: "/explore/network", label: "Network" },
  { href: "/explore/wheel", label: "Wheel" },
  { href: "/explore/matrix", label: "Matrix" },
  { href: "/explore/compare", label: "Compare" },
];

const MOBILE_LINKS = LINKS.filter((link) => link.href !== "/search");

export function Masthead({ foodCount }: { foodCount?: number }) {
  const path = usePathname();
  const normalized = path?.replace(/\/$/, "") ?? "";
  return (
    <header className="masthead">
      <div className="wrap masthead-inner">
        <Link href="/" className="wordmark">
          Flavor <em>Thesaurus</em>
        </Link>
        <nav className="nav" aria-label="Primary">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={normalized === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="mast-search">
          <SearchBar compact />
        </div>
        <Link href="/search" className="btn btn-ghost mast-search-link" style={{ marginLeft: "auto" }}>
          Search
        </Link>
        <span className="issue-meta">Vol. 1 · {foodCount ?? "—"} foods &amp; drinks</span>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <div className="mobile-nav-inner">
          {MOBILE_LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={normalized === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
