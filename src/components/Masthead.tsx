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

const PETALS = [
  { angle: -90, color: "#B5532F" },
  { angle: -30, color: "#D99A2B" },
  { angle: 30, color: "#6E9A5B" },
  { angle: 90, color: "#4F7F7A" },
  { angle: 150, color: "#8E4A8C" },
  { angle: 210, color: "#A0643A" },
];

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function AromaWheelMark() {
  return (
    <svg
      className="aroma-wheel-mark"
      viewBox="0 0 48 48"
      width="48"
      height="48"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="24"
        cy="24"
        r="22.68"
        fill="none"
        stroke="#CFC4B3"
        strokeWidth="0.9"
        strokeDasharray="2.1 1.68"
      />
      {PETALS.map(({ angle, color }) => (
        <g key={angle} transform={`translate(24,24) rotate(${angle})`}>
          <path
            d="M0,-4.20 C5.46,-8.82 4.62,-18.06 0,-20.16 C-4.62,-18.06 -5.46,-8.82 0,-4.20Z"
            fill={color}
            fillOpacity="0.22"
            stroke="#2A211C"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <line
            x1="0"
            y1="-5.46"
            x2="0"
            y2="-15.54"
            stroke={color}
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
      ))}
      <circle cx="24" cy="24" r="3.57" fill="#F7F2E9" stroke="#2A211C" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="1.47" fill="#B5532F" />
    </svg>
  );
}

export function Masthead({ foodCount }: { foodCount?: number }) {
  const rawPath = usePathname() ?? "";
  const withoutBase =
    BASE_PATH && rawPath.startsWith(BASE_PATH) ? rawPath.slice(BASE_PATH.length) : rawPath;
  const normalized = withoutBase.replace(/\/$/, "") || "/";
  const volumeLabel = `Vol. 1 · ${foodCount ?? "—"} foods & drinks`;

  return (
    <header className="masthead">
      <div className="masthead-shell">
        <div className="masthead-top">
          <Link href="/" className="masthead-brand">
            <AromaWheelMark />
            <span className="masthead-brand-text">
              <span className="wordmark masthead-wordmark">
                Aroma <em>Concordance</em>
              </span>
              <span className="masthead-subtitle-desktop">
                FOODS · AROMA COMPOUNDS · SENSORY NOTES · TECHNIQUES
              </span>
            </span>
          </Link>
          <div className="masthead-right">
            <div className="mast-search">
              <SearchBar compact />
            </div>
            <span className="issue-meta">{volumeLabel}</span>
            <Link
              href="/search"
              className="mast-search-link"
              aria-current={normalized === "/search" ? "page" : undefined}
            >
              Search
            </Link>
          </div>
        </div>
        <div className="masthead-mobile-meta">
          <div className="masthead-subtitle-mobile">
            <span>FOODS · AROMA COMPOUNDS</span>
            <span>SENSORY NOTES · TECHNIQUES</span>
          </div>
          <span className="masthead-volume-mobile">{volumeLabel}</span>
        </div>
        <div className="masthead-nav-row">
          <nav className="nav" aria-label="Primary">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={normalized === link.href ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <div className="mobile-nav-inner">
          {MOBILE_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={normalized === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
