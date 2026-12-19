"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AssetPicture } from "./AssetPicture";
import { FamilyChip } from "./FamilyChip";
import { Formula } from "./Formula";

type Item = {
  id: string;
  name: string;
  href: string;
  subtitle: string;
  familyId?: string | null;
  formula?: string;
  casNumber?: string;
  category?: string;
};

export function BrowseClient({
  items,
  categories,
  families,
}: {
  items: Item[];
  categories?: string[];
  families?: { id: string; name: string }[];
}) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [family, setFamily] = useState("");
  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category && item.category !== category) return false;
      if (family && item.familyId !== family) return false;
      if (!q) return true;
      const blob = `${item.name} ${item.subtitle} ${item.formula ?? ""} ${item.casNumber ?? ""}`.toLowerCase();
      return blob.includes(q.toLowerCase());
    });
  }, [items, q, category, family]);

  return (
    <>
      <div className="filters">
        <input
          className="field"
          style={{ minWidth: 240 }}
          placeholder="Filter this list…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {categories?.map((c) => (
          <button key={c} className="pill" aria-pressed={category === c} onClick={() => setCategory(category === c ? "" : c)}>
            {c}
          </button>
        ))}
        {families?.map((f) => (
          <button key={f.id} className="pill" aria-pressed={family === f.id} onClick={() => setFamily(family === f.id ? "" : f.id)}>
            {f.name}
          </button>
        ))}
      </div>
      <p style={{ color: "var(--ink-3)" }}>{filtered.length} entries</p>
      <div className="grid-3">
        {filtered.map((item) => (
          <Link key={item.id} href={item.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 24 }}>{item.name}</h3>
              {item.familyId ? <FamilyChip familyId={item.familyId} /> : null}
            </div>
            <p style={{ color: "var(--ink-2)" }}>{item.subtitle}</p>
            {item.formula ? (
              <p className="mono" style={{ color: "var(--ink-3)", fontSize: 13 }}>
                <Formula value={item.formula} /> · {item.casNumber}
              </p>
            ) : null}
          </Link>
        ))}
      </div>
      {filtered.length === 0 ? (
        <div className="empty">
          <AssetPicture name="spot-aroma-botanicals" alt="Orange blossom, basil, cinnamon and peppercorns" />
          <p>No entries match those filters.</p>
        </div>
      ) : null}
    </>
  );
}
