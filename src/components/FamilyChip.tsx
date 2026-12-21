import { FAMILIES, type FamilyId } from "@/lib/families";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { localizedFamilyName } from "@/lib/localeOverlay";
import { FamilyGlyph } from "./FamilyGlyph";

export function FamilyChip({
  familyId,
  label,
  locale = DEFAULT_LOCALE,
}: {
  familyId?: string | null;
  label?: string;
  locale?: Locale;
}) {
  if (!familyId || !(familyId in FAMILIES)) return null;
  const family = FAMILIES[familyId as FamilyId];
  return (
    <span className="chip" style={{ background: family.tint, color: family.deep }}>
      <FamilyGlyph familyId={familyId} size={12} />
      {label ?? localizedFamilyName(familyId, locale)}
    </span>
  );
}
