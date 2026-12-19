import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { SourceCite } from "@/components/SourceCite";
import { getCompoundDetail, listCompounds } from "@/lib/queries";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return listCompounds().map((item) => ({ id: item.id }));
}

export default async function CompoundDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getCompoundDetail(id);
  if (!detail) notFound();
  const { compound, foods, notes, dominantFamily, customFields } = detail;
  const pubchem = compound.pubchemCid
    ? `https://pubchem.ncbi.nlm.nih.gov/compound/${compound.pubchemCid}`
    : compound.source.url;

  return (
    <div className="editorial section">
      <p className="kicker">{compound.chemicalClass}</p>
      <h1 className="page-title">{compound.name}</h1>
      <p className="dek">{compound.sensoryDescriptors.join(" · ")}</p>
      <div className="meta-row">
        <FamilyChip familyId={dominantFamily} />
        <span className="chip chip-mono"><Formula value={compound.formula} /></span>
        <span className="chip chip-mono cas">{compound.casNumber}</span>
        {compound.pubchemCid ? <span className="chip chip-mono">CID {compound.pubchemCid}</span> : null}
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
      <SourceCite source={compound.source} />

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Flavor notes</p>
        <h2>How it smells and tastes</h2>
        <table className="table">
          <thead><tr><th>Note</th><th>Intensity</th></tr></thead>
          <tbody>
            {notes.map((row) => (
              <tr key={row.flavorNoteId}>
                <td>
                  <Link href={`/notes/${row.flavorNoteId}`}>{row.note?.name}</Link>
                  <SourceCite source={row.source} />
                </td>
                <td><span className={`badge badge-${row.intensity}`}>{row.intensity}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ marginTop: 48 }}>
        <p className="kicker">Foods</p>
        <h2>Where it appears</h2>
        <table className="table">
          <thead><tr><th>Food</th><th>Prominence</th><th>Note</th></tr></thead>
          <tbody>
            {foods.map((row) => (
              <tr key={row.foodId}>
                <td><Link href={`/foods/${row.foodId}`}>{row.food?.name}</Link></td>
                <td><span className={`badge badge-${row.prominence}`}>{row.prominence}</span></td>
                <td>{row.note}<SourceCite source={row.source} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <CustomFields fields={customFields} />
    </div>
  );
}
