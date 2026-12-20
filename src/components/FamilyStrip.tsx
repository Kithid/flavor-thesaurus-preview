import Link from "next/link";
import { FamilyGlyph } from "./FamilyGlyph";

type FamilyItem = {
  id: string;
  name: string;
  tint: string;
  deep: string;
  foodCount: number;
};

export function FamilyStrip({ families }: { families: FamilyItem[] }) {
  return (
    <div className="family-grid">
      {families.map((family) => (
        <Link
          key={family.id}
          href={`/notes/${family.id}`}
          className="family-tile"
          style={{ background: family.tint, color: family.deep }}
        >
          <FamilyGlyph familyId={family.id} size={22} title={family.name} />
          <div>
            <div className="family-tile-name">{family.name}</div>
            <div style={{ fontSize: 12.5 }}>{family.foodCount} foods</div>
          </div>
        </Link>
      ))}
    </div>
  );
}
