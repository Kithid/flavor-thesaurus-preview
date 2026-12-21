import Link from "next/link";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n";
import { localizedFamilyName, t } from "@/lib/localeOverlay";
import { FamilyGlyph } from "./FamilyGlyph";

type FamilyItem = {
  id: string;
  name: string;
  tint: string;
  deep: string;
  foodCount: number;
};

export function FamilyStrip({
  families,
  locale = DEFAULT_LOCALE,
}: {
  families: FamilyItem[];
  locale?: Locale;
}) {
  return (
    <div className="family-grid">
      {families.map((family) => {
        const name = localizedFamilyName(family.id, locale);
        return (
          <Link
            key={family.id}
            href={localePath(locale, `/notes/${family.id}`)}
            className="family-tile"
            style={{ background: family.tint, color: family.deep }}
          >
            <FamilyGlyph familyId={family.id} size={22} title={name} />
            <div>
              <div className="family-tile-name">{name}</div>
              <div style={{ fontSize: 12.5 }}>{family.foodCount} {t(locale, "nav.foods").toLowerCase()}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
