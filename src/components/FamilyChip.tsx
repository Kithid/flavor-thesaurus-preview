import { FAMILIES, type FamilyId } from "@/lib/families";
import { FamilyGlyph } from "./FamilyGlyph";

export function FamilyChip({ familyId, label }: { familyId?: string | null; label?: string }) {
  if (!familyId || !(familyId in FAMILIES)) return null;
  const family = FAMILIES[familyId as FamilyId];
  return (
    <span className="chip" style={{ background: family.tint, color: family.deep }}>
      <FamilyGlyph familyId={familyId} size={12} />
      {label ?? family.name}
    </span>
  );
}
