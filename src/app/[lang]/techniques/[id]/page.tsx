import type { Metadata } from "next";
import Link from "next/link";
import { buildHreflangAlternates, localePath, normalizeLocale } from "@/lib/i18n";
import { localizeCompound, localizeFood, localizeTechnique, localizedTechniqueCategory, localizedFoodTechniqueEffect, t } from "@/lib/localeOverlay";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { SourcesFooter } from "@/components/SourcesFooter";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { GlossaryText } from "@/components/GlossaryText";
import { getTechniqueArtUrl } from "@/lib/artManifest";
import { getTechniqueDetail, listTechniques } from "@/lib/queries";

export const dynamic = "force-static";

const PARAM_LABELS: Array<{ key: "temp" | "time" | "phOrSalinity" | "solventOrMedium" | "thermalMode"; label: string }> = [
  { key: "temp", label: "Temperature" },
  { key: "time", label: "Time" },
  { key: "phOrSalinity", label: "pH / Salinity" },
  { key: "solventOrMedium", label: "Solvent / Medium" },
  { key: "thermalMode", label: "Thermal Mode" },
];

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getTechniqueDetail(id);
  if (!detail) return {};
  return {
    title: localizeTechnique(detail.technique, locale).name,
    alternates: buildHreflangAlternates(locale, `/techniques/${id}`),
  };
}

export function generateStaticParams() {
  return listTechniques().map((item) => ({ id: item.id }));
}

export default async function TechniqueDetailPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getTechniqueDetail(id);
  if (!detail) notFound();
  const { technique: rawTech, foods, relatedCompounds, customFields } = detail;
  const technique = localizeTechnique(rawTech, locale);
  const locCategory = localizedTechniqueCategory(rawTech.category, locale);

  const techniqueArtUrl = getTechniqueArtUrl(technique.id);
  const populatedParams = PARAM_LABELS.filter(({ key }) => Boolean(technique.parameters?.[key]));
  const allSources = [technique.source, ...foods.map((f) => f.source)];

  return (
    <div className="editorial section">
      <div className="technique-header">
        <div className="technique-header-copy">
          <p className="kicker">{locCategory}</p>
          <h1 className="page-title">{technique.name}</h1>
          <p className="dek"><GlossaryText text={technique.description} /></p>
          <div style={{ margin: "12px 0" }}>
            <PrintBriefButton label={t(locale, "technique.printBrief")} />
          </div>
          {technique.mechanism ? (
            <p className="technique-mechanism-note" style={{ maxWidth: "68ch", marginBottom: 0, color: "var(--ink-2)", fontSize: 14.5 }}>
              <strong style={{ color: "var(--ink)" }}>{t(locale, "technique.mechanismLabel")}</strong> <GlossaryText text={technique.mechanism} />
            </p>
          ) : null}
        </div>
        {techniqueArtUrl ? (
          <figure
            className="technique-diagram-badge"
            aria-label={`Botanical illustration for ${technique.name}`}
          >
            <img
              src={techniqueArtUrl}
              alt={`Editorial botanical illustration of ${technique.name}`}
              width={140}
              height={140}
              loading="lazy"
              decoding="async"
              className="technique-diagram-img"
            />
          </figure>
        ) : null}
      </div>

      {/* Operational Parameters Grid */}
      {populatedParams.length > 0 ? (
        <section className="card" style={{ marginTop: 28, padding: "20px 22px" }}>
          <p className="kicker" style={{ marginTop: 0 }}>{t(locale, "technique.parametersKicker")}</p>
          <div className="params-grid">
            {populatedParams.map(({ key, label }) => (
              <div key={key} className="param-box">
                <div style={{ fontSize: 12, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                  {t(locale, `technique.param.${key}`, {}, label)}
                </div>
                <div style={{ fontSize: 15, fontWeight: 500, color: "var(--ink)" }}>
                  {technique.parameters?.[key]}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Key Compounds Generated / Extracted */}
      {relatedCompounds && relatedCompounds.length > 0 ? (
        <section style={{ marginTop: 32 }}>
          <p className="kicker">{t(locale, "technique.keyMoleculesKicker")}</p>
          <h2 style={{ marginTop: 4 }}>{t(locale, "technique.compoundsFormedHeading")}</h2>
          <div className="filters">
            {relatedCompounds.map((c) => {
              const lc = localizeCompound(c, locale);
              const gloss = (lc.sensoryTags?.length ? lc.sensoryTags : lc.sensoryDescriptors ?? [])
                .slice(0, 2)
                .join(", ");
              return (
                <Link key={c.id} href={localePath(locale, `/compounds/${c.id}`)} className="pill compound-gloss-pill">
                  <span>{localizeCompound(c, locale).name}</span>
                  {gloss ? <span className="pill-gloss">· {gloss}</span> : null}
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      <p style={{ marginTop: 24 }}>
        <Link href={localePath(locale, `/search?relatedType=technique&relatedId=${technique.id}`)}>{t(locale, "technique.searchLinked")}</Link>
      </p>

      <section style={{ marginTop: 40 }}>
        <h2>{t(locale, "technique.linkedFoodsHeading")}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>{t(locale, "technique.colFood")}</th><th>{t(locale, "technique.colTransformation")}</th></tr></thead>
            <tbody>
              {foods.map((row) => (
                <tr key={row.foodId}>
                  <td><Link href={localePath(locale, `/foods/${row.foodId}`)}>{row.food ? localizeFood(row.food, locale).name : ""}</Link></td>
                  <td><GlossaryText text={localizedFoodTechniqueEffect(row.foodId, rawTech.id, row.effect, locale)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <CustomFields fields={customFields} />
      <SourcesFooter sources={allSources} locale={locale} />
    </div>
  );
}
