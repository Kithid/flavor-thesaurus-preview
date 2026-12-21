import type { Metadata } from "next";
import Link from "next/link";
import { buildHreflangAlternates, localePath, normalizeLocale } from "@/lib/i18n";
import { localizeCompound, localizeFood, localizeNote, localizedFoodCategory, localizedProminence, t } from "@/lib/localeOverlay";
import { notFound } from "next/navigation";
import { CustomFields } from "@/components/CustomFields";
import { FamilyChip } from "@/components/FamilyChip";
import { SourcesFooter } from "@/components/SourcesFooter";
import { getNoteDetail, listNotes } from "@/lib/queries";

export const dynamic = "force-static";

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getNoteDetail(id);
  if (!detail) return {};
  return {
    title: localizeNote(detail.note, locale).name,
    alternates: buildHreflangAlternates(locale, `/notes/${id}`),
  };
}

export function generateStaticParams() {
  return listNotes().map((item) => ({ id: item.id }));
}

export default async function NoteDetailPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const locale = normalizeLocale(lang);
  const detail = getNoteDetail(id);
  if (!detail) notFound();
  const { note: rawNote, parent: rawParent, children, compounds, foods, familyId, customFields } = detail;
  const note = localizeNote(rawNote, locale);
  const parent = rawParent ? localizeNote(rawParent, locale) : null;

  const allSources = [note.source, ...compounds.map((c) => c.source)];

  return (
    <div className="editorial section">
      <p className="kicker">{note.level === 1 ? t(locale, "note.kickerRoot") : t(locale, "note.kickerSub")}</p>
      <h1 className="page-title">{note.name}</h1>
      <p className="dek">{note.description}</p>
      <div className="meta-row">
        <FamilyChip familyId={familyId} locale={locale} />
        {parent ? <Link href={localePath(locale, `/notes/${parent.id}`)}>{t(locale, "note.parentFamily")}: {parent.name}</Link> : null}
        <Link href={localePath(locale, `/search?family=${familyId ?? note.id}`)}>Foods in this family</Link>
      </div>
      {children.length ? (
        <section style={{ marginTop: 40 }}>
          <h2>{t(locale, "note.subNotesHeading")}</h2>
          <div className="filters">
            {children.map((child) => (
              <Link key={child.id} href={localePath(locale, `/notes/${child.id}`)} className="pill">{localizeNote(child, locale).name}</Link>
            ))}
          </div>
        </section>
      ) : null}
      <section style={{ marginTop: 40 }}>
        <h2>{t(locale, "note.foodsHeading")}</h2>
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
                    {localizedFoodCategory(cat, locale)} ({list.length})
                  </p>
                  <div className="filters">
                    {list
                      .slice()
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((food) => (
                        <Link key={food.id} href={localePath(locale, `/foods/${food.id}`)} className="pill">
                          {localizeFood(food, locale).name}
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
        <h2>{t(locale, "note.compoundsHeading")}</h2>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>{t(locale, "food.colCompound")}</th><th>{t(locale, "compound.colIntensity")}</th></tr></thead>
            <tbody>
              {compounds.map((row) => (
                <tr key={`${row.compoundId}-${row.flavorNoteId}`}>
                  <td><Link href={localePath(locale, `/compounds/${row.compoundId}`)}>{row.compound ? localizeCompound(row.compound, locale).name : ""}</Link></td>
                  <td><span className={`badge badge-${row.intensity}`}>{localizedProminence(row.intensity, locale)}</span></td>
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
