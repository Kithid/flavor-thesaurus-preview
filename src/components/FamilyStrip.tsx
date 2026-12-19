"use client";

import { useRef } from "react";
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
  const scrollerRef = useRef<HTMLDivElement>(null);

  function scrollByDir(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 340, behavior: "smooth" });
  }

  return (
    <div className="family-strip-shell">
      <div className="family-strip-controls">
        <span style={{ fontSize: 13, color: "var(--ink-3)" }}>
          Scroll to explore all {families.length} flavor families
        </span>
        <div style={{ display: "inline-flex", gap: 6 }}>
          <button
            type="button"
            className="pill family-strip-btn"
            onClick={() => scrollByDir(-1)}
            aria-label="Scroll flavor families left"
          >
            ←
          </button>
          <button
            type="button"
            className="pill family-strip-btn"
            onClick={() => scrollByDir(1)}
            aria-label="Scroll flavor families right"
          >
            →
          </button>
        </div>
      </div>
      <div className="family-strip-viewport">
        <div className="family-strip" ref={scrollerRef}>
          {families.map((family) => (
            <Link
              key={family.id}
              href={`/notes/${family.id}`}
              className="family-tile"
              style={{ background: family.tint, color: family.deep }}
            >
              <FamilyGlyph familyId={family.id} size={22} title={family.name} />
              <div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 20 }}>{family.name}</div>
                <div style={{ fontSize: 12.5 }}>{family.foodCount} foods</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
