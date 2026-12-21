import type { Metadata } from "next";
import { BrowseClient } from "@/components/BrowseClient";
import { buildHreflangAlternates, localePath, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { localizeTechnique, localizedTechniqueCategory, t } from "@/lib/localeOverlay";
import { listTechniques } from "@/lib/queries";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "browse.techniquesTitle"),
    alternates: buildHreflangAlternates(locale, "/techniques"),
  };
}

export default async function TechniquesPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  const techniques = listTechniques();
  const categories = [...new Set(techniques.map((tk) => tk.category))].map((id) => ({
    id,
    label: localizedTechniqueCategory(id, locale),
  }));
  const items = techniques.map((raw) => {
    const tk = localizeTechnique(raw, locale);
    const catLabel = localizedTechniqueCategory(raw.category, locale);
    return {
      id: raw.id,
      name: tk.name,
      englishName: raw.name,
      href: localePath(locale, `/techniques/${raw.id}`),
      subtitle: `${catLabel} · ${tk.description}`,
      category: raw.category,
      categoryLabel: catLabel,
    };
  });
  return (
    <div className="editorial section">
      <p className="kicker">{t(locale, "browse.kicker")}</p>
      <h1 className="page-title">{t(locale, "browse.techniquesTitle")}</h1>
      <p className="dek">{t(locale, "browse.techniquesDek")}</p>
      <BrowseClient items={items} categories={categories} />
    </div>
  );
}
