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

export function Masthead() {
  const path = usePathname();
  return (
    <header className="masthead">
      <div className="wrap masthead-inner">
        <Link href="/" className="wordmark">
          Flavor <em>Thesaurus</em>
        </Link>
        <nav className="nav" aria-label="Primary">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={path?.replace(/\/$/, "") === link.href ? "page" : undefined}>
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
        <span className="issue-meta">Vol. 1 · 110 ingredients</span>
      </div>
    </header>
  );
}
