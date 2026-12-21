import type { Metadata } from "next";
import Link from "next/link";
import { buildHreflangAlternates, localePath, normalizeLocale } from "@/lib/i18n";
import { localizeAvoidPairing, localizeCompound, localizeFood, localizeTechnique, localizedCompoundSectionHeading, localizedFoodCategory, localizedFoodSubcategory, localizedPairingTier, localizedPairingType, localizedProminence, localizedFoodCompoundNote, localizedFoodTechniqueEffect, localizedPairingRationale, t } from "@/lib/localeOverlay";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { HospitalityBadges } from "@/components/HospitalityBadges";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { SourcesFooter } from "@/components/SourcesFooter";
import { SensoryFalloffChart } from "@/components/viz/SensoryFalloffChart";
import { TongueReceptorChart } from "@/components/viz/TongueReceptorChart";
import { getFoodArt } from "@/lib/artManifest";
import { computeFoodReceptorProfile } from "@/lib/receptors";
import { FAMILIES, type FamilyId } from "@/lib/families";
import { getFoodDetail, listFoods } from "@/lib/queries";
import { compoundSectionHeading } from "@/lib/searchUtils";

export const dynamic = "force-static";

const BASIC_TASTE_META = [
  { key: "sweet", labelKey: "food.tasteSweet", color: "#DB8A4E" },
  { key: "sour", labelKey: "food.tasteSour", color: "#E0B12E" },
  { key: "salty", labelKey: "food.tasteSalty", color: "#6E8EA8" },
  { key: "bitter", labelKey: "food.tasteBitter", color: "#6B4E3D" },
  { key: "umami", labelKey: "food.tasteUmami", color: "#4F7F7A" },
  { key: "pungent", labelKey: "food.tastePungent", color: "#C2452D" },
] as const;

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getFoodDetail(id);
  if (!detail) return {};
  const locFood = localizeFood(detail.food, locale);
  return {
    title: locFood.name,
    alternates: buildHreflangAlternates(locale, `/foods/${id}`),
  };
}

export function generateStaticParams() {
  return listFoods().map((item) => ({ id: item.id }));
}

