"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiCatalog, apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import { ENTITY_LABEL, type EntityType, type SearchHit } from "@/lib/types";
import { FAMILIES, WHEEL_ORDER } from "@/lib/families";
import { AssetPicture } from "./AssetPicture";
import { getCompoundArtUrl, getFoodArt, getTechniqueThumbUrl } from "@/lib/artManifest";
import { FamilyChip } from "./FamilyChip";
import { Formula } from "./Formula";

const TYPES: { id: EntityType; label: string }[] = [
  { id: "food", label: "Foods" },
  { id: "compound", label: "Compounds" },
  { id: "note", label: "Flavor notes" },
  { id: "technique", label: "Techniques" },
];

const ENTITY_TYPES = new Set<string>(TYPES.map((t) => t.id));
const EMPTY_SUGGESTIONS = ["Strawberry", "Oak-Aged Bourbon", "Sauvignon Blanc", "Garlic", "Dark Chocolate", "Smoky", "Linalool"];

type PickerOption = { type: EntityType; id: string; name: string; meta: string };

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
  const spQ = sp.get("q") ?? initialQuery;
  const spFamily = sp.get("family") ?? initialFamily;
  const spRelatedType = sp.get("relatedType") ?? initialRelatedType;
  const spRelatedId = sp.get("relatedId") ?? initialRelatedId;

  const [query, setQuery] = useState(spQ);
  const [types, setTypes] = useState<EntityType[]>(["food", "compound", "note", "technique"]);
  const [category, setCategory] = useState("");
  const [foodCategories, setFoodCategories] = useState<string[]>([]);
  const [family, setFamily] = useState(spFamily);
  const [relatedType, setRelatedType] = useState<EntityType | "">(
    ENTITY_TYPES.has(spRelatedType) ? (spRelatedType as EntityType) : "",
  );
  const [relatedId, setRelatedId] = useState(spRelatedId);
  const [relatedInput, setRelatedInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [catalogOptions, setCatalogOptions] = useState<PickerOption[]>([]);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(spQ);
    setFamily(spFamily);
    setRelatedType(ENTITY_TYPES.has(spRelatedType) ? (spRelatedType as EntityType) : "");
    setRelatedId(spRelatedId);
  }, [spQ, spFamily, spRelatedType, spRelatedId]);

  useEffect(() => {
    const buildOptions = (d: {
      foods?: { id: string; name: string; category?: string }[];
      compounds?: { id: string; name: string; formula?: string }[];
      notes?: { id: string; name: string }[];
      techniques?: { id: string; name: string; category?: string }[];
    }) => {
      const opts: PickerOption[] = [
        ...(d.foods ?? []).map((f) => ({ type: "food" as const, id: f.id, name: f.name, meta: f.category ?? "Food" })),
        ...(d.compounds ?? []).map((c) => ({ type: "compound" as const, id: c.id, name: c.name, meta: c.formula ?? "Compound" })),
        ...(d.notes ?? []).map((n) => ({ type: "note" as const, id: n.id, name: n.name, meta: "Flavor note" })),
        ...(d.techniques ?? []).map((t) => ({ type: "technique" as const, id: t.id, name: t.name, meta: t.category ?? "Technique" })),
      ];
      setCatalogOptions(opts);
      const cats = [...new Set((d.foods ?? []).map((f) => f.category).filter((c): c is string => Boolean(c)))];
      setFoodCategories(cats.sort((a, b) => a.localeCompare(b)));
    };

    if (IS_STATIC_EXPORT) {
      buildOptions(apiCatalog());
      return;
    }
    fetch("/api/catalog")
      .then((r) => r.json())
      .then(buildOptions)
      .catch(() => setCatalogOptions([]));
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selectedRelatedOption = useMemo(
    () => catalogOptions.find((o) => o.id === relatedId && (!relatedType || o.type === relatedType)) ?? null,
    [catalogOptions, relatedId, relatedType],
  );

  const pickerMatches = useMemo(() => {
    const needle = relatedInput.trim().toLowerCase();
    return catalogOptions
      .filter((o) => !relatedType || o.type === relatedType)
      .filter((o) => !needle || o.name.toLowerCase().includes(needle) || o.id.toLowerCase().includes(needle))
      .slice(0, 12);
  }, [catalogOptions, relatedType, relatedInput]);

  // Live-filter results as user types (debounced slightly in server mode, immediate in static mode)
  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiSearch({
        q: query,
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
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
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
    }, 90);
    return () => clearTimeout(timer);
  }, [query, types, category, family, relatedType, relatedId]);

  function clearAllFilters() {
    setQuery("");
    setCategory("");
    setFamily("");
    setRelatedType("");
    setRelatedId("");
    setRelatedInput("");
    setTypes(["food", "compound", "note", "technique"]);
  }

  return (
    <div className="editorial section">
      <p className="kicker">Cross-search</p>
      <h1 className="page-title">Find anything that shares a flavor.</h1>
      <p className="dek">Search foods, compounds, notes, and techniques — or pivot from one entity to everything linked to it.</p>

      {/* Live-filtering primary search input */}
      <div className="search" style={{ margin: "24px 0" }}>
        <span className="mag" aria-hidden>⌕</span>
        <input
          value={query}
          placeholder="Filter foods, molecules, notes…"
          aria-label="Filter catalog results"
          onChange={(e) => setQuery(e.target.value)}
        />
        {query ? (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ position: "absolute", right: 10, padding: "4px 10px", fontSize: 13 }}
            onClick={() => setQuery("")}
            aria-label="Clear search query"
          >
            Clear ×
          </button>
        ) : null}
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

      <div className="filters" style={{ alignItems: "center" }}>
        <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All food categories</option>
          {foodCategories.map((c) => (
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
        <select
          className="field"
          value={relatedType}
          onChange={(e) => {
            const nextType = e.target.value as EntityType | "";
            setRelatedType(nextType);
            if (!nextType) {
              setRelatedId("");
              setRelatedInput("");
            }
          }}
        >
          <option value="">Related to any type…</option>
          {TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              Related {t.label.toLowerCase()}
            </option>
          ))}
        </select>

        {/* Clean autocomplete entity picker */}
        <div className="related-picker" ref={pickerRef}>
          {relatedId ? (
            <div className="pill" aria-pressed="true" style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 40 }}>
              <span>
                Linked to: <strong>{selectedRelatedOption?.name ?? relatedId}</strong>
                {relatedType ? ` (${ENTITY_LABEL[relatedType]})` : ""}
              </span>
              <button
                type="button"
                onClick={() => { setRelatedId(""); setRelatedInput(""); }}
                style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--ink)", fontWeight: 700, padding: "0 2px" }}
                aria-label="Clear related entity"
              >
                ×
              </button>
            </div>
          ) : (
            <>
              <input
                className="field"
                style={{ minWidth: 260 }}
                placeholder="Linked to… (e.g. Linalool)"
                value={relatedInput}
                onFocus={() => setPickerOpen(true)}
                onChange={(e) => {
                  setRelatedInput(e.target.value);
                  setPickerOpen(true);
                }}
              />
              {pickerOpen && pickerMatches.length > 0 ? (
                <div className="related-picker-menu" role="listbox">
                  {pickerMatches.map((opt) => (
                    <button
                      key={`${opt.type}-${opt.id}`}
                      type="button"
                      className="related-picker-item"
                      onClick={() => {
                        setRelatedType(opt.type);
                        setRelatedId(opt.id);
                        setRelatedInput("");
                        setPickerOpen(false);
                      }}
                    >
                      <span>
                        <strong>{opt.name}</strong>
                        <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 6 }}>{opt.meta}</span>
                      </span>
                      <span className="kicker" style={{ fontSize: 10.5, margin: 0 }}>{ENTITY_LABEL[opt.type]}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <p style={{ color: "var(--ink-3)" }}>
        {loading ? "Searching…" : `${total} ${total === 1 ? "match" : "matches"}`}
        {query.trim() ? ` for “${query.trim()}”` : ""}
      </p>

      <div style={{ display: "grid", gap: 12 }}>
        {hits.map((hit) => {
          const foodArt = hit.type === "food" ? getFoodArt(hit.id, hit.category) : null;
          const thumbUrl =
            hit.type === "food"
              ? foodArt?.thumbSrc ?? null
              : hit.type === "compound"
                ? getCompoundArtUrl(hit.id)
                : hit.type === "technique"
                  ? getTechniqueThumbUrl(hit.id)
                  : null;
          const isWebpThumb = (hit.type === "food" && Boolean(foodArt)) || hit.type === "technique";
          return (
          <Link key={`${hit.type}-${hit.id}`} href={hit.href} className="card search-result-card" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: 14, alignItems: "flex-start", minWidth: 0 }}>
                {thumbUrl ? (
                  <div className={`search-thumb ${isWebpThumb ? "search-thumb--webp" : "search-thumb--svg"}`}>
                    <img
                      src={thumbUrl}
                      alt=""
                      width={56}
                      height={56}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                ) : null}
                <div style={{ minWidth: 0 }}>
                <p className="kicker" style={{ margin: 0 }}>{ENTITY_LABEL[hit.type]}</p>
                <h3 style={{ margin: "4px 0" }}>{hit.name}</h3>
                <p style={{ margin: 0, color: "var(--ink-2)" }}>{hit.subtitle}</p>
                {hit.type === "compound" && hit.sensoryTags && hit.sensoryTags.length > 0 ? (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    {hit.sensoryTags.slice(0, 5).map((tag) => (
                      <span key={tag} className="chip" style={{ fontSize: 12 }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
                {hit.formula ? (
                  <p className="mono" style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-3)" }}>
                    <Formula value={hit.formula} /> {hit.casNumber ? `· CAS ${hit.casNumber}` : ""}
                  </p>
                ) : null}
                </div>
              </div>
              {hit.familyId ? <FamilyChip familyId={hit.familyId} /> : null}
            </div>
          </Link>
          );
        })}
      </div>

      {!loading && hits.length === 0 ? (
        <div className="empty empty-compact">
          <AssetPicture name="spot-aroma-botanicals" alt="Orange blossom, basil, cinnamon and peppercorns" />
          <p style={{ fontSize: 17, color: "var(--ink)" }}>
            No matches{query.trim() ? ` for “${query.trim()}”` : ""}.
          </p>
          <p style={{ color: "var(--ink-3)", marginTop: 4 }}>Try one of these starting points or reset your filters:</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 14 }}>
            {EMPTY_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                className="pill"
                onClick={() => {
                  clearAllFilters();
                  setQuery(s);
                }}
              >
                {s}
              </button>
            ))}
            <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
              Reset filters
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
