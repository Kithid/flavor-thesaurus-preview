import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/AdminApp";
import { buildHreflangAlternates, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "admin.title"),
    alternates: buildHreflangAlternates(locale, "/admin"),
  };
}

export default function AdminPage() {
  return <AdminApp />;
}
