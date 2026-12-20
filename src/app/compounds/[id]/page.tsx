import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { SourcesFooter } from "@/components/SourcesFooter";
import { SensoryFalloffChart } from "@/components/viz/SensoryFalloffChart";
import { TongueReceptorChart } from "@/components/viz/TongueReceptorChart";
import { getCompoundInlineSvg } from "@/lib/artSvgs.server";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { computeCompoundReceptorProfile } from "@/lib/receptors";
import { FAMILIES, type FamilyId } from "@/lib/families";
import { getCompoundDetail, listCompounds } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getCompoundDetail(id);
  return detail ? { title: detail.compound.name } : {};
}

export function generateStaticParams() {
  return listCompounds().map((item) => ({ id: item.id }));
}

export default async function CompoundDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getCompoundDetail(id);
  if (!detail) notFound();
  const { compound, foods, notes, dominantFamily, customFields } = detail;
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
          <p className="kicker">Aroma molecule · {compound.chemicalClass}</p>
          <h1 className="page-title">{compound.name}</h1>
          <p className="dek">
            Smells and tastes like {(compound.sensoryTags?.length ? compound.sensoryTags : compound.sensoryDescriptors).slice(0, 4).join(", ")}.
          </p>

          {compound.sensoryTags && compound.sensoryTags.length > 0 ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "12px 0 16px" }}>
              {compound.sensoryTags.map((tag) => (
                <span key={tag} className="pill" style={{ cursor: "default" }}>{tag}</span>
              ))}
            </div>
          ) : null}

          <div className="meta-row">
            <FamilyChip familyId={dominantFamily} />
            <span className="chip chip-mono"><Formula value={compound.formula} /></span>
            <span className="chip chip-mono cas">{compound.casNumber}</span>
            {compound.pubchemCid ? <span className="chip chip-mono">CID {compound.pubchemCid}</span> : null}
            <PrintBriefButton label="Print Sheet" />
          </div>
        </div>
        {moleculeSvg ? (
          <figure className="molecule-plate card" aria-label={`2D skeletal structure of ${compound.name}`}>
            <div className="molecule-plate-svg" dangerouslySetInnerHTML={{ __html: moleculeSvg }} />
            <figcaption className="molecule-plate-caption">
              <Formula value={compound.formula} /> · 2D skeletal structure
            </figcaption>
          </figure>
        ) : null}
      </div>
      <p>
        <a href={pubchem} target="_blank" rel="noreferrer">Open PubChem record</a>
        {" · "}
        <Link href={`/explore/wheel?kind=compound&id=${compound.id}`}>Flavor wheel</Link>
        {" · "}
        <Link href={`/explore/compare?kind=compound&ids=${compound.id}`}>Compare</Link>
        {" · "}
        <Link href={`/search?relatedType=compound&relatedId=${compound.id}`}>Find related entries</Link>
      </p>

      {/* Extraction & Heat Card */}
      {hasExtractionCard ? (
        <section className="card" style={{ marginTop: 28, padding: "20px 22px" }}>
          <p className="kicker" style={{ marginTop: 0 }}>Extraction &amp; Heat</p>
          <h2 style={{ margin: "4px 0 16px", fontSize: 24 }}>How it behaves in the kitchen &amp; bar</h2>
          <div className="grid-3" style={{ gap: 16 }}>
            {compound.solubility ? (
              <div className="param-box">
                <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>Solubility</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                  <span className="chip">Water: <strong>{String(compound.solubility.water)}</strong></span>
                  <span className="chip">Ethanol: <strong>{String(compound.solubility.ethanol)}</strong></span>
                  <span className="chip">Fat: <strong>{String(compound.solubility.fat)}</strong></span>
                </div>
                {compound.solubility.note ? (
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}>{compound.solubility.note}</p>
                ) : null}
              </div>
            ) : null}
            {compound.volatility ? (
              <div className="param-box">
                <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>Volatility &amp; Boiling Point</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                  <span className="chip">Level: <strong>{compound.volatility.level}</strong></span>
                  {compound.volatility.boilingPointC != null ? (
                    <span className="chip chip-mono">{compound.volatility.boilingPointC} °C</span>
                  ) : null}
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}>{compound.volatility.heatNote}</p>
              </div>
            ) : null}
            {compound.odorThreshold ? (() => {
              const isNonVolatileTastant =
                /non-volatile|\bnone\b/i.test(String(compound.volatility?.level ?? "")) ||
                /non-volatile|odorless|tastant|taste compound|taste acid|taste alkaloid|gustatory|rather than an odorant|rather than a volatile/i.test(
                  String(compound.odorThreshold.note ?? ""),
                );
              const thresholdLabel =
                ({
                  trace: "Trace (extreme potency)",
                  low: "Low (high potency)",
                  moderate: "Moderate (medium potency)",
                  high: "High (subtle potency)",
                } as Record<string, string>)[String(compound.odorThreshold.potency).toLowerCase()] ??
                compound.odorThreshold.potency;
              return (
                <div className="param-box">
                  <p className="kicker" style={{ margin: "0 0 8px", fontSize: 11 }}>
                    {isNonVolatileTastant ? "Palate Perception" : "Odor Threshold / Potency"}
                  </p>
                  <div style={{ marginBottom: 8 }}>
                    {isNonVolatileTastant ? (
                      <span className="chip"><strong>Non-volatile tastant (palate-driven)</strong></span>
                    ) : (
                      <span className="chip">Odor threshold: <strong>{thresholdLabel}</strong></span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}>{compound.odorThreshold.note}</p>
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--ink-3)" }}>
                    {isNonVolatileTastant
                      ? "Perceived on the tongue (taste or trigeminal sensation) rather than through nasal aroma."
                      : "Lower odor threshold = stronger aroma at tiny concentrations."}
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
            title="Sensory falloff · persistence"
            idSuffix={compound.id}
          />
        ) : null}
        <TongueReceptorChart
          profile={receptorProfile}
          mode="compound"
          accent={accentColor}
          standalone={!compound.persistenceCurve}
          idSuffix={compound.id}
        />
      </div>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Flavor notes</p>
        <h2>How it smells and tastes</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Note</th><th>Intensity</th></tr></thead>
            <tbody>
              {notes.map((row) => (
                <tr key={row.flavorNoteId}>
                  <td><Link href={`/notes/${row.flavorNoteId}`}>{row.note?.name}</Link></td>
                  <td><span className={`badge badge-${row.intensity}`}>{row.intensity}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Foods</p>
        <h2>Where it appears</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Food</th><th>Prominence</th><th>Note</th></tr></thead>
            <tbody>
              {foods.map((row) => (
                <tr key={row.foodId}>
                  <td><Link href={`/foods/${row.foodId}`}>{row.food?.name}</Link></td>
                  <td><span className={`badge badge-${row.prominence}`}>{row.prominence}</span></td>
                  <td>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <CustomFields fields={customFields} />
      <SourcesFooter sources={allSources} />
    </div>
  );
}
