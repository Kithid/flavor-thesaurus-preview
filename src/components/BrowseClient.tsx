"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { matchesWordQuery } from "@/lib/searchUtils";
import { AssetPicture } from "./AssetPicture";
import { FamilyChip } from "./FamilyChip";
import { Formula } from "./Formula";
import { useLocale, useLocaleHref, useT } from "./LocaleContext";

type Item = {
  id: string;
  name: string;
  englishName?: string;
  href: string;
  subtitle: string;
  familyId?: string | null;
  formula?: string;
  casNumber?: string;
  category?: string;
  categoryLabel?: string;
};

export function BrowseClient({
  items,
  categories,
  families,
}: {
  items: Item[];
  categories?: Array<string | { id: string; label: string }>;
  families?: { id: string; name: string }[];
}) {
  const locale = useLocale();
  const t = useT();
  const lhref = useLocaleHref();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [family, setFamily] = useState("");

  const normCategories = useMemo(
    () =>
      (categories ?? []).map((c) =>
        typeof c === "string" ? { id: c, label: c } : c,
      ),
    [categories],
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category && item.category !== category) return false;
      if (family && item.familyId !== family) return false;
      if (!q.trim()) return true;
      const blob = `${item.name} ${item.englishName ?? ""} ${item.subtitle} ${item.formula ?? ""} ${item.casNumber ?? ""}`;
      return matchesWordQuery(blob, q);
    });
  }, [items, q, category, family]);

  return (
    <>
      <div className="filters">
        <input
          className="field"
          style={{ minWidth: 240 }}
          placeholder={t("browse.filterPlaceholder")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {normCategories.map((c) => (
          <button key={c.id} className="pill" aria-pressed={category === c.id} onClick={() => setCategory(category === c.id ? "" : c.id)}>
            {c.label}
          </button>
        ))}
        {families?.map((f) => (
          <button key={f.id} className="pill" aria-pressed={family === f.id} onClick={() => setFamily(family === f.id ? "" : f.id)}>
            {f.name}
          </button>
        ))}
      </div>
      <p style={{ color: "var(--ink-3)" }}>
        {t("browse.showingCount", { shown: filtered.length, total: items.length })}
      </p>
      <div className="grid-3">
        {filtered.map((item) => (
          <Link key={item.id} href={lhref(item.href)} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 24 }}>{item.name}</h3>
              {item.familyId ? <FamilyChip familyId={item.familyId} locale={locale} /> : null}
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
          <p>{t("search.emptyTitle")}</p>
        </div>
      ) : null}
    </>
  );
}
