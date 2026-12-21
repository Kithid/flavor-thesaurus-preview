import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchPageClient } from "@/components/SearchPageClient";
import { buildHreflangAlternates, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "search.pageTitle"),
    alternates: buildHreflangAlternates(locale, "/search"),
  };
}

export default async function SearchPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  return (
    <Suspense fallback={<div className="editorial section">{t(locale, "search.loading")}</div>}>
      <SearchPageClient />
    </Suspense>
  );
}
