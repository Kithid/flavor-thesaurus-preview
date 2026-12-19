import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { SourceCite } from "@/components/SourceCite";
import { FAMILIES, type FamilyId } from "@/lib/families";
import { getFoodDetail, listFoods } from "@/lib/queries";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return listFoods().map((item) => ({ id: item.id }));
}

export default async function FoodDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getFoodDetail(id);
  if (!detail) notFound();
  const { food, compounds, techniques, pairings, profile, dominantFamily, customFields } = detail;

  return (
    <div className="editorial section">
      <p className="kicker">{food.category} · {food.subcategory}</p>
      <h1 className="page-title">{food.name}</h1>
      <p className="dek">{food.flavorProfile}</p>
      <div className="meta-row">
        <FamilyChip familyId={dominantFamily} />
        <Link className="btn btn-secondary" href={`/explore/wheel?kind=food&id=${food.id}`}>Flavor wheel</Link>
        <Link className="btn btn-secondary" href={`/explore/compare?kind=food&ids=${food.id}`}>Compare</Link>
        <Link className="btn btn-secondary" href={`/explore/network?focusType=food&focusId=${food.id}`}>Network</Link>
      </div>
      <p style={{ maxWidth: "68ch" }}>{food.description}</p>
      <SourceCite source={food.source} />

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Aroma compounds</p>
        <h2>Molecules in the fruit, leaf, or cut</h2>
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
                  <SourceCite source={row.source} />
                </td>
                <td><span className={`badge badge-${row.prominence}`}>{row.prominence}</span></td>
                <td className="mono">{row.compound ? <Formula value={row.compound.formula} /> : null}</td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ marginTop: 48 }}>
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

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Pairings</p>
        <h2>What it likes beside it</h2>
        <div className="grid-2">
          {pairings.map((p) => (
            <article className="card" key={`${p.foodAId}-${p.foodBId}`}>
              <span className={`badge badge-${p.pairingType}`}>{p.pairingType}</span>
              <h3 style={{ margin: "8px 0" }}>
                <Link href={`/foods/${p.other!.id}`}>{p.other!.name}</Link>
              </h3>
              <p>{p.rationale}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {p.sharedCompounds.map((c) =>
                  c ? (
                    <Link key={c.id} href={`/compounds/${c.id}`} className="chip chip-mono">
                      {c.name}
                    </Link>
                  ) : null,
                )}
              </div>
              <SourceCite source={p.source} />
            </article>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Techniques</p>
        <h2>How the kitchen changes it</h2>
        <table className="table">
          <thead>
            <tr><th>Technique</th><th>Effect</th></tr>
          </thead>
          <tbody>
            {techniques.map((row) => (
              <tr key={row.techniqueId}>
                <td><Link href={`/techniques/${row.techniqueId}`}>{row.technique?.name}</Link></td>
                <td>
                  {row.effect}
                  <SourceCite source={row.source} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <CustomFields fields={customFields} />
    </div>
  );
}
