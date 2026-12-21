import type { Metadata } from "next";
import { BrowseClient } from "@/components/BrowseClient";
import { WHEEL_ORDER } from "@/lib/families";
import { buildHreflangAlternates, localePath, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { localizeCompound, localizedFamilyName, t } from "@/lib/localeOverlay";
import { dominantFamilyForCompound, listCompounds } from "@/lib/queries";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "browse.compoundsPageTitle"),
    alternates: buildHreflangAlternates(locale, "/compounds"),
  };
}

export default async function CompoundsPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  const items = listCompounds().map((raw) => {
    const c = localizeCompound(raw, locale);
    return {
      id: raw.id,
      name: c.name,
      englishName: raw.name,
      href: localePath(locale, `/compounds/${raw.id}`),
      subtitle: `${raw.chemicalClass} · ${raw.sensoryDescriptors.join(", ")}`,
      familyId: dominantFamilyForCompound(raw.id),
      formula: raw.formula,
      casNumber: raw.casNumber,
    };
  });
  return (
    <div className="editorial section">
      <p className="kicker">{t(locale, "browse.kicker")}</p>
      <h1 className="page-title">{t(locale, "browse.compoundsTitle")}</h1>
      <p className="dek">{t(locale, "browse.compoundsDek", { count: items.length })}</p>
      <BrowseClient items={items} families={WHEEL_ORDER.map((id) => ({ id, name: localizedFamilyName(id, locale) }))} />
    </div>
  );
}
