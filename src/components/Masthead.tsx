"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment } from "react";
import {
  LOCALE_CODES,
  LOCALE_NAMES,
  SUPPORTED_LOCALES,
  localePath,
  stripLocalePrefix,
  type Locale,
} from "@/lib/i18n";
import { useLocale, useLocaleHref, useT } from "./LocaleContext";
import { SearchBar } from "./SearchBar";

const LINK_DEFS = [
  { href: "/search", key: "nav.search" },
  { href: "/explore/network", key: "nav.network" },
  { href: "/explore/wheel", key: "nav.wheel" },
  { href: "/explore/matrix", key: "nav.matrix" },
  { href: "/explore/compare", key: "nav.compare" },
] as const;

const MOBILE_LINK_DEFS = LINK_DEFS.filter((link) => link.href !== "/search");

const PETALS = [
  { angle: -90, color: "#B5532F" },
  { angle: -30, color: "#D99A2B" },
  { angle: 30, color: "#6E9A5B" },
  { angle: 90, color: "#4F7F7A" },
  { angle: 150, color: "#8E4A8C" },
  { angle: 210, color: "#A0643A" },
];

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

const FLAGS: Record<Locale, React.JSX.Element> = {
  en: (<svg className="lang-flag" viewBox="0 0 24 16" aria-hidden="true" focusable="false"><rect width="24" height="16" fill="#1E3A6D"/><path d="M-3-2L27 18M-3 18L27-2" stroke="#FAF7F2" strokeWidth="3.2"/><path d="M11.69 8.46L-3.31 -1.54" stroke="#B92B36" strokeWidth="1.1"/><path d="M12.31 7.54L27.31 17.54" stroke="#B92B36" strokeWidth="1.1"/><path d="M11.69 7.54L26.69 -2.46" stroke="#B92B36" strokeWidth="1.1"/><path d="M12.31 8.46L-2.69 18.46" stroke="#B92B36" strokeWidth="1.1"/><path d="M12 0V16M0 8H24" stroke="#FAF7F2" strokeWidth="5"/><path d="M12 0V16M0 8H24" stroke="#B92B36" strokeWidth="3"/><rect x=".4" y=".4" width="23.2" height="15.2" rx="1.6" fill="none" stroke="#2A211C" strokeOpacity=".22" strokeWidth=".8"/></svg>),
  sv: (<svg className="lang-flag" viewBox="0 0 24 16" aria-hidden="true" focusable="false"><rect width="24" height="16" fill="#1D5A96"/><path d="M0 8H24M9 0V16" stroke="#E5B526" strokeWidth="3.2"/><rect x=".4" y=".4" width="23.2" height="15.2" rx="1.6" fill="none" stroke="#2A211C" strokeOpacity=".22" strokeWidth=".8"/></svg>),
  uk: (<svg className="lang-flag" viewBox="0 0 24 16" aria-hidden="true" focusable="false"><rect width="24" height="8" fill="#1D5FA8"/><rect y="8" width="24" height="8" fill="#E8BE2E"/><rect x=".4" y=".4" width="23.2" height="15.2" rx="1.6" fill="none" stroke="#2A211C" strokeOpacity=".22" strokeWidth=".8"/></svg>),
};

function LanguageSwitcher({
  currentLocale,
  pathWithoutLocale,
  className,
  showSeparators,
}: {
  currentLocale: Locale;
  pathWithoutLocale: string;
  className: string;
  showSeparators: boolean;
}) {
  const router = useRouter();
  const t = useT();

  return (
    <nav className={className} aria-label={t("nav.languageLabel")}>
      {SUPPORTED_LOCALES.map((loc, idx) => {
        const target = localePath(loc, pathWithoutLocale);
        const isCurrent = loc === currentLocale;
        return (
          <Fragment key={loc}>
            {showSeparators && idx > 0 ? (
              <span className="lang-switch-sep" aria-hidden="true">
                ·
              </span>
            ) : null}
            <Link
              href={target}
              hrefLang={loc}
              lang={loc}
              title={LOCALE_NAMES[loc]}
              aria-current={isCurrent ? "true" : undefined}
              onClick={(e) => {
                if (typeof window !== "undefined") {
                  const qs = window.location.search || "";
                  const hash = window.location.hash || "";
                  if (qs || hash) {
                    e.preventDefault();
                    router.push(`${target}${qs}${hash}`);
                  }
                }
              }}
            >
              {FLAGS[loc]}
              {LOCALE_CODES[loc]}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

export function Masthead({ foodCount }: { foodCount?: number }) {
  const locale = useLocale();
  const t = useT();
  const lhref = useLocaleHref();
  const rawPath = usePathname() ?? "";
  const { pathWithoutLocale } = stripLocalePrefix(rawPath);
  const normalized = pathWithoutLocale.replace(/\/$/, "") || "/";
  const volumeLabel = t("masthead.volume", { count: foodCount ?? "—" });

  return (
    <header className="masthead">
      <div className="masthead-shell">
        <div className="masthead-top">
          <Link href={lhref("/")} className="masthead-brand">
            <AromaWheelMark />
            <span className="masthead-brand-text">
              <span className="wordmark masthead-wordmark">
                Aroma <em>Concordance</em>
              </span>
              <span className="masthead-subtitle-desktop">
                {t("brand.subtitle")}
              </span>
            </span>
          </Link>
          <div className="masthead-right">
            <div className="mast-search">
              <SearchBar compact />
            </div>
            <span className="issue-meta">{volumeLabel}</span>
            <Link
              href={lhref("/search")}
              className="mast-search-link"
              aria-current={normalized === "/search" ? "page" : undefined}
            >
              {t("nav.search")}
            </Link>
          </div>
        </div>
        <div className="masthead-mobile-meta">
          <div className="masthead-subtitle-mobile">
            <span>{t("brand.subtitlePart1")}</span>
            <span>{t("brand.subtitlePart2")}</span>
          </div>
          <div className="masthead-mobile-vol-row">
            <span className="masthead-volume-mobile">{volumeLabel}</span>
            <span className="lang-switch-sep" aria-hidden="true">·</span>
            <LanguageSwitcher
              currentLocale={locale}
              pathWithoutLocale={pathWithoutLocale}
              className="lang-switch-mobile"
              showSeparators={false}
            />
          </div>
        </div>
        <div className="masthead-nav-row">
          <nav className="nav" aria-label={t("nav.primaryLabel")}>
            {LINK_DEFS.map((link) => (
              <Link
                key={link.href}
                href={lhref(link.href)}
                aria-current={normalized === link.href ? "page" : undefined}
              >
                {t(link.key)}
              </Link>
            ))}
          </nav>
          <LanguageSwitcher
            currentLocale={locale}
            pathWithoutLocale={pathWithoutLocale}
            className="lang-switch"
            showSeparators
          />
        </div>
      </div>
      <nav className="mobile-nav" aria-label={t("nav.mobileLabel")}>
        <div className="mobile-nav-inner">
          {MOBILE_LINK_DEFS.map((link) => (
            <Link
              key={link.href}
              href={lhref(link.href)}
              aria-current={normalized === link.href ? "page" : undefined}
            >
              {t(link.key)}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
