import type { Metadata } from "next";
import { BrowseClient } from "@/components/BrowseClient";
import { WHEEL_ORDER } from "@/lib/families";
import { buildHreflangAlternates, localePath, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { localizeNote, localizedFamilyName, t } from "@/lib/localeOverlay";
import { listNotes, rootFamilyId } from "@/lib/queries";

export const dynamic = "force-static";
export function generateStaticParams() { return localeStaticParams(); }

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const locale = normalizeLocale((await params).lang);
  return {
    title: t(locale, "browse.notesTitle"),
    alternates: buildHreflangAlternates(locale, "/notes"),
  };
}

export default async function NotesPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = normalizeLocale((await params).lang);
  const items = listNotes().map((raw) => {
    const n = localizeNote(raw, locale);
    return {
      id: raw.id,
      name: n.name,
      englishName: raw.name,
      href: localePath(locale, `/notes/${raw.id}`),
      subtitle: raw.level === 1 ? t(locale, "browse.rootFamily") : n.description,
      familyId: rootFamilyId(raw.id),
    };
  });
  return (
    <div className="editorial section">
      <p className="kicker">{t(locale, "browse.kicker")}</p>
      <h1 className="page-title">{t(locale, "browse.notesTitle")}</h1>
      <p className="dek">{t(locale, "browse.notesDek")}</p>
      <BrowseClient items={items} families={WHEEL_ORDER.map((id) => ({ id, name: localizedFamilyName(id, locale) }))} />
    </div>
  );
}
