import { BrowseClient } from "@/components/BrowseClient";
import { WHEEL_ORDER, FAMILIES } from "@/lib/families";
import { listNotes, rootFamilyId } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Flavor notes" };

export default function NotesPage() {
  const items = listNotes().map((n) => ({
    id: n.id,
    name: n.name,
    href: `/notes/${n.id}`,
    subtitle: n.level === 1 ? "Root family" : n.description,
    familyId: rootFamilyId(n.id),
  }));
  return (
    <div className="editorial section">
      <p className="kicker">Catalog</p>
      <h1 className="page-title">Flavor notes</h1>
      <p className="dek">Fifteen root families and forty-six leaf notes that give the wheel its vocabulary.</p>
      <BrowseClient items={items} families={WHEEL_ORDER.map((id) => ({ id, name: FAMILIES[id].name }))} />
    </div>
  );
}
