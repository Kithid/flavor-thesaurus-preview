import Link from "next/link";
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

export const dynamic = "force-dynamic";

const BASIC_TASTE_META = [
  { key: "sweet", label: "Sweet", color: "#DB8A4E" },
  { key: "sour", label: "Sour", color: "#E0B12E" },
  { key: "salty", label: "Salty", color: "#6E8EA8" },
  { key: "bitter", label: "Bitter", color: "#6B4E3D" },
  { key: "umami", label: "Umami", color: "#4F7F7A" },
  { key: "pungent", label: "Pungent", color: "#C2452D" },
] as const;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getFoodDetail(id);
  return detail ? { title: detail.food.name } : {};
}

export function generateStaticParams() {
  return listFoods().map((item) => ({ id: item.id }));
}

export default async function FoodDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getFoodDetail(id);
  if (!detail) notFound();
  const { food, compounds, techniques, pairings, avoidPairings = [], profile, dominantFamily, customFields } = detail;
  const receptorProfile = computeFoodReceptorProfile(food, compounds);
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

  const heading = compoundSectionHeading(food.category, food.subcategory);

  return (
    <div className="editorial section entry-dossier">
      <div className="dossier-header">
        <div className="dossier-header-copy">
          <p className="kicker">{food.category} · {food.subcategory}</p>
          <h1 className="page-title">{food.name}</h1>
          <p className="dek">{food.flavorProfile}</p>
          <div className="meta-row">
            <FamilyChip familyId={dominantFamily} />
            <Link className="btn btn-secondary no-print" href={`/explore/wheel?kind=food&id=${food.id}`}>Flavor wheel</Link>
            <Link className="btn btn-secondary no-print" href={`/explore/compare?foods=${food.id}`}>Compare</Link>
            <Link className="btn btn-secondary no-print" href={`/explore/network?focusType=food&focusId=${food.id}`}>Network</Link>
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
      />

      <nav className="jump-pills no-print" aria-label="Jump to section">
        <a className="pill" href="#pairings">Pairings ({pairings.length})</a>
        {avoidPairings.length > 0 ? (
          <a className="pill pill-clash" href="#avoid-pairings">Clashes ({avoidPairings.length})</a>
        ) : null}
        {food.persistenceCurve ? <a className="pill" href="#sensory-falloff">Sensory falloff</a> : null}
        <a className="pill" href="#flavor-families">Flavor profile</a>
        <a className="pill" href="#aroma-compounds">Aroma molecules</a>
        <a className="pill" href="#oral-receptors">Oral receptors</a>
        <a className="pill" href="#sources">Sources</a>
      </nav>

      {/* Basic Tastes strip */}
      {food.basicTastes ? (
        <section className="card print-hide-brief" style={{ marginTop: 24, padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 12 }}>
            <p className="kicker" style={{ margin: 0 }}>Basic tastes</p>
            <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>Palate balance (0–100)</span>
          </div>
          <div className="basic-tastes-grid">
            {BASIC_TASTE_META.map(({ key, label, color }) => {
              const val = Math.max(0, Math.min(100, Math.round(Number(food.basicTastes?.[key] ?? 0))));
              return (
                <div key={key} className="basic-taste-item" style={{ opacity: val > 0 ? 1 : 0.45 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ fontWeight: val >= 40 ? 600 : 400 }}>{label}</span>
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
              <p className="kicker" style={{ marginTop: 0 }}>{isBeverage ? "Dosage & mixing guidance" : "Dosage & kitchen guidance"}</p>
              <p style={{ margin: 0, color: "var(--ink)" }}>{food.dosageGuidance}</p>
            </div>
          ) : null}
          {food.substitutions && food.substitutions.length > 0 ? (
            <div className="card" style={{ padding: "18px 20px" }}>
              <p className="kicker" style={{ marginTop: 0 }}>Substitutions</p>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
                {food.substitutions.map((s, idx) => (
                  <li key={idx} style={{ fontSize: 14.5 }}>
                    {s.foodId ? (
                      <Link href={`/foods/${s.foodId}`} style={{ fontWeight: 600 }}>{s.substitute}</Link>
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
        <p className="kicker">Pairings</p>
        <h2>What it likes beside it</h2>
        <p className="pairing-micro-legend print-hide-brief">
          <strong>Harmonic</strong>: shared aromas that reinforce · <strong>Contrasting</strong>: opposing tastes or notes that balance · <strong>Bridge</strong>: links two distinct ingredients
        </p>
        {pairings.length === 0 ? (
          <p style={{ color: "var(--ink-3)" }}>No curated pairings logged yet—open <Link href={`/explore/matrix?ids=${food.id}`}>Pairing Matrix</Link> to inspect molecular overlaps.</p>
        ) : (
          <div className="grid-2 brief-pairings-grid">
            {pairings.map((p, idx) => (
              <article className={`card brief-pairing-card${idx >= 6 ? " print-hide-brief" : ""}`} key={`${p.foodAId}-${p.foodBId}`}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className={`badge badge-${p.pairingType}`}>{p.pairingType}</span>
                  {p.tier && p.tier.toLowerCase() !== String(p.pairingType).toLowerCase() ? (
                    <span className={`badge badge-tier-${p.tier}`}>
                      {p.tier.charAt(0).toUpperCase() + p.tier.slice(1)}
                    </span>
                  ) : null}
                  {typeof p.affinityScore === "number" ? (
                    <span className="tnum" style={{ marginLeft: "auto", fontSize: 12.5, color: "var(--ink-3)" }}>
                      Affinity {Math.round(p.affinityScore)}/100
                    </span>
                  ) : null}
                </div>
                <h3 style={{ margin: "8px 0" }}>
                  <Link href={`/foods/${p.other!.id}`}>{p.other!.name}</Link>
                </h3>
                <p>{p.rationale}</p>
                <div className="pairing-shared-chips" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {p.sharedCompounds.map((c) =>
                    c ? (
                      <Link key={c.id} href={`/compounds/${c.id}`} className="chip chip-mono">
                        {c.name}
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
          <p className="kicker" style={{ color: "#9E1F1A" }}>Structural warnings</p>
          <h2 style={{ marginTop: 4 }}>Avoid / Structural Clashes</h2>
          <div className="grid-2">
            {avoidPairings.map((ap) => (
              <article className="card clash-card" key={`${ap.foodAId}-${ap.foodBId}`}>
                <div className="clash-callout-head">
                  <span className="clash-badge">! AVOID</span>
                  {ap.clashType ? <span className="clash-type">{ap.clashType}</span> : null}
                  {ap.severity ? <span className="clash-sev">{ap.severity}</span> : null}
                </div>
                <h3 style={{ margin: "8px 0 6px" }}>
                  <Link href={`/foods/${ap.other!.id}`}>{ap.other!.name}</Link>
                </h3>
                <p style={{ margin: 0, fontSize: 14.5, color: "var(--ink)" }}>
                  {ap.reason || ap.rationale || ap.mechanism}
                </p>
                {ap.mitigation ? (
                  <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "var(--ink-2)" }}>
                    <strong>Mitigation:</strong> {ap.mitigation}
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
            title="Sensory falloff · finish"
            idSuffix={food.id}
          />
        </div>
      ) : null}

      <section id="flavor-families" className="jump-target print-hide-brief" style={{ marginTop: 48 }}>
        <p className="kicker">Sensory signature</p>
        <h2>Flavor families</h2>
        <p className="score-caption">Scores are a relative qualitative index from 0 to 100, not a concentration or ppm measurement.</p>
        <div style={{ display: "grid", gap: 8 }}>
          {profile.filter((f) => f.score > 0).sort((a, b) => b.score - a.score).map((f) => (
            <div key={f.familyId} style={{ display: "grid", gridTemplateColumns: "180px 1fr 48px", gap: 12, alignItems: "center" }}>
              <FamilyChip familyId={f.familyId} />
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
        <p className="kicker">Aroma compounds</p>
        <h2>{heading}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Compound</th>
                <th>Prominence</th>
                <th>Formula</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {compounds.map((row) => (
                <tr key={row.compoundId}>
                  <td>
                    <Link href={`/compounds/${row.compoundId}`}>{row.compound?.name}</Link>
                  </td>
                  <td><span className={`badge badge-${row.prominence}`}>{row.prominence}</span></td>
                  <td className="mono">{row.compound ? <Formula value={row.compound.formula} /> : null}</td>
                  <td>{row.note}</td>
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
        />
      </section>

      <section className="print-hide-brief" style={{ marginTop: 48 }}>
        <p className="kicker">Techniques</p>
        <h2>{isBeverage ? "How technique changes it" : "How the kitchen changes it"}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr><th>Technique</th><th>Effect</th></tr>
            </thead>
            <tbody>
              {techniques.map((row) => (
                <tr key={row.techniqueId}>
                  <td><Link href={`/techniques/${row.techniqueId}`}>{row.technique?.name}</Link></td>
                  <td>{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <CustomFields fields={customFields} />
      <div id="sources" className="jump-target print-hide-brief">
        <SourcesFooter sources={allSources} />
      </div>
    </div>
  );
}
