import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { SourceCite } from "@/components/SourceCite";
import { getTechniqueDetail, listTechniques } from "@/lib/queries";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return listTechniques().map((item) => ({ id: item.id }));
}

export default async function TechniqueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getTechniqueDetail(id);
  if (!detail) notFound();
  const { technique, foods, customFields } = detail;
  return (
    <div className="editorial section">
      <p className="kicker">{technique.category}</p>
      <h1 className="page-title">{technique.name}</h1>
      <p className="dek">{technique.description}</p>
      <p style={{ maxWidth: "68ch" }}>{technique.mechanism}</p>
      <SourceCite source={technique.source} />
      <p>
        <Link href={`/search?relatedType=technique&relatedId=${technique.id}`}>Foods transformed by this technique</Link>
      </p>
      <section style={{ marginTop: 40 }}>
        <h2>Linked foods</h2>
        <table className="table">
          <thead><tr><th>Food</th><th>Transformation</th></tr></thead>
          <tbody>
            {foods.map((row) => (
              <tr key={row.foodId}>
                <td><Link href={`/foods/${row.foodId}`}>{row.food?.name}</Link></td>
                <td>{row.effect}<SourceCite source={row.source} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <CustomFields fields={customFields} />
    </div>
  );
}
