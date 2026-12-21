import type { Metadata } from "next";
import { BrowseClient } from "@/components/BrowseClient";
import { buildHreflangAlternates, localePath, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { localizeFood, localizedFoodCategory, t } from "@/lib/localeOverlay";
import { dominantFamilyForFood, listFoods } from "@/lib/queries";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "browse.foodsTitle"),
    alternates: buildHreflangAlternates(locale, "/foods"),
  };
}

export default async function FoodsPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  const rawFoods = listFoods();
  const items = rawFoods.map((raw) => {
    const f = localizeFood(raw, locale);
    const catLabel = localizedFoodCategory(raw.category, locale);
    return {
      id: raw.id,
      name: f.name,
      englishName: raw.name,
      href: localePath(locale, `/foods/${raw.id}`),
      subtitle: `${catLabel} · ${f.flavorProfile}`,
      familyId: dominantFamilyForFood(raw.id),
      category: raw.category,
      categoryLabel: catLabel,
    };
  });
  const categories = [...new Set(rawFoods.map((i) => i.category))]
    .map((id) => ({ id, label: localizedFoodCategory(id, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));

  return (
    <div className="editorial section">
      <p className="kicker">{t(locale, "browse.kicker")}</p>
      <h1 className="page-title">{t(locale, "browse.foodsTitle")}</h1>
      <p className="dek">{t(locale, "browse.foodsDek", { count: items.length })}</p>
      <BrowseClient items={items} categories={categories} />
    </div>
  );
}