export default async function FoodDetailPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getFoodDetail(id);
  if (!detail) notFound();
  const { food: rawFood, compounds, techniques, pairings, avoidPairings: rawAvoid = [], profile, dominantFamily, customFields } = detail;
  const food = localizeFood(rawFood, locale);
  const avoidPairings = rawAvoid.map((ap) => ({ ...localizeAvoidPairing(ap, locale), other: ap.other ? localizeFood(ap.other, locale) : ap.other }));
  const locCategory = localizedFoodCategory(rawFood.category, locale);
  const locSubcategory = localizedFoodSubcategory(rawFood.subcategory, locale);
  const receptorProfile = computeFoodReceptorProfile(food, compounds.map((row) => (row.compound ? { ...row, compound: localizeCompound(row.compound, locale) } : row)));
  const isBeverage = Boolean(food.beverageStructure);
  const accentColor = dominantFamily && dominantFamily in FAMILIES ? FAMILIES[dominantFamily as FamilyId].primary : undefined;

  const foodArt = getFoodArt(food.id, food.category);

  const allSources = [
    food.source,
    ...compounds.map((c) => c.source),
    ...pairings.map((p) => p.source),
    ...techniques.map((t) => t.source),
    ...(food.persistenceCurve?.source ? [{ name: food.persistenceCurve.source, url: "" }] : []),
    ...receptorProfile.activations.filter((a) => a.source).map((a) => ({ name: a.source!, url: "" })),
  ];

  const heading = localizedCompoundSectionHeading(compoundSectionHeading(food.category, food.subcategory), locale);

  return (
    <div className="editorial section entry-dossier">
      <div className="dossier-header">
        <div className="dossier-header-copy">
          <p className="kicker">{locCategory} · {locSubcategory}</p>
          <h1 className="page-title">{food.name}</h1>
          <p className="dek">{food.flavorProfile}</p>
          <div className="meta-row">
            <FamilyChip familyId={dominantFamily} locale={locale} />
            <Link className="btn btn-secondary no-print" href={localePath(locale, `/explore/wheel?kind=food&id=${food.id}`)}>{t(locale, "food.flavorWheelBtn")}</Link>
            <Link className="btn btn-secondary no-print" href={localePath(locale, `/explore/compare?foods=${food.id}`)}>{t(locale, "food.compareBtn")}</Link>
            <Link className="btn btn-secondary no-print" href={localePath(locale, `/explore/network?focusType=food&focusId=${food.id}`)}>{t(locale, "food.networkBtn")}</Link>
            <PrintBriefButton />
          </div>
          <p className="print-hide-brief" style={{ maxWidth: "68ch", marginBottom: 0 }}>{food.description}</p>
        </div>

        {foodArt ? (
          <figure
            className="dossier-spot-art print-hide-brief"
            aria-label={
              foodArt.kind === "webp"
                ? `Botanical illustration of ${food.name}`
                : `Botanical illustration for ${food.category}`
            }
          >
            <img
              src={foodArt.src}
              alt={
                foodArt.kind === "webp"
                  ? `Editorial botanical illustration of ${food.name}`
                  : `Editorial botanical illustration for ${food.category}`
              }
              width={220}
              height={220}
              loading="lazy"
              decoding="async"
              className="dossier-spot-img"
            />
            {foodArt.kind === "category-webp" ? (
              <figcaption className="dossier-spot-caption">
                {t(locale, "food.categoryIllustration")}
              </figcaption>
            ) : null}
          </figure>
        ) : null}
      </div>

      {/* Structure & Hospitality Badges strip */}
      <HospitalityBadges
        beverageStructure={food.beverageStructure}
        culinaryStructure={food.culinaryStructure}
        hospitalityMeta={food.hospitalityMeta}
        category={food.category}
        subcategory={food.subcategory}
        name={food.name}
        locale={locale}
      />

      <nav className="jump-pills no-print" aria-label={t(locale, "food.jumpToSection")}>
        <a className="pill" href="#pairings">{t(locale, "food.jumpPairings", { count: pairings.length })}</a>
        {avoidPairings.length > 0 ? (
          <a className="pill pill-clash" href="#avoid-pairings">{t(locale, "food.jumpClashes", { count: avoidPairings.length })}</a>
        ) : null}
        {food.persistenceCurve ? <a className="pill" href="#sensory-falloff">{t(locale, "food.jumpFalloff")}</a> : null}
        <a className="pill" href="#flavor-families">{t(locale, "food.jumpProfile")}</a>
        <a className="pill" href="#aroma-compounds">{t(locale, "food.jumpCompounds")}</a>
        <a className="pill" href="#oral-receptors">{t(locale, "food.jumpReceptors")}</a>
        <a className="pill" href="#sources">{t(locale, "food.jumpSources")}</a>
      </nav>

      {/* Basic Tastes strip */}
      {food.basicTastes ? (
        <section className="card print-hide-brief" style={{ marginTop: 24, padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 12 }}>
            <p className="kicker" style={{ margin: 0 }}>{t(locale, "food.basicTastes")}</p>
            <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{t(locale, "food.palateBalance")}</span>
          </div>
          <div className="basic-tastes-grid">
            {BASIC_TASTE_META.map(({ key, labelKey, color }) => {
              const val = Math.max(0, Math.min(100, Math.round(Number(food.basicTastes?.[key] ?? 0))));
              return (
                <div key={key} className="basic-taste-item" style={{ opacity: val > 0 ? 1 : 0.45 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ fontWeight: val >= 40 ? 600 : 400 }}>{t(locale, labelKey)}</span>
                    <span className="tnum" style={{ color: "var(--ink-2)" }}>{val}</span>
                  </div>
                  <div style={{ height: 6, background: "var(--paper-sunk)", borderRadius: 99, marginTop: 5 }}>
                    <div style={{ width: `${val}%`, height: "100%", background: color, borderRadius: 99 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Dosage guidance (kitchen or mixing) + Substitutions */}
      {(food.dosageGuidance || (food.substitutions && food.substitutions.length > 0)) ? (
        <section className="grid-2 brief-guidance-grid" style={{ marginTop: 20, gap: 16 }}>
          {food.dosageGuidance ? (
            <div className="card culinary-callout" style={{ padding: "18px 20px" }}>
              <p className="kicker" style={{ marginTop: 0 }}>{isBeverage ? t(locale, "food.dosageMixing") : t(locale, "food.dosageKitchen")}</p>
              <p style={{ margin: 0, color: "var(--ink)" }}>{food.dosageGuidance}</p>
            </div>
          ) : null}
          {food.substitutions && food.substitutions.length > 0 ? (
            <div className="card" style={{ padding: "18px 20px" }}>
              <p className="kicker" style={{ marginTop: 0 }}>{t(locale, "food.substitutions")}</p>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
                {food.substitutions.map((s, idx) => (
                  <li key={idx} style={{ fontSize: 14.5 }}>
                    {s.foodId ? (
                      <Link href={localePath(locale, `/foods/${s.foodId}`)} style={{ fontWeight: 600 }}>{s.substitute}</Link>
                    ) : (
                      <strong>{s.substitute}</strong>
                    )}
                    <span style={{ color: "var(--ink-2)" }}> — {s.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* PRO HIERARCHY: Pairings ABOVE Sensory Falloff & Oral Receptors */}
      <section id="pairings" className="jump-target" style={{ marginTop: 40 }}>
        <p className="kicker">{t(locale, "food.pairingsKicker")}</p>
        <h2>{t(locale, "food.pairingsHeading")}</h2>
        <p className="pairing-micro-legend print-hide-brief">
          <strong>{t(locale, "food.pairingLegendHarmonic")}</strong>: {t(locale, "food.pairingLegendHarmonicDesc")} · <strong>{t(locale, "food.pairingLegendContrasting")}</strong>: {t(locale, "food.pairingLegendContrastingDesc")} · <strong>{t(locale, "food.pairingLegendBridge")}</strong>: {t(locale, "food.pairingLegendBridgeDesc")}
        </p>
        {pairings.length === 0 ? (
          <p style={{ color: "var(--ink-3)" }}>{t(locale, "food.noPairingsPrefix")} <Link href={localePath(locale, `/explore/matrix?ids=${food.id}`)}>{t(locale, "food.noPairingsLink")}</Link> {t(locale, "food.noPairingsSuffix")}</p>
        ) : (
          <div className="grid-2 brief-pairings-grid">
            {pairings.map((p, idx) => (
              <article className={`card brief-pairing-card${idx >= 6 ? " print-hide-brief" : ""}`} key={`${p.foodAId}-${p.foodBId}`}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className={`badge badge-${p.pairingType}`}>{localizedPairingType(p.pairingType, locale)}</span>
                  {p.tier && p.tier.toLowerCase() !== String(p.pairingType).toLowerCase() ? (
                    <span className={`badge badge-tier-${p.tier}`}>
                      {localizedPairingTier(p.tier, locale)}
                    </span>
                  ) : null}
                  {typeof p.affinityScore === "number" ? (
                    <span className="tnum" style={{ marginLeft: "auto", fontSize: 12.5, color: "var(--ink-3)" }}>
                      {t(locale, "pairing.affinity", { score: Math.round(p.affinityScore) })}
                    </span>
                  ) : null}
                </div>
                <h3 style={{ margin: "8px 0" }}>
                  <Link href={localePath(locale, `/foods/${p.other!.id}`)}>{localizeFood(p.other!, locale).name}</Link>
                </h3>
                <p>{localizedPairingRationale(p.foodAId, p.foodBId, p.rationale, locale)}</p>
                <div className="pairing-shared-chips" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {p.sharedCompounds.map((c) =>
                    c ? (
                      <Link key={c.id} href={localePath(locale, `/compounds/${c.id}`)} className="chip chip-mono">
                        {localizeCompound(c, locale).name}
                      </Link>
                    ) : null,
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Avoid / Structural Clashes block */}
      {avoidPairings.length > 0 ? (
        <section id="avoid-pairings" className="jump-target" style={{ marginTop: 36 }}>
          <p className="kicker" style={{ color: "#9E1F1A" }}>{t(locale, "food.clashesBadgeKicker")}</p>
          <h2 style={{ marginTop: 4 }}>{t(locale, "food.clashesBlockHeading")}</h2>
          <div className="grid-2">
            {avoidPairings.map((ap) => (
              <article className="card clash-card" key={`${ap.foodAId}-${ap.foodBId}`}>
                <div className="clash-callout-head">
                  <span className="clash-badge">{t(locale, "pairing.badgeAvoid")}</span>
                  {ap.clashType ? <span className="clash-type">{ap.clashType}</span> : null}
                  {ap.severity ? <span className="clash-sev">{ap.severity === "strong-clash" ? t(locale, "food.severityStrongClash") : ap.severity === "caution" ? t(locale, "food.severityCaution") : ap.severity}</span> : null}
                </div>
                <h3 style={{ margin: "8px 0 6px" }}>
                  <Link href={localePath(locale, `/foods/${ap.other!.id}`)}>{ap.other!.name}</Link>
                </h3>
                <p style={{ margin: 0, fontSize: 14.5, color: "var(--ink)" }}>
                  {ap.reason || ap.rationale || ap.mechanism}
                </p>
                {ap.mitigation ? (
                  <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "var(--ink-2)" }}>
                    <strong>{t(locale, "pairing.mitigation")}</strong> {ap.mitigation}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Sensory Falloff Chart */}
      {food.persistenceCurve ? (
        <div
          id="sensory-falloff"
          className="jump-target sensory-pair-grid sensory-pair-grid--single print-hide-brief"
          style={{ marginTop: 44 }}
        >
          <SensoryFalloffChart
            curve={food.persistenceCurve}
            accent={accentColor}
            title={t(locale, "food.falloffCardTitle")}
            idSuffix={food.id}
            locale={locale}
          />
        </div>
      ) : null}

      <section id="flavor-families" className="jump-target print-hide-brief" style={{ marginTop: 48 }}>
        <p className="kicker">{t(locale, "food.profileKicker")}</p>
        <h2>{t(locale, "food.profileHeading")}</h2>
        <p className="score-caption">{t(locale, "food.scoreCaption")}</p>
        <div style={{ display: "grid", gap: 8 }}>
          {profile.filter((f) => f.score > 0).sort((a, b) => b.score - a.score).map((f) => (
            <div key={f.familyId} style={{ display: "grid", gridTemplateColumns: "180px 1fr 48px", gap: 12, alignItems: "center" }}>
              <FamilyChip familyId={f.familyId} locale={locale} />
              <div style={{ height: 8, background: "var(--paper-sunk)", borderRadius: 99 }}>
                <div
                  style={{
                    width: `${Math.round(f.score * 100)}%`,
                    height: "100%",
                    background: f.familyId in FAMILIES ? FAMILIES[f.familyId as FamilyId].primary : "var(--accent)",
                    borderRadius: 99,
                  }}
                />
              </div>
              <span className="tnum">{Math.round(f.score * 100)}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="aroma-compounds" className="jump-target print-hide-brief" style={{ marginTop: 48 }}>
        <p className="kicker">{t(locale, "food.moleculesKicker")}</p>
        <h2>{heading}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t(locale, "food.colCompound")}</th>
                <th>{t(locale, "food.colProminence")}</th>
                <th>{t(locale, "food.colFormula")}</th>
                <th>{t(locale, "food.colNotes")}</th>
              </tr>
            </thead>
            <tbody>
              {compounds.map((row) => (
                <tr key={row.compoundId}>
                  <td>
                    <Link href={localePath(locale, `/compounds/${row.compoundId}`)}>{row.compound ? localizeCompound(row.compound, locale).name : ""}</Link>
                  </td>
                  <td><span className={`badge badge-${row.prominence}`}>{localizedProminence(row.prominence, locale)}</span></td>
                  <td className="mono">{row.compound ? <Formula value={row.compound.formula} /> : null}</td>
                  <td>{localizedFoodCompoundNote(rawFood.id, row.compoundId, row.note, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="oral-receptors" className="jump-target print-hide-brief" style={{ marginTop: 48 }}>
        <TongueReceptorChart
          profile={receptorProfile}
          mode="entry"
          accent={accentColor}
          standalone
          idSuffix={food.id}
          locale={locale}
        />
      </section>

      <section className="print-hide-brief" style={{ marginTop: 48 }}>
        <p className="kicker">{t(locale, "food.techniquesKicker")}</p>
        <h2>{isBeverage ? t(locale, "food.techniquesHeadingDrink") : t(locale, "food.techniquesHeadingFood")}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr><th>{t(locale, "food.colTechnique")}</th><th>{t(locale, "food.colEffect")}</th></tr>
            </thead>
            <tbody>
              {techniques.map((row) => (
                <tr key={row.techniqueId}>
                  <td><Link href={localePath(locale, `/techniques/${row.techniqueId}`)}>{row.technique ? localizeTechnique(row.technique, locale).name : ""}</Link></td>
                  <td>{localizedFoodTechniqueEffect(rawFood.id, row.techniqueId, row.effect, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <CustomFields fields={customFields} />
      <div id="sources" className="jump-target print-hide-brief">
        <SourcesFooter sources={allSources} locale={locale} />
      </div>
    </div>
  );
}
