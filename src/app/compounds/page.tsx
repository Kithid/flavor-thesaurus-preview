import { BrowseClient } from "@/components/BrowseClient";
import { WHEEL_ORDER, FAMILIES } from "@/lib/families";
import { dominantFamilyForCompound, listCompounds } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compounds" };

export default function CompoundsPage() {
  const items = listCompounds().map((c) => ({
    id: c.id,
    name: c.name,
    href: `/compounds/${c.id}`,
    subtitle: `${c.chemicalClass} · ${c.sensoryDescriptors.join(", ")}`,
    familyId: dominantFamilyForCompound(c.id),
    formula: c.formula,
    casNumber: c.casNumber,
  }));
  return (
    <div className="editorial section">
      <p className="kicker">Catalog</p>
      <h1 className="page-title">Aroma compounds</h1>
      <p className="dek">{items.length} molecules with PubChem CIDs, formulas, and check-digit CAS numbers.</p>
      <BrowseClient items={items} families={WHEEL_ORDER.map((id) => ({ id, name: FAMILIES[id].name }))} />
    </div>
  );
}
