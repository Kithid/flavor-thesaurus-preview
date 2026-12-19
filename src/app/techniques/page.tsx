import { BrowseClient } from "@/components/BrowseClient";
import { listTechniques } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Culinary techniques" };

export default function TechniquesPage() {
  const techniques = listTechniques();
  const categories = [...new Set(techniques.map((t) => t.category))];
  const items = techniques.map((t) => ({
    id: t.id,
    name: t.name,
    href: `/techniques/${t.id}`,
    subtitle: `${t.category} · ${t.description}`,
    category: t.category,
  }));
  return (
    <div className="editorial section">
      <p className="kicker">Catalog</p>
      <h1 className="page-title">Culinary techniques</h1>
      <p className="dek">The processes that create, hide, or transform flavor compounds.</p>
      <BrowseClient items={items} categories={categories} />
    </div>
  );
}
