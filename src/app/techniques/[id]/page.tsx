import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { SourcesFooter } from "@/components/SourcesFooter";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { getTechniqueArtUrl } from "@/lib/artManifest";
import { getTechniqueDetail, listTechniques } from "@/lib/queries";

export const dynamic = "force-dynamic";

const PARAM_LABELS: Array<{ key: "temp" | "time" | "phOrSalinity" | "solventOrMedium" | "thermalMode"; label: string }> = [
  { key: "temp", label: "Temperature" },
  { key: "time", label: "Time" },
  { key: "phOrSalinity", label: "pH / Salinity" },
  { key: "solventOrMedium", label: "Solvent / Medium" },
  { key: "thermalMode", label: "Thermal Mode" },
];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getTechniqueDetail(id);
  return detail ? { title: detail.technique.name } : {};
}

export function generateStaticParams() {
  return listTechniques().map((item) => ({ id: item.id }));
}

export default async function TechniqueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getTechniqueDetail(id);
  if (!detail) notFound();
  const { technique, foods, relatedCompounds, customFields } = detail;

  const techniqueArtUrl = getTechniqueArtUrl(technique.id);
  const populatedParams = PARAM_LABELS.filter(({ key }) => Boolean(technique.parameters?.[key]));
  const allSources = [technique.source, ...foods.map((f) => f.source)];

  return (
    <div className="editorial section">
      <div className="technique-header">
        <div className="technique-header-copy">
          <p className="kicker">{technique.category}</p>
          <h1 className="page-title">{technique.name}</h1>
          <p className="dek">{technique.description}</p>
          <div style={{ margin: "12px 0" }}>
            <PrintBriefButton label="Print Technique Brief" />
          </div>
          {technique.mechanism ? (
            <p className="technique-mechanism-note" style={{ maxWidth: "68ch", marginBottom: 0, color: "var(--ink-2)", fontSize: 14.5 }}>
              <strong style={{ color: "var(--ink)" }}>How the chemistry works:</strong> {technique.mechanism}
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
          <p className="kicker" style={{ marginTop: 0 }}>Operational parameters</p>
          <div className="params-grid">
            {populatedParams.map(({ key, label }) => (
              <div key={key} className="param-box">
                <div style={{ fontSize: 12, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                  {label}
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
          <p className="kicker">Key molecules</p>
          <h2 style={{ marginTop: 4 }}>Compounds formed or extracted</h2>
          <div className="filters">
            {relatedCompounds.map((c) => {
              const gloss = (c.sensoryTags?.length ? c.sensoryTags : c.sensoryDescriptors ?? [])
                .slice(0, 2)
                .join(", ");
              return (
                <Link key={c.id} href={`/compounds/${c.id}`} className="pill compound-gloss-pill">
                  <span>{c.name}</span>
                  {gloss ? <span className="pill-gloss">· {gloss}</span> : null}
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      <p style={{ marginTop: 24 }}>
        <Link href={`/search?relatedType=technique&relatedId=${technique.id}`}>Foods transformed by this technique →</Link>
      </p>

      <section style={{ marginTop: 40 }}>
        <h2>Linked foods</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Food</th><th>Transformation</th></tr></thead>
            <tbody>
              {foods.map((row) => (
                <tr key={row.foodId}>
                  <td><Link href={`/foods/${row.foodId}`}>{row.food?.name}</Link></td>
                  <td>{row.effect}</td>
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
