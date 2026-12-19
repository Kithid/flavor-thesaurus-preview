"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import { FOOD_CATEGORIES, type EntityType, type SearchHit } from "@/lib/types";
import { FAMILIES, WHEEL_ORDER } from "@/lib/families";
import { AssetPicture } from "./AssetPicture";
import { FamilyChip } from "./FamilyChip";
import { Formula } from "./Formula";
import { SearchBar } from "./SearchBar";

const TYPES: { id: EntityType; label: string }[] = [
  { id: "food", label: "Foods" },
  { id: "compound", label: "Compounds" },
  { id: "note", label: "Flavor notes" },
  { id: "technique", label: "Techniques" },
];

const ENTITY_TYPES = new Set<string>(TYPES.map((t) => t.id));

export function SearchPageClient({
  initialQuery = "",
  initialRelatedType = "",
  initialRelatedId = "",
  initialFamily = "",
}: {
  initialQuery?: string;
  initialRelatedType?: string;
  initialRelatedId?: string;
  initialFamily?: string;
}) {
  const sp = useSearchParams();
  const q = sp.get("q") ?? initialQuery;
  const spFamily = sp.get("family") ?? initialFamily;
  const spRelatedType = sp.get("relatedType") ?? initialRelatedType;
  const spRelatedId = sp.get("relatedId") ?? initialRelatedId;

  const [types, setTypes] = useState<EntityType[]>(["food", "compound", "note", "technique"]);
  const [category, setCategory] = useState("");
  const [family, setFamily] = useState(spFamily);
  const [relatedType, setRelatedType] = useState<EntityType | "">(
    ENTITY_TYPES.has(spRelatedType) ? (spRelatedType as EntityType) : "",
  );
  const [relatedId, setRelatedId] = useState(spRelatedId);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setFamily(spFamily);
    setRelatedType(ENTITY_TYPES.has(spRelatedType) ? (spRelatedType as EntityType) : "");
    setRelatedId(spRelatedId);
  }, [spFamily, spRelatedType, spRelatedId]);

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiSearch({
        q,
        types: types.length ? types : undefined,
        category: category || undefined,
        family: family || undefined,
        relatedType: relatedType && relatedId ? relatedType : undefined,
        relatedId: relatedType && relatedId ? relatedId : undefined,
      });
      setHits(d.hits);
      setTotal(d.total);
      setLoading(false);
      return;
    }
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (types.length) params.set("types", types.join(","));
    if (category) params.set("category", category);
    if (family) params.set("family", family);
    if (relatedType && relatedId) {
      params.set("relatedType", relatedType);
      params.set("relatedId", relatedId);
    }
    setLoading(true);
    fetch(`/api/search?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setHits(d.hits ?? []);
        setTotal(d.total ?? 0);
      })
      .catch(() => {
        setHits([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [q, types, category, family, relatedType, relatedId]);


  return (
    <div className="editorial section">
      <p className="kicker">Cross-search</p>
      <h1 className="page-title">Find anything that shares a flavor.</h1>
      <p className="dek">Search foods, compounds, notes, and techniques — or pivot from one entity to everything linked to it.</p>
      <div style={{ margin: "24px 0" }}>
        <SearchBar key={q} initial={q} />
      </div>
      <div className="filters">
        {TYPES.map((t) => (
          <button
            key={t.id}
            className="pill"
            aria-pressed={types.includes(t.id)}
            onClick={() =>
              setTypes((cur) => (cur.includes(t.id) ? cur.filter((x) => x !== t.id) : [...cur, t.id]))
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="filters">
        <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All food categories</option>
          {FOOD_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="field" value={family} onChange={(e) => setFamily(e.target.value)}>
          <option value="">All flavor families</option>
          {WHEEL_ORDER.map((id) => (
            <option key={id} value={id}>
              {FAMILIES[id].name}
            </option>
          ))}
        </select>
        <select className="field" value={relatedType} onChange={(e) => setRelatedType(e.target.value as EntityType | "")}>
          <option value="">Related to…</option>
          {TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          className="field"
          placeholder="related id, e.g. linalool"
          value={relatedId}
          onChange={(e) => setRelatedId(e.target.value)}
        />
      </div>
      <p style={{ color: "var(--ink-3)" }}>{loading ? "Searching…" : `${total} matches`}</p>
      <div style={{ display: "grid", gap: 12 }}>
        {hits.map((hit) => (
          <Link key={`${hit.type}-${hit.id}`} href={hit.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <div>
                <p className="kicker">{hit.type}</p>
                <h3 style={{ margin: "4px 0" }}>{hit.name}</h3>
                <p style={{ margin: 0, color: "var(--ink-2)" }}>{hit.subtitle}</p>
                {hit.formula ? (
                  <p className="mono" style={{ margin: "6px 0 0", color: "var(--ink-3)" }}>
                    <Formula value={hit.formula} /> · {hit.casNumber}
                  </p>
                ) : null}
              </div>
              {hit.familyId ? <FamilyChip familyId={hit.familyId} /> : null}
            </div>
          </Link>
        ))}
      </div>
      {!loading && hits.length === 0 ? (
        <div className="empty">
          <AssetPicture name="spot-aroma-botanicals" alt="Orange blossom, basil, cinnamon and peppercorns" />
          <p>No matches. Try a compound name, a CAS number, or a related id such as linalool.</p>
        </div>
      ) : null}
    </div>
  );
}
