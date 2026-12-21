import Link from "next/link";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";

const FOOTER_PETALS = [
  { angle: -90, color: "#E07A52" },
  { angle: -30, color: "#E5B454" },
  { angle: 30, color: "#89B775" },
  { angle: 90, color: "#73ADA7" },
  { angle: 150, color: "#B878B6" },
  { angle: 210, color: "#C48A5E" },
];

function FooterAromaWheel() {
  return (
    <svg
      className="footer-wheel-mark"
      viewBox="0 0 72 72"
      width="44"
      height="44"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="36"
        cy="36"
        r="34"
        fill="none"
        stroke="rgba(250, 247, 242, 0.25)"
        strokeWidth="1.05"
        strokeDasharray="3.2 2.4"
      />
      {FOOTER_PETALS.map(({ angle, color }) => (
        <g key={angle} transform={`translate(36,36) rotate(${angle})`}>
          <path
            d="M0,-6.40 C8.32,-13.44 7.04,-27.52 0,-30.72 C-7.04,-27.52 -8.32,-13.44 0,-6.40Z"
            fill={color}
            fillOpacity="0.34"
            stroke="#FAF7F2"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <line
            x1="0"
            y1="-8.32"
            x2="0"
            y2="-23.68"
            stroke={color}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>
      ))}
      <circle cx="36" cy="36" r="5.44" fill="#2A211C" stroke="#FAF7F2" strokeWidth="1.28" />
      <circle cx="36" cy="36" r="2.24" fill="#E07A52" />
    </svg>
  );
}

export function Footer({ locale = DEFAULT_LOCALE }: { locale?: Locale }) {
  return (
    <footer className="footer">
      <div className="editorial footer-inner">
        <FooterAromaWheel />
        <p className="wordmark footer-wordmark">
          Aroma <em>Concordance</em>
        </p>
        <p className="footer-subtitle">
          <span>{t(locale, "brand.subtitlePart1")}</span>
          <span className="footer-subtitle-sep" aria-hidden="true"> · </span>
          <span>{t(locale, "brand.subtitlePart2")}</span>
        </p>
        <p className="footer-desc">{t(locale, "footer.description")}</p>
        <div className="rule" />
        <nav className="footer-links" aria-label={t(locale, "nav.footerLabel")}>
          <Link href={localePath(locale, "/foods")}>{t(locale, "nav.foods")}</Link>
          <Link href={localePath(locale, "/compounds")}>{t(locale, "nav.compounds")}</Link>
          <Link href={localePath(locale, "/notes")}>{t(locale, "nav.notes")}</Link>
          <Link href={localePath(locale, "/techniques")}>{t(locale, "nav.techniques")}</Link>
          <Link href={localePath(locale, "/search")}>{t(locale, "nav.search")}</Link>
          {process.env.NEXT_PUBLIC_STATIC_EXPORT !== "1" ? (
            <Link href={localePath(locale, "/admin")}>{t(locale, "nav.admin")}</Link>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
