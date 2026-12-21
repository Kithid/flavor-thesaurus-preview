"use client";

import { EU_ALLERGENS, EU_ALLERGEN_SOURCE, normalizeAllergen } from "@/lib/allergens";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale, useLocaleHref, useT } from "@/components/LocaleContext";
import {
  localizedAllergenLabel,
  localizedFoodCategory,
  localizedPairingTier,
  localizedPairingType,
} from "@/lib/localeOverlay";
import { apiMatrix, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import { AFFINITY_RAMP, RAMP_TEXT, FAMILIES, rampStep, type FamilyId } from "@/lib/families";
import { Formula } from "@/components/Formula";
import { PlainCanvas } from "@/components/PlainCanvas";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { MatrixTheadOffset } from "./MatrixTheadOffset";
import type { AvoidPairing, PairingTier, Source } from "@/lib/types";

type FoodItem = {
  id: string;
  name: string;
  familyId?: string | null;
  category: string;
  allergens?: string[];
  hospitalityMeta?: { allergens?: string[]; dietary?: string[]; stations?: string[] };
};

type Cell = {
  rowId: string;
  colId: string;
  sharedCount: number;
  affinityScore: number;
  molecularScore?: number;
  isCurated?: boolean;
  shared: { id: string; name: string; formula: string; casNumber: string }[];
  pairing: { pairingType: string; tier?: PairingTier; affinityScore?: number; rationale: string; source: Source } | null;
  avoid?: AvoidPairing | null;
  self: boolean;
};

type AsymmetricPresetMeta = {
  label: string;
  rowLabel: string;
  colLabel: string;
  rowIds: string[];
  colIds: string[];
};

function GroupedTypeahead({
  placeholder,
  options,
  excludeIds,
  onSelect,
}: {
  placeholder: string;
  options: FoodItem[];
  excludeIds: Set<string>;
  onSelect: (id: string) => void;
}) {
  const locale = useLocale();
  const t = useT();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const TYPEAHEAD_CAP = 80;
  const { groups: grouped, totalCount, shownCount } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = options.filter(
      (f) =>
        !excludeIds.has(f.id) &&
        (!q || f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)),
    );
    const shown = filtered.slice(0, TYPEAHEAD_CAP);
    const map = new Map<string, FoodItem[]>();
    for (const f of shown) {
      const cat = f.category || "Other";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(f);
    }
    return {
      groups: [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      totalCount: filtered.length,
      shownCount: shown.length,
    };
  }, [options, excludeIds, query]);

  return (
    <div className="matrix-typeahead" ref={wrapRef}>
      <input
        type="search"
        className="field"
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open ? (
        <div className="matrix-typeahead-menu" role="listbox">
          {totalCount > shownCount ? (
            <div className="matrix-typeahead-hint" role="status">
              {t("explore.matrix.typeaheadHint", { shown: shownCount, total: totalCount })}
            </div>
          ) : null}
          {grouped.length === 0 ? (
            <div className="matrix-typeahead-empty">No matching entries</div>
          ) : (
            grouped.map(([cat, items]) => (
              <div key={cat} className="matrix-typeahead-group">
                <div className="matrix-typeahead-cat">{cat}</div>
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="matrix-typeahead-opt"
                    onClick={() => {
                      onSelect(item.id);
                      setQuery("");
                      setOpen(false);
                    }}
                  >
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export function MatrixExplorer({ initialIds }: { initialIds?: string }) {
  const locale = useLocale();
  const lhref = useLocaleHref();
  const t = useT();
  const sp = useSearchParams();
  const initialMode: "symmetric" | "asymmetric" =
    sp.get("mode") === "asymmetric" || Boolean(sp.get("rows") || sp.get("cols"))
      ? "asymmetric"
      : "symmetric";

  const [mode, setMode] = useState<"symmetric" | "asymmetric">(initialMode);
  const [preset, setPreset] = useState(
    sp.get("preset") ?? (initialMode === "asymmetric" ? "dishes-x-wines" : "mediterranean"),
  );
  const [ids, setIds] = useState(sp.get("ids") ?? initialIds ?? "");
  const [rowIdsStr, setRowIdsStr] = useState(sp.get("rows") ?? "");
  const [colIdsStr, setColIdsStr] = useState(sp.get("cols") ?? "");
  const [isBlank, setIsBlank] = useState(false);

  const [rows, setRows] = useState<FoodItem[]>([]);
  const [cols, setCols] = useState<FoodItem[]>([]);
  const [cells, setCells] = useState<Cell[][]>([]);
  const [index, setIndex] = useState<FoodItem[]>([]);
  const [presets, setPresets] = useState<Record<string, { label: string; foodIds?: string[] }>>({});
  const [asymPresets, setAsymPresets] = useState<Record<string, AsymmetricPresetMeta>>({});

  const [active, setActive] = useState<Cell | null>(null);
  const [sort, setSort] = useState<"family" | "affinity" | "az">("family");
  const [tierFilter, setTierFilter] = useState<"all" | "curated" | "classic" | "unexpected" | "bridge" | "clashes">("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);
  const [allergenPopoverOpen, setAllergenPopoverOpen] = useState(false);
  const allergenPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!allergenPopoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (allergenPopoverRef.current && !allergenPopoverRef.current.contains(e.target as Node)) {
        setAllergenPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAllergenPopoverOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [allergenPopoverOpen]);
  const [hover, setHover] = useState<{ row: string; col: string } | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync URL state cleanly via replaceState
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (mode === "asymmetric") {
      params.set("mode", "asymmetric");
      if (rowIdsStr) params.set("rows", rowIdsStr);
      if (colIdsStr) params.set("cols", colIdsStr);
      if (!rowIdsStr && !colIdsStr && preset && !isBlank) params.set("preset", preset);
    } else {
      if (ids) params.set("ids", ids);
      else if (preset && !isBlank) params.set("preset", preset);
    }
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [mode, preset, ids, rowIdsStr, colIdsStr, isBlank, locale]);

  // Load matrix data
  useEffect(() => {
    if (isBlank) {
      setRows([]);
      setCols([]);
      setCells([]);
      return;
    }

    if (IS_STATIC_EXPORT) {
      const d = apiMatrix(
        mode === "asymmetric"
          ? {
              mode: "asymmetric",
              rows: rowIdsStr ? rowIdsStr.split(",").filter(Boolean) : undefined,
              cols: colIdsStr ? colIdsStr.split(",").filter(Boolean) : undefined,
              preset: !rowIdsStr && !colIdsStr ? preset : undefined,
              locale,
            }
          : {
              mode: "symmetric",
              ids: ids ? ids.split(",").filter(Boolean) : undefined,
              preset: ids ? undefined : preset,
              locale,
            },
      );
      setRows(d.rows as FoodItem[]);
      setCols(d.cols as FoodItem[]);
      setCells(d.cells as Cell[][]);
      setIndex(d.foodsIndex as FoodItem[]);
      setPresets(d.presets);
      setAsymPresets(d.asymmetricPresets);
      return;
    }

    const params = new URLSearchParams();
    params.set("mode", mode);
    if (mode === "asymmetric") {
      if (rowIdsStr) params.set("rows", rowIdsStr);
      if (colIdsStr) params.set("cols", colIdsStr);
      if (!rowIdsStr && !colIdsStr) params.set("preset", preset);
    } else {
      if (ids) params.set("ids", ids);
      else params.set("preset", preset);
    }
    fetch(`/api/matrix?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setRows(d.rows ?? d.foods ?? []);
        setCols(d.cols ?? d.foods ?? []);
        setCells(d.cells ?? []);
        setIndex(d.foodsIndex ?? []);
        setPresets(d.presets ?? {});
        setAsymPresets(d.asymmetricPresets ?? {});
      });
  }, [mode, preset, ids, rowIdsStr, colIdsStr, isBlank]);

  const cellMap = useMemo(() => {
    const m = new Map<string, Cell>();
    for (const row of cells) {
      for (const c of row) m.set(`${c.rowId}::${c.colId}`, c);
    }
    return m;
  }, [cells]);

  const lookup = (rowId: string, colId: string) => cellMap.get(`${rowId}::${colId}`);

  const hasExcludedAllergen = (f: FoodItem) => {
    if (!excludedAllergens.length) return false;
    const itemAllergens = (f.allergens ?? f.hospitalityMeta?.allergens ?? []).map(normalizeAllergen);
    return excludedAllergens.some((ex) => itemAllergens.includes(normalizeAllergen(ex)));
  };

  const categories = useMemo(() => {
    return [...new Set(index.map((f) => f.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [index]);

  const sortFoods = (list: FoodItem[]) => {
    const copy = list.filter((f) => !hasExcludedAllergen(f));
    const affinity = (id: string) =>
      cells
        .flat()
        .filter((c) => !c.self && (c.rowId === id || c.colId === id))
        .reduce((sum, c) => sum + (c.affinityScore ?? 0), 0);
    if (sort === "az") copy.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "affinity") copy.sort((a, b) => affinity(b.id) - affinity(a.id) || a.name.localeCompare(b.name));
    else copy.sort((a, b) => (a.familyId ?? "").localeCompare(b.familyId ?? "") || a.name.localeCompare(b.name));
    return copy;
  };

  const orderedRows = useMemo(() => {
    const sorted = sortFoods(rows);
    return categoryFilter ? sorted.filter((f) => f.category === categoryFilter || mode === "asymmetric") : sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, cells, sort, excludedAllergens, categoryFilter, mode]);

  const orderedCols = useMemo(() => {
    const sorted = sortFoods(cols);
    return categoryFilter && mode === "symmetric" ? sorted.filter((f) => f.category === categoryFilter) : sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cols, cells, sort, excludedAllergens, categoryFilter, mode]);

  const finalRows = useMemo(() => {
    if (!categoryFilter || mode === "symmetric") return orderedRows;
    const matchRows = orderedRows.filter((f) => f.category === categoryFilter);
    return matchRows.length ? matchRows : orderedRows;
  }, [orderedRows, categoryFilter, mode]);

  const finalCols = useMemo(() => {
    if (!categoryFilter || mode === "symmetric") return orderedCols;
    const matchCols = orderedCols.filter((f) => f.category === categoryFilter);
    return matchCols.length ? matchCols : orderedCols;
  }, [orderedCols, categoryFilter, mode]);

  const cellPassesFilter = (cell: Cell | undefined): boolean => {
    if (!cell || cell.self) return true;
    if (tierFilter === "all") return true;
    if (tierFilter === "clashes") return Boolean(cell.avoid);
    if (tierFilter === "curated") return Boolean(cell.pairing);
    if (tierFilter === "classic") return cell.pairing?.tier === "classic";
    if (tierFilter === "unexpected") return cell.pairing?.tier === "unexpected";
    if (tierFilter === "bridge") return cell.pairing?.tier === "bridge" || cell.pairing?.pairingType === "bridge";
    return true;
  };

  const addSymmetric = (foodId: string) => {
    setIsBlank(false);
    const cur = rows.map((f) => f.id);
    if (!cur.includes(foodId)) setIds([...cur, foodId].join(","));
  };

  const removeSymmetric = (foodId: string) => {
    const next = rows.map((f) => f.id).filter((id) => id !== foodId);
    if (next.length === 0) {
      setIsBlank(true);
      setIds("");
    } else {
      setIds(next.join(","));
    }
    if (active && (active.rowId === foodId || active.colId === foodId)) setActive(null);
  };

  const addRow = (foodId: string) => {
    setIsBlank(false);
    const curR = rows.map((f) => f.id);
    const curC = cols.map((f) => f.id);
    const nextR = curR.includes(foodId) ? curR : [...curR, foodId];
    setRowIdsStr(nextR.join(","));
    if (curC.length) setColIdsStr(curC.join(","));
  };

  const removeRow = (foodId: string) => {
    const nextR = rows.map((f) => f.id).filter((id) => id !== foodId);
    setRowIdsStr(nextR.join(","));
    if (cols.length) setColIdsStr(cols.map((f) => f.id).join(","));
    if (nextR.length === 0 && cols.length === 0) setIsBlank(true);
    if (active?.rowId === foodId) setActive(null);
  };

  const addCol = (foodId: string) => {
    setIsBlank(false);
    const curR = rows.map((f) => f.id);
    const curC = cols.map((f) => f.id);
    const nextC = curC.includes(foodId) ? curC : [...curC, foodId];
    setColIdsStr(nextC.join(","));
    if (curR.length) setRowIdsStr(curR.join(","));
  };

  const removeCol = (foodId: string) => {
    const nextC = cols.map((f) => f.id).filter((id) => id !== foodId);
    setColIdsStr(nextC.join(","));
    if (rows.length) setRowIdsStr(rows.map((f) => f.id).join(","));
    if (nextC.length === 0 && rows.length === 0) setIsBlank(true);
    if (active?.colId === foodId) setActive(null);
  };

  const handleClearBlank = () => {
    setIsBlank(true);
    setIds("");
    setRowIdsStr("");
    setColIdsStr("");
    setActive(null);
  };

  const toggleAllergen = (a: string) => {
    setExcludedAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const foodLookup = useMemo(() => {
    const m = new Map<string, FoodItem>();
    for (const f of index) m.set(f.id, f);
    for (const f of rows) m.set(f.id, f);
    for (const f of cols) m.set(f.id, f);
    return m;
  }, [index, rows, cols]);

  const clashCount = useMemo(() => {
    let count = 0;
    const seen = new Set<string>();
    for (const row of cells) {
      for (const c of row) {
        if (!c.self && c.avoid) {
          const key = mode === "symmetric" ? [c.rowId, c.colId].sort().join("::") : `${c.rowId}::${c.colId}`;
          if (!seen.has(key)) {
            seen.add(key);
            count++;
          }
        }
      }
    }
    return count;
  }, [cells, mode]);

  const activePresetLabel =
    mode === "asymmetric"
      ? rowIdsStr || colIdsStr
        ? t("explore.matrix.customLabel", { rows: rows.length, cols: cols.length })
        : (asymPresets[preset]?.label ?? preset)
      : ids
        ? t("explore.matrix.customLabel", { rows: rows.length, cols: rows.length })
        : (presets[preset]?.label ?? preset);

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="toolbar matrix-toolbar no-print">
        <div className="mobile-controls-row">
          <span className="pill" aria-pressed="true" style={{ cursor: "default" }}>
            {activePresetLabel}
          </span>
          <button
            type="button"
            className="pill mobile-controls-toggle"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            <span>{t("explore.matrixFiltersToggle")}</span>
            <span aria-hidden="true">{mobileFiltersOpen ? "▴" : "▾"}</span>
          </button>
        </div>

        <div className={`matrix-toolbar-controls ${mobileFiltersOpen ? "is-open" : ""}`}>
          {/* Mode Switch + Actions */}
          <div className="matrix-toolbar-row">
            <div className="seg-control" role="group" aria-label="Matrix mode">
              <button
                type="button"
                className="pill"
                aria-pressed={mode === "asymmetric"}
                onClick={() => {
                  setIsBlank(false);
                  setMode("asymmetric");
                  if (!asymPresets[preset]) setPreset("dishes-x-wines");
                  setRowIdsStr("");
                  setColIdsStr("");
                  setActive(null);
                }}
              >
                {t("explore.matrix.asymmetric")}
              </button>
              <button
                type="button"
                className="pill"
                aria-pressed={mode === "symmetric"}
                onClick={() => {
                  setIsBlank(false);
                  setMode("symmetric");
                  if (!presets[preset]) setPreset("mediterranean");
                  setIds("");
                  setActive(null);
                }}
              >
                {t("explore.matrix.symmetric")}
              </button>
            </div>

            <select className="field" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort order">
              <option value="family">{t("explore.matrix.sortFamily")}</option>
              <option value="affinity">{t("explore.matrix.sortAffinity")}</option>
              <option value="az">{t("explore.matrix.sortAz")}</option>
            </select>

            <button type="button" className="btn btn-secondary" onClick={handleClearBlank}>
              {t("explore.matrix.clearBlank")}
            </button>

            <PrintBriefButton label={t("explore.matrix.printMatrix")} />
          </div>

          {/* Presets Row */}
          <div className="matrix-toolbar-row">
            {mode === "asymmetric"
              ? Object.entries(asymPresets).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    className="pill"
                    aria-pressed={!isBlank && !rowIdsStr && !colIdsStr && preset === key}
                    onClick={() => {
                      setIsBlank(false);
                      setRowIdsStr("");
                      setColIdsStr("");
                      setPreset(key);
                      setActive(null);
                    }}
                  >
                    {p.label}
                  </button>
                ))
              : Object.entries(presets).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    className="pill"
                    aria-pressed={!isBlank && !ids && preset === key}
                    onClick={() => {
                      setIsBlank(false);
                      setIds("");
                      setPreset(key);
                      setActive(null);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
          </div>

          {/* Typeahead Builder Row */}
          <div className="matrix-toolbar-row">
            {mode === "asymmetric" ? (
              <>
                <GroupedTypeahead
                  placeholder={t("explore.matrix.addRowPlaceholder")}
                  options={index}
                  excludeIds={new Set(rows.map((f) => f.id))}
                  onSelect={addRow}
                />
                <GroupedTypeahead
                  placeholder={t("explore.matrix.addColPlaceholder")}
                  options={index}
                  excludeIds={new Set(cols.map((f) => f.id))}
                  onSelect={addCol}
                />
              </>
            ) : (
              <GroupedTypeahead
                placeholder={t("explore.matrix.addEntryPlaceholder")}
                options={index}
                excludeIds={new Set(rows.map((f) => f.id))}
                onSelect={addSymmetric}
              />
            )}

            <select
              className="field"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="">{t("search.allCategories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>{localizedFoodCategory(c, locale)}</option>
              ))}
            </select>
          </div>

          {/* Filter Bar: Pairing Tier + Allergen Exclusions */}
          <div className="matrix-toolbar-row matrix-filter-bar">
            <span className="matrix-filter-label">{t("explore.matrix.showLabel")}</span>
            {(
              [
                ["all", t("explore.matrix.filterAll")],
                ["curated", t("explore.matrix.filterCurated")],
                ["classic", t("pairing.tierClassic")],
                ["unexpected", t("pairing.tierUnexpected")],
                ["bridge", t("pairing.tierBridge")],
                ["clashes", `${t("explore.matrix.filterClashes")}${clashCount ? ` (${clashCount})` : ""}`],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`pill pill-sm ${val === "clashes" ? "pill-clash" : ""}`}
                aria-pressed={tierFilter === val}
                onClick={() => setTierFilter(val)}
              >
                {label}
              </button>
            ))}

            <div className="allergen-popover-wrap" ref={allergenPopoverRef}>
              <button
                type="button"
                className="pill pill-sm allergen-popover-trigger"
                aria-expanded={allergenPopoverOpen}
                aria-haspopup="dialog"
                title={EU_ALLERGEN_SOURCE}
                aria-pressed={excludedAllergens.length > 0}
                onClick={() => setAllergenPopoverOpen((v) => !v)}
              >
                <span>
                  {t("explore.matrixExcludeAllergens")}
                  {excludedAllergens.length > 0 ? ` · ${excludedAllergens.length}` : ""}
                </span>
                <span aria-hidden="true">{allergenPopoverOpen ? "▴" : "▾"}</span>
              </button>
              {allergenPopoverOpen ? (
                <div className="allergen-popover card" role="dialog" aria-label="Exclude EU 14 allergens">
                  <div className="allergen-popover-head">
                    <span className="kicker" style={{ margin: 0 }} title={EU_ALLERGEN_SOURCE}>
                      {t("explore.matrixExcludeAllergens")}
                    </span>
                    {excludedAllergens.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "2px 8px", fontSize: 12 }}
                        onClick={() => setExcludedAllergens([])}
                      >
                        {t("explore.matrix.clearAll")}
                      </button>
                    ) : null}
                  </div>
                  <div className="allergen-popover-grid">
                    {EU_ALLERGENS.map((al) => (
                      <button
                        key={al.id}
                        type="button"
                        className="pill pill-sm"
                        data-allergen={al.id}
                        aria-pressed={excludedAllergens.includes(al.id)}
                        onClick={() => toggleAllergen(al.id)}
                      >
                        {excludedAllergens.includes(al.id) ? "✕ " : ""}
                        {localizedAllergenLabel(al.id, locale)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {excludedAllergens.length > 0 ? (
              <div className="allergen-active-chips">
                {excludedAllergens.map((id) => {
                  const found = EU_ALLERGENS.find((a) => a.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="pill pill-sm"
                      aria-pressed="true"
                      onClick={() => toggleAllergen(id)}
                      title="Click to remove allergen exclusion"
                    >
                      ✕ {localizedAllergenLabel(id, locale)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Print-only header */}
      <div className="print-only-header">
        <h1>Aroma Concordance · {t("explore.matrixTitle")} — {activePresetLabel}</h1>
        <p>{t("explore.matrix.printLegend")}</p>
      </div>

      <div className="matrix-legend">
        <span className="legend-group">
          <strong>{t("explore.matrix.legendCurated")}</strong>
          {AFFINITY_RAMP.map((bg, i) => (
            <span
              key={i}
              className="legend-swatch"
              style={{ background: bg, color: RAMP_TEXT[i] }}
            >
              {i === 0 ? "0" : i === 5 ? "90+" : ""}
            </span>
          ))}
        </span>
        <span className="legend-group">
          <span className="legend-swatch legend-swatch--mol">·</span>
          <span>{t("explore.matrix.legendMolecular")}</span>
        </span>
        <span className="legend-group">
          <span className="legend-swatch legend-swatch--clash">!</span>
          <span>{t("explore.matrix.legendClash")}</span>
        </span>
      </div>

      <div className="matrix-layout">
        <MatrixTheadOffset />
        <div className="matrix-scroll">
          {finalRows.length === 0 || finalCols.length === 0 ? (
            <div className="card" style={{ padding: 28, textAlign: "center", maxWidth: 520, margin: "24px auto" }}>
              <p className="kicker" style={{ marginTop: 0 }}>{t("explore.matrix.blankCanvas")}</p>
              <p style={{ margin: "6px 0 0", color: "var(--ink-2)" }}>
                {mode === "asymmetric"
                  ? t("explore.matrix.blankAsymHelp")
                  : t("explore.matrix.blankSymHelp")}
              </p>
            </div>
          ) : (
            <table className="matrix-table" aria-label="Pairing matrix">
              <thead>
                <tr>
                  <th className="matrix-corner">
                    {mode === "asymmetric" ? (
                      <span style={{ fontSize: 11, color: "var(--ink-3)", fontWeight: 500 }}>
                        {t("explore.matrix.rowsColsCorner")}
                      </span>
                    ) : null}
                  </th>
                  {finalCols.map((col) => (
                    <th
                      key={col.id}
                      className={`matrix-col-head ${hover?.col === col.id ? "is-hi" : ""}`}
                    >
                      <div className="matrix-col-head-inner">
                        <Link href={lhref(`/foods/${col.id}`)}>{col.name}</Link>
                        <button
                          type="button"
                          className="matrix-remove-btn no-print"
                          aria-label={`Remove ${col.name} from columns`}
                          title={`Remove ${col.name}`}
                          onClick={() => (mode === "asymmetric" ? removeCol(col.id) : removeSymmetric(col.id))}
                        >
                          ×
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {finalRows.map((row) => (
                  <tr key={row.id}>
                    <th className={`matrix-row-head ${hover?.row === row.id ? "is-hi" : ""}`}>
                      <span className="matrix-row-head-inner">
                        <span
                          className="matrix-fam-dot"
                          style={{
                            background:
                              row.familyId && row.familyId in FAMILIES
                                ? FAMILIES[row.familyId as FamilyId].primary
                                : "var(--ink-3)",
                          }}
                        />
                        <Link href={lhref(`/foods/${row.id}`)}>{row.name}</Link>
                        <button
                          type="button"
                          className="matrix-remove-btn no-print"
                          aria-label={`Remove ${row.name} from rows`}
                          title={`Remove ${row.name}`}
                          onClick={() => (mode === "asymmetric" ? removeRow(row.id) : removeSymmetric(row.id))}
                        >
                          ×
                        </button>
                      </span>
                    </th>
                    {finalCols.map((col) => {
                      const cell = lookup(row.id, col.id);
                      const passes = cellPassesFilter(cell);
                      const isSelf = cell?.self;
                      const isClash = Boolean(cell?.avoid);
                      const isCurated = Boolean(cell?.pairing);
                      const isMolOnly = !isSelf && !isCurated && !isClash && (cell?.sharedCount ?? 0) > 0;
                      const step = isCurated ? rampStep(cell?.affinityScore ?? 0, 100) : 0;
                      const isSelected = active?.rowId === row.id && active?.colId === col.id;

                      let bg: string = AFFINITY_RAMP[0];
                      let fg: string = RAMP_TEXT[0];
                      if (isSelf) {
                        bg = "var(--paper-sunk)";
                        fg = "var(--ink-3)";
                      } else if (isClash) {
                        bg = "#FCE8E6";
                        fg = "#9E1F1A";
                      } else if (isCurated) {
                        bg = AFFINITY_RAMP[step];
                        fg = RAMP_TEXT[step];
                      } else if (isMolOnly) {
                        bg = "var(--paper)";
                        fg = "var(--ink-2)";
                      }

                      return (
                        <td key={col.id} className="matrix-td">
                          <button
                            type="button"
                            className={[
                              "matrix-cell",
                              isSelf ? "matrix-cell--self" : "",
                              isClash ? "matrix-cell--clash" : "",
                              isCurated ? "matrix-cell--curated" : "",
                              isMolOnly ? "matrix-cell--mol" : "",
                              !isSelf && !isCurated && !isClash && !isMolOnly ? "matrix-cell--empty" : "",
                              isSelected ? "is-selected" : "",
                              !passes ? "is-dimmed" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            style={{ background: bg, color: fg }}
                            onMouseEnter={() => setHover({ row: row.id, col: col.id })}
                            onMouseLeave={() => setHover(null)}
                            onClick={() => cell && setActive(cell)}
                            aria-label={`${row.name} and ${col.name}: ${isClash ? "Structural clash" : isCurated ? `Curated score ${cell?.affinityScore}` : isMolOnly ? `${cell?.sharedCount} shared molecules` : "no direct link"}`}
                          >
                            {isSelf ? (
                              "—"
                            ) : isClash ? (
                              <span className="matrix-clash-glyph" title={cell?.avoid?.clashType || "Avoid / Clash"}>!</span>
                            ) : isCurated ? (
                              <span className="tnum">{cell?.affinityScore}</span>
                            ) : isMolOnly ? (
                              <span className="matrix-mol-glyph tnum" title={`${cell?.sharedCount} shared aromatic molecules (uncurated)`}>
                                ·{cell?.sharedCount}
                              </span>
                            ) : (
                              ""
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Inspector Drawer */}
        {active ? (
          <aside className="card matrix-inspector" aria-label="Cell inspector">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <div>
                <p className="kicker" style={{ margin: 0 }}>
                  {active.self
                    ? "Self profile"
                    : active.avoid
                      ? "Structural clash · Avoid"
                      : active.pairing
                        ? "Curated pairing"
                        : active.sharedCount > 0
                          ? "Molecular overlap only (uncurated)"
                          : "No direct link"}
                </p>
                <h3 style={{ margin: "4px 0 0", fontSize: 19 }}>
                  <Link href={lhref(`/foods/${active.rowId}`)}>{foodLookup.get(active.rowId)?.name ?? active.rowId}</Link>
                  {!active.self ? (
                    <>
                      {" × "}
                      <Link href={lhref(`/foods/${active.colId}`)}>{foodLookup.get(active.colId)?.name ?? active.colId}</Link>
                    </>
                  ) : null}
                </h3>
              </div>
              <button
                type="button"
                className="pill no-print"
                onClick={() => setActive(null)}
                aria-label="Close inspector"
                style={{ minHeight: 32, padding: "2px 10px" }}
              >
                ×
              </button>
            </div>

            {active.avoid ? (
              <div className="clash-callout" style={{ marginTop: 14 }}>
                <div className="clash-callout-head">
                  <span className="clash-badge">{t("pairing.badgeClash")}</span>
                  {active.avoid.clashType ? <span className="clash-type">{active.avoid.clashType}</span> : null}
                  {active.avoid.severity ? <span className="clash-sev">{active.avoid.severity === "strong-clash" ? t("food.severityStrongClash") : active.avoid.severity === "caution" ? t("food.severityCaution") : active.avoid.severity}</span> : null}
                </div>
                <p style={{ margin: "8px 0 0", fontSize: 14, color: "var(--ink)" }}>
                  {active.avoid.reason || active.avoid.rationale || active.avoid.mechanism || "Structural or sensory conflict."}
                </p>
                {active.avoid.mitigation ? (
                  <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--ink-2)" }}>
                    <strong>{t("pairing.mitigation")}</strong> {active.avoid.mitigation}
                  </p>
                ) : null}
              </div>
            ) : null}

            {active.pairing ? (
              <div style={{ marginTop: 14 }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                  <span className={`badge badge-${active.pairing.pairingType}`}>{localizedPairingType(active.pairing.pairingType, locale)}</span>
                  {active.pairing.tier ? (
                    <span className={`badge badge-tier-${active.pairing.tier}`}>{localizedPairingTier(active.pairing.tier, locale)}</span>
                  ) : null}
                  <span className="tnum" style={{ fontWeight: 600, fontSize: 14, marginLeft: "auto" }}>
                    {t("pairing.affinity", { score: active.affinityScore })}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 14.5, color: "var(--ink)" }}>{active.pairing.rationale}</p>
              </div>
            ) : !active.self && !active.avoid && active.sharedCount > 0 ? (
              <p style={{ marginTop: 12, fontSize: 13.5, color: "var(--ink-2)" }}>
                {t("explore.matrix.molecularNote", { count: active.sharedCount, score: active.molecularScore ?? active.affinityScore })}
              </p>
            ) : null}

            {active.shared.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="kicker" style={{ margin: "0 0 8px" }}>
                  {active.self ? t("explore.network.keyCompounds", { count: active.shared.length }) : `${t("spotlight.sharedMolecules")} (${active.shared.length})`}
                </p>
                <ul className="matrix-shared-list">
                  {active.shared.slice(0, 10).map((c) => (
                    <li key={c.id}>
                      <Link href={lhref(`/compounds/${c.id}`)}>{c.name}</Link>
                      <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>
                        <Formula value={c.formula} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!active.self ? (
              <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }} className="no-print">
                <Link
                  className="btn btn-primary"
                  href={lhref(`/explore/compare?foods=${active.rowId},${active.colId}`)}
                >
                  {t("explore.matrix.compareSideBySide")}
                </Link>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
