import { BrowseClient } from "@/components/BrowseClient";
import { dominantFamilyForFood, listFoods } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Foods" };

export default function FoodsPage() {
  const items = listFoods().map((f) => ({
    id: f.id,
    name: f.name,
    href: `/foods/${f.id}`,
    subtitle: `${f.category} · ${f.flavorProfile}`,
    familyId: dominantFamilyForFood(f.id),
    category: f.category,
  }));
  return (
    <div className="editorial section">
      <p className="kicker">Catalog</p>
      <h1 className="page-title">Foods</h1>
      <p className="dek">{items.length} foods &amp; drinks, from berries and alliums to ferments, finishing oils, and the bar cart.</p>
      <BrowseClient items={items} categories={[...new Set(items.map((i) => i.category))].sort((a, b) => a.localeCompare(b))} />
    </div>
  );
}
