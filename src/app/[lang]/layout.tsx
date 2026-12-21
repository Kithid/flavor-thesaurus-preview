import type { Metadata } from "next";
import type { CSSProperties } from "react";
import "../globals.css";
import { Masthead } from "@/components/Masthead";
import { Footer } from "@/components/Footer";
import { LocaleProvider } from "@/components/LocaleContext";
import {
  BASE_PATH,
  LATIN_FONT_STYLESHEET,
  UK_FONT_STYLESHEET,
  localeStaticParams,
  normalizeLocale,
} from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";
import { listFoods } from "@/lib/queries";

export function generateStaticParams() {
  return localeStaticParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const locale = normalizeLocale(lang);
  return {
    title: {
      default: "Aroma Concordance",
      template: "%s · Aroma Concordance",
    },
    description: t(locale, "meta.description"),
    icons: {
      icon: [
        { url: `${BASE_PATH}/favicon.ico`, sizes: "any" },
        { url: `${BASE_PATH}/favicon.svg`, type: "image/svg+xml" },
      ],
      apple: [
        { url: `${BASE_PATH}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" },
      ],
    },
  };
}

const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
const PAPER_TEXTURE = IS_STATIC
  ? `url("${BASE_PATH}/assets/texture-warm-paper.webp") repeat`
  : `url("${BASE_PATH}/assets/texture-warm-paper.webp") repeat, url("${BASE_PATH}/assets/texture-warm-paper.png") repeat`;

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const locale = normalizeLocale(lang);

  return (
    <html lang={locale} data-locale={locale}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href={LATIN_FONT_STYLESHEET} rel="stylesheet" />
        {locale === "uk" ? <link href={UK_FONT_STYLESHEET} rel="stylesheet" /> : null}
      </head>
      <body style={{ "--paper-texture": PAPER_TEXTURE } as CSSProperties}>
        <LocaleProvider locale={locale}>
          <div className="site-shell">
            <Masthead foodCount={listFoods().length} />
            <main style={{ flex: 1 }}>{children}</main>
            <Footer locale={locale} />
          </div>
        </LocaleProvider>
      </body>
    </html>
  );
}
