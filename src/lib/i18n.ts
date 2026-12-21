import type { Metadata } from "next";

export const SUPPORTED_LOCALES = ["en", "sv", "uk"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_CODES: Record<Locale, string> = {
  en: "EN",
  sv: "SV",
  uk: "UK",
};

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  sv: "Svenska",
  uk: "Українська",
};

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Root Google Fonts stylesheet loaded on all locales so the English brand lockup
 * ("Aroma Concordance" + subtitle) always renders in Fraunces + DM Sans, and
 * JetBrains Mono (which already includes Cyrillic) serves mono everywhere.
 */
export const LATIN_FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,50;1,9..144,300..700,50&family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500&display=swap";

/**
 * Ukrainian (/uk/) Cyrillic-capable editorial font pairing (Art's v1.5 spec):
 * Literata (display serif) + Manrope (UI/body sans). Loaded only on /uk/.
 */
export const UK_FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,300..700;1,7..72,300..700&family=Manrope:wght@400..700&display=swap";

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "sv" || value === "uk";
}

export function normalizeLocale(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * Strip NEXT_PUBLIC_BASE_PATH and any leading /en|/sv|/uk prefix from a pathname.
 */
export function stripLocalePrefix(rawPath: string): {
  locale: Locale | null;
  pathWithoutLocale: string;
} {
  let p = rawPath || "/";
  if (BASE_PATH && p.startsWith(BASE_PATH)) {
    p = p.slice(BASE_PATH.length) || "/";
  }
  if (!p.startsWith("/")) p = "/" + p;
  const match = p.match(/^\/(en|sv|uk)(\/.*|$)/);
  if (!match) {
    return { locale: null, pathWithoutLocale: p };
  }
  const rest = match[2] || "/";
  return {
    locale: match[1] as Locale,
    pathWithoutLocale: rest.startsWith("/") ? rest : "/" + rest,
  };
}

/**
 * Prefix an internal route with /{locale} (preserving query string and hash).
 * External URLs, mailto:, and pure #hash links are returned unchanged.
 */
export function localePath(locale: Locale, href: string): string {
  if (!href) return `/${locale}`;
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;

  // Split path, query, hash
  const hashIdx = href.indexOf("#");
  const hash = hashIdx >= 0 ? href.slice(hashIdx) : "";
  const withoutHash = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const qIdx = withoutHash.indexOf("?");
  const query = qIdx >= 0 ? withoutHash.slice(qIdx) : "";
  const rawPath = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;

  const { pathWithoutLocale } = stripLocalePrefix(rawPath);
  const clean = pathWithoutLocale === "/" ? "" : pathWithoutLocale;
  return `/${locale}${clean}${query}${hash}`;
}

/**
 * Build hreflang alternates for a route path (without locale prefix, e.g. "/foods/strawberry").
 * Trailing slash matches Next.js static export (trailingSlash: true).
 */
export function buildHreflangAlternates(
  locale: Locale,
  pathWithoutLocale: string,
): NonNullable<Metadata["alternates"]> {
  const normalized =
    !pathWithoutLocale || pathWithoutLocale === "/"
      ? "/"
      : `/${pathWithoutLocale.replace(/^\/+|\/+$/g, "")}/`;
  const urlFor = (l: Locale) => `${BASE_PATH}/${l}${normalized}`;
  return {
    canonical: urlFor(locale),
    languages: {
      en: urlFor("en"),
      sv: urlFor("sv"),
      uk: urlFor("uk"),
      "x-default": urlFor("en"),
    },
  };
}

export function localeStaticParams(): Array<{ lang: Locale }> {
  return SUPPORTED_LOCALES.map((lang) => ({ lang }));
}
