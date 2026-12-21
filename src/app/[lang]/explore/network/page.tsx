import type { Metadata } from "next";
import { Suspense } from "react";
import { NetworkExplorer } from "@/components/viz/NetworkExplorer";
import { buildHreflangAlternates, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "explore.networkTitle"),
    alternates: buildHreflangAlternates(locale, "/explore/network"),
  };
}

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  return (
    <Suspense fallback={<div className="editorial section">{t(locale, "explore.networkLoading")}</div>}>
      <NetworkExplorer />
    </Suspense>
  );
}
