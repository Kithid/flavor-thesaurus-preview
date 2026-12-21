import type { Metadata } from "next";
import Link from "next/link";
import { buildHreflangAlternates, localePath, normalizeLocale } from "@/lib/i18n";
import { localizeCompound, localizeFood, localizeNote, localizedProminence, localizedFoodCompoundNote, t } from "@/lib/localeOverlay";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { GlossaryText } from "@/components/GlossaryText";
import { SourcesFooter } from "@/components/SourcesFooter";
import { SensoryFalloffChart } from "@/components/viz/SensoryFalloffChart";
import { TongueReceptorChart } from "@/components/viz/TongueReceptorChart";
import { getCompoundInlineSvg } from "@/lib/artSvgs.server";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { computeCompoundReceptorProfile } from "@/lib/receptors";
import { FAMILIES, type FamilyId } from "@/lib/families";
import { getCompoundDetail, listCompounds } from "@/lib/queries";

export const dynamic = "force-static";

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getCompoundDetail(id);
  if (!detail) return {};
  return {
    title: localizeCompound(detail.compound, locale).name,
    alternates: buildHreflangAlternates(locale, `/compounds/${id}`),
  };
}

export function generateStaticParams() {
  return listCompounds().map((item) => ({ id: item.id }));
}

export default async function CompoundDetailPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getCompoundDetail(id);
  if (!detail) notFound();
  const { compound: rawCompound, foods, notes, dominantFamily, customFields } = detail;
  const compound = localizeCompound(rawCompound, locale);
  const receptorProfile = computeCompoundReceptorProfile(compound);
  const accentColor = dominantFamily && dominantFamily in FAMILIES ? FAMILIES[dominantFamily as FamilyId].primary : undefined;
  const pubchem = compound.pubchemCid
    ? `https://pubchem.ncbi.nlm.nih.gov/compound/${compound.pubchemCid}`
    : compound.source.url;

  const moleculeSvg = getCompoundInlineSvg(compound.id);
  const hasExtractionCard = Boolean(compound.solubility || compound.volatility || compound.odorThreshold);
  const allSources = [
    compound.source,
    ...notes.map((n) => n.source),
    ...foods.map((f) => f.source),
    ...(compound.persistenceCurve?.source ? [{ name: compound.persistenceCurve.source, url: "" }] : []),
    ...receptorProfile.activations.filter((a) => a.source).map((a) => ({ name: a.source!, url: "" })),
  ];

  return (
    <div className="editorial section">
      <div className="compound-header">
        <div className="compound-header-copy">
          <p className="kicker">{t(locale, "compound.kickerPrefix")} · <GlossaryText text={compound.chemicalClass} /></p>
          <h1 className="page-title">{compound.name}</h1>
          <p className="dek">
            {t(locale, "compound.smellsLike", { descriptors: (compound.sensoryTags?.length ? compound.sensoryTags : compound.sensoryDescriptors).slice(0, 4).join(", ") })}
          </p>

          {compound.sensoryTags && compound.sensoryTags.length > 0 ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "12px 0 16px" }}>
              {compound.sensoryTags.map((tag) => (
                <span key={tag} className="pill" style={{ cursor: "default" }}>{tag}</span>
              ))}
            </div>
          ) : null}

          <div className="meta-row">
            <FamilyChip familyId={dominantFamily} locale={locale} />
            <span className="chip chip-mono"><Formula value={compound.formula} /></span>
            <span className="chip chip-mono cas">{compound.casNumber}</span>
            {compound.pubchemCid ? <span className="chip chip-mono">CID {compound.pubchemCid}</span> : null}
            <PrintBriefButton label={t(locale, "print.sheet")} />
          </div>
        </div>
        {moleculeSvg ? (
          <figure className="molecule-plate card" aria-label={`2D skeletal structure of ${compound.name}`}>
            <div className="molecule-plate-svg" dangerouslySetInnerHTML={{ __html: moleculeSvg }} />
            <figcaption className="molecule-plate-caption">
              <Formula value={compound.formula} /> · {t(locale, "compound.skeletalCaption")}
            </figcaption>
          </figure>
        ) : null}
      </div>
      <p>
        <a href={pubchem} target="_blank" rel="noreferrer">{t(locale, "compound.openPubchem")}</a>
        {" · "}
        <Link href={localePath(locale, `/explore/wheel?kind=compound&id=${compound.id}`)}>{t(locale, "food.flavorWheelBtn")}</Link>
        {" · "}
        <Link href={localePath(locale, `/explore/compare?kind=compound&ids=${compound.id}`)}>{t(locale, "food.compareBtn")}</Link>
        {" · "}
        <Link href={localePath(locale, `/search?relatedType=compound&relatedId=${compound.id}`)}>{t(locale, "compound.findRelated")}</Link>
      </p>

      {/* Extraction & Heat Card */}
      {hasExtractionCard ? (
        <section className="card" style={{ marginTop: 28, padding: "20px 22px" }}>
          <p className="kicker" style={{ marginTop: 0 }}>{t(locale, "compound.extractionHeading")}</p>
          <h2 style={{ margin: "4px 0 16px", fontSize: 24 }}>{t(locale, "compound.extractionSubheading")}</h2>
          <div className="grid-3" style={{ gap: 16 }}>
            {compound.solubility ? (
              <div className="param-box">
                <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>{t(locale, "compound.solubility")}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                  <span className="chip">{t(locale, "compound.solWater")}: <strong>{t(locale, `compound.level.${String(compound.solubility.water)}`, {}, String(compound.solubility.water))}</strong></span>
                  <span className="chip">{t(locale, "compound.solEthanol")}: <strong>{t(locale, `compound.level.${String(compound.solubility.ethanol)}`, {}, String(compound.solubility.ethanol))}</strong></span>
                  <span className="chip">{t(locale, "compound.solFat")}: <strong>{t(locale, `compound.level.${String(compound.solubility.fat)}`, {}, String(compound.solubility.fat))}</strong></span>
                </div>
                {compound.solubility.note ? (
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}><GlossaryText text={compound.solubility.note} /></p>
                ) : null}
              </div>
            ) : null}
            {compound.volatility ? (
              <div className="param-box">
                <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>{t(locale, "compound.volatility")}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                  <span className="chip">{t(locale, "compound.volatilityLevel")}: <strong>{t(locale, `compound.level.${String(compound.volatility.level)}`, {}, String(compound.volatility.level))}</strong></span>
                  {compound.volatility.boilingPointC != null ? (
                    <span className="chip chip-mono">{compound.volatility.boilingPointC} °C</span>
                  ) : null}
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}><GlossaryText text={compound.volatility.heatNote} /></p>
              </div>
            ) : null}
            {compound.odorThreshold ? (() => {
              const isNonVolatileTastant =
                /non-volatile|\bnone\b/i.test(String(compound.volatility?.level ?? "")) ||
                /non-volatile|odorless|tastant|taste compound|taste acid|taste alkaloid|gustatory|rather than an odorant|rather than a volatile/i.test(
                  String(compound.odorThreshold.note ?? ""),
                );
              const potencyKey = String(compound.odorThreshold.potency).toLowerCase();
              const thresholdLabel = ["trace", "low", "moderate", "high"].includes(potencyKey)
                ? t(locale, `compound.threshold.${potencyKey}`)
                : compound.odorThreshold.potency;
              return (
                <div className="param-box">
                  <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>
                    {t(locale, "compound.odorThreshold")}
                  </p>
                  <div style={{ marginBottom: 8 }}>
                    {isNonVolatileTastant ? (
                      <span className="chip"><strong>{t(locale, "compound.nonVolatileTastant")}</strong></span>
                    ) : (
                      <span className="chip">{t(locale, "compound.odorThresholdLabel")}: <strong>{thresholdLabel}</strong></span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}><GlossaryText text={compound.odorThreshold.note} /></p>
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--ink-3)" }}>
                    {isNonVolatileTastant
                      ? t(locale, "compound.tastantCaption")
                      : t(locale, "compound.thresholdCaption")}
                  </p>
                </div>
              );
            })() : null}
          </div>
        </section>
      ) : null}

      <div
        className={compound.persistenceCurve ? "sensory-pair-grid" : "sensory-pair-grid sensory-pair-grid--single"}
      >
        {compound.persistenceCurve ? (
          <SensoryFalloffChart
            curve={compound.persistenceCurve}
            accent={accentColor}
            title={t(locale, "charts.falloffTitle")}
            idSuffix={compound.id}
            locale={locale}
          />
        ) : null}
        <TongueReceptorChart
          profile={receptorProfile}
          mode="compound"
          accent={accentColor}
          standalone={!compound.persistenceCurve}
          idSuffix={compound.id}
          locale={locale}
        />
      </div>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">{t(locale, "compound.flavorNotesHeading")}</p>
        <h2>{t(locale, "compound.howItSmellsHeading")}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>{t(locale, "compound.colNote")}</th><th>{t(locale, "compound.colIntensity")}</th></tr></thead>
            <tbody>
              {notes.map((row) => (
                <tr key={row.flavorNoteId}>
                  <td><Link href={localePath(locale, `/notes/${row.flavorNoteId}`)}>{row.note ? localizeNote(row.note, locale).name : ""}</Link></td>
                  <td><span className={`badge badge-${row.intensity}`}>{localizedProminence(row.intensity, locale)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">{t(locale, "compound.foundInHeading")}</p>
        <h2>{t(locale, "compound.whereItAppearsHeading")}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>{t(locale, "compound.colFood")}</th><th>{t(locale, "food.colProminence")}</th><th>{t(locale, "food.colNotes")}</th></tr></thead>
            <tbody>
              {foods.map((row) => (
                <tr key={row.foodId}>
                  <td><Link href={localePath(locale, `/foods/${row.foodId}`)}>{row.food ? localizeFood(row.food, locale).name : ""}</Link></td>
                  <td><span className={`badge badge-${row.prominence}`}>{localizedProminence(row.prominence, locale)}</span></td>
                  <td><GlossaryText text={localizedFoodCompoundNote(row.foodId, rawCompound.id, row.note, locale)} /></td>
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
