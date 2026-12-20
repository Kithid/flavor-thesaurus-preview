import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { SourcesFooter } from "@/components/SourcesFooter";
import { getNoteDetail, listNotes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getNoteDetail(id);
  return detail ? { title: detail.note.name } : {};
}

export function generateStaticParams() {
  return listNotes().map((item) => ({ id: item.id }));
}

export default async function NoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = getNoteDetail(id);
  if (!detail) notFound();
  const { note, parent, children, compounds, foods, familyId, customFields } = detail;

  const allSources = [note.source, ...compounds.map((c) => c.source)];

  return (
    <div className="editorial section">
      <p className="kicker">{note.level === 1 ? "Root flavor family" : "Flavor sub-note"}</p>
      <h1 className="page-title">{note.name}</h1>
      <p className="dek">{note.description}</p>
      <div className="meta-row">
        <FamilyChip familyId={familyId} />
        {parent ? <Link href={`/notes/${parent.id}`}>Parent: {parent.name}</Link> : null}
        <Link href={`/search?family=${familyId ?? note.id}`}>Foods in this family</Link>
      </div>
      {children.length ? (
        <section style={{ marginTop: 40 }}>
          <h2>Sub-notes</h2>
          <div className="filters">
            {children.map((child) => (
              <Link key={child.id} href={`/notes/${child.id}`} className="pill">{child.name}</Link>
            ))}
          </div>
        </section>
      ) : null}
      <section style={{ marginTop: 40 }}>
        <h2>Foods that carry this note</h2>
        {(() => {
          const byCat = new Map<string, typeof foods>();
          for (const food of foods) {
            const cat = food.category || "Other";
            const list = byCat.get(cat) ?? [];
            list.push(food);
            byCat.set(cat, list);
          }
          const groups = [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]));
          return (
            <div className="note-food-groups">
              {groups.map(([cat, list]) => (
                <div key={cat} className="note-food-group">
                  <p className="kicker note-food-group-title">
                    {cat} ({list.length})
                  </p>
                  <div className="filters">
                    {list
                      .slice()
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((food) => (
                        <Link key={food.id} href={`/foods/${food.id}`} className="pill">
                          {food.name}
                        </Link>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>
      <section style={{ marginTop: 40 }}>
        <h2>Contributing compounds</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Compound</th><th>Intensity</th></tr></thead>
            <tbody>
              {compounds.map((row) => (
                <tr key={`${row.compoundId}-${row.flavorNoteId}`}>
                  <td><Link href={`/compounds/${row.compoundId}`}>{row.compound?.name}</Link></td>
                  <td><span className={`badge badge-${row.intensity}`}>{row.intensity}</span></td>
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
