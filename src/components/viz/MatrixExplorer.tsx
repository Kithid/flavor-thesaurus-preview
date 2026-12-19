"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiMatrix, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { AFFINITY_RAMP, RAMP_TEXT, FAMILIES, rampStep, type FamilyId } from "@/lib/families";
import { Formula } from "@/components/Formula";
import { PlainCanvas } from "@/components/PlainCanvas";
import type { PairingTier, Source } from "@/lib/types";

type Food = { id: string; name: string; familyId?: string | null; category: string };
type Cell = {
  rowId: string;
  colId: string;
  sharedCount: number;
  affinityScore: number;
  shared: { id: string; name: string; formula: string; casNumber: string }[];
  pairing: { pairingType: string; tier?: PairingTier; affinityScore?: number; rationale: string; source: Source } | null;
  self: boolean;
};

export function MatrixExplorer({ initialIds }: { initialIds?: string }) {
  const sp = useSearchParams();
  const [preset, setPreset] = useState(sp.get("preset") ?? "mediterranean");
  const [ids, setIds] = useState(sp.get("ids") ?? initialIds ?? "");
  const [foods, setFoods] = useState<Food[]>([]);
  const [cells, setCells] = useState<Cell[][]>([]);
  const [index, setIndex] = useState<Food[]>([]);
  const [presets, setPresets] = useState<Record<string, { label: string }>>({});
  const [pick, setPick] = useState("");
  const [active, setActive] = useState<Cell | null>(null);
  const [sort, setSort] = useState<"family" | "affinity" | "az">("family");
  const [hover, setHover] = useState<{ row: string; col: string } | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiMatrix({
        ids: ids ? ids.split(",").filter(Boolean) : undefined,
        preset: ids ? undefined : preset,
      });
      setFoods(d.foods);
      setCells(d.cells as Cell[][]);
      setIndex(d.foodsIndex);
      setPresets(d.presets);
      return;
    }
    const params = new URLSearchParams();
    if (ids) params.set("ids", ids);
    else params.set("preset", preset);
    fetch(`/api/matrix?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setFoods(d.foods ?? []);
        setCells(d.cells ?? []);
        setIndex(d.foodsIndex ?? []);
        setPresets(d.presets ?? {});
      });
  }, [preset, ids]);

  const lookup = (row: string, col: string) => cells.flat().find((c) => c.rowId === row && c.colId === col);

  const ordered = useMemo(() => {
    const copy = [...foods];
    const affinity = (id: string) =>
      cells
        .flat()
        .filter((c) => !c.self && (c.rowId === id || c.colId === id))
        .reduce((sum, c) => sum + (c.affinityScore ?? 0), 0);
    if (sort === "az") copy.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "affinity") copy.sort((a, b) => affinity(b.id) - affinity(a.id) || a.name.localeCompare(b.name));
    else copy.sort((a, b) => (a.familyId ?? "").localeCompare(b.familyId ?? "") || a.name.localeCompare(b.name));
    return copy;
  }, [foods, cells, sort]);

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="toolbar matrix-toolbar">
        <div className="mobile-controls-row">
          <span className="pill" aria-pressed="true" style={{ cursor: "default" }}>
            {ids ? `Custom (${foods.length})` : (presets[preset]?.label ?? preset)}
          </span>
          <button
            type="button"
            className="pill mobile-controls-toggle"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            <span>Filters &amp; Controls</span>
            <span aria-hidden="true">{mobileFiltersOpen ? "▴" : "▾"}</span>
          </button>
        </div>
        <div className={`matrix-toolbar-controls ${mobileFiltersOpen ? "is-open" : ""}`}>
          {Object.entries(presets).map(([id, p]) => (
            <button key={id} className="pill" aria-pressed={!ids && preset === id} onClick={() => { setIds(""); setPreset(id); }}>
              {p.label}
            </button>
          ))}
          <select className="field" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Add a food…</option>
            {index.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <button
            className="btn btn-secondary"
            onClick={() => {
              if (!pick) return;
              const next = [...new Set([...(ids ? ids.split(",") : foods.map((f) => f.id)), pick])];
              setIds(next.join(","));
            }}
          >
            Add
          </button>
          <select className="field" value={sort} onChange={(e) => setSort(e.target.value as "family" | "affinity" | "az")}>
            <option value="family">Sort by family</option>
            <option value="affinity">Sort by affinity</option>
            <option value="az">Sort A–Z</option>
          </select>
        </div>
      </div>
      <div className="wrap" style={{ padding: "24px 0 48px" }}>
        <p className="kicker">Pairing matrix</p>
        <h1 className="page-title">Culinary &amp; molecular affinity, at a glance</h1>
        <p className="score-caption" style={{ marginBottom: 4 }}>
          Each cell scores combined culinary pairing strength and shared volatile compounds (0–100). Click any cell to inspect.
        </p>
        <div className="matrix-scroll">
          <table>
            <thead>
              <tr>
                <th />
                {ordered.map((f) => (
                  <th key={f.id} className={hover?.col === f.id ? "is-hot" : undefined}>
                    <div className="matrix-col-wrap">
                      <span className="matrix-col-label">
                        <span
                          className="matrix-family-bar"
                          style={{
                            background: f.familyId && f.familyId in FAMILIES ? FAMILIES[f.familyId as FamilyId].primary : "#CFC4B3",
                          }}
                        />
                        {f.name}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordered.map((row) => (
                <tr key={row.id} className={hover?.row === row.id ? "is-hot" : undefined}>
                  <th className={hover?.row === row.id ? "is-hot" : undefined}>
                    <span
                      className="matrix-family-bar"
                      style={{
                        background: row.familyId && row.familyId in FAMILIES ? FAMILIES[row.familyId as FamilyId].primary : "#CFC4B3",
                      }}
                    />
                    {row.name}
                  </th>
                  {ordered.map((col) => {
                    const cell = lookup(row.id, col.id);
                    const score = cell?.self ? 0 : (cell?.affinityScore ?? 0);
                    const step = cell?.self ? 0 : rampStep(score, 100);
                    const empty = !cell || (!cell.self && score === 0);
                    const mark = cell?.pairing
                      ? (cell.pairing.pairingType as "harmonic" | "contrasting" | "bridge")
                      : null;
                    const hot = hover && (hover.row === row.id || hover.col === col.id);
                    return (
                      <td
                        key={col.id}
                        className={hot ? "is-hot" : undefined}
                        onMouseEnter={() => setHover({ row: row.id, col: col.id })}
                        onMouseLeave={() => setHover(null)}
                      >
                        <button
                          className={`matrix-cell ${active?.rowId === row.id && active?.colId === col.id ? "active" : ""}`}
                          style={{
                            background: cell?.self
                              ? "var(--paper-sunk)"
                              : empty
                                ? "repeating-linear-gradient(45deg, #FFFDF9, #FFFDF9 4px, #E4DCCF 4px, #E4DCCF 5px)"
                                : AFFINITY_RAMP[step],
                            color: cell?.self ? "var(--ink-3)" : RAMP_TEXT[step],
                          }}
                          onClick={() => cell && setActive(cell)}
                          title={`${row.name} × ${col.name} · Affinity ${score}/100 · ${cell?.sharedCount ?? 0} shared compounds${mark ? ` · ${mark} pairing` : ""}`}
                        >
                          {cell && !cell.self ? (score > 0 ? score : "·") : "—"}
                          {mark ? <span className={`matrix-mark matrix-mark-${mark}`} aria-label={mark} /> : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="matrix-legend">
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {AFFINITY_RAMP.map((hex, i) => (
              <span key={hex} style={{ width: 24, height: 14, background: hex, border: "1px solid var(--hairline)" }} title={`Affinity tier ${i}`} />
            ))}
          </div>
          <span>Combined culinary + molecular affinity (0–100)</span>
          <span className="matrix-legend-mark"><i className="matrix-mark matrix-mark-harmonic" /> Harmonic (shared aromas reinforce)</span>
          <span className="matrix-legend-mark"><i className="matrix-mark matrix-mark-contrasting" /> Contrasting (opposing notes balance)</span>
          <span className="matrix-legend-mark"><i className="matrix-mark matrix-mark-bridge" /> Bridge (links two distinct profiles)</span>
          <span className="matrix-legend-mark"><i className="matrix-hatch-swatch" /> Hatched = no documented pairing or shared volatile compound yet</span>
        </div>
        {active ? (
          <div className="card" style={{ marginTop: 24, maxWidth: 480 }}>
            <h3 style={{ marginTop: 0 }}>
              {foods.find((f) => f.id === active.rowId)?.name} × {foods.find((f) => f.id === active.colId)?.name}
            </h3>
            <div style={{ display: "flex", gap: 24, alignItems: "baseline", marginBottom: 12 }}>
              <div>
                <p className="data" style={{ fontSize: 36, margin: 0 }}>{active.self ? "—" : active.affinityScore}</p>
                <p className="score-caption" style={{ margin: 0 }}>Combined affinity / 100</p>
              </div>
              <div>
                <p className="data" style={{ fontSize: 28, margin: 0, color: "var(--ink-2)" }}>{active.sharedCount}</p>
                <p className="score-caption" style={{ margin: 0 }}>Shared volatile molecules</p>
              </div>
            </div>
            {active.pairing ? (
              <p>
                <span className={`badge badge-${active.pairing.pairingType}`}>{active.pairing.pairingType}</span>{" "}
                {active.pairing.tier && active.pairing.tier.toLowerCase() !== String(active.pairing.pairingType).toLowerCase() ? (
                  <span className="badge" style={{ background: "var(--tint)", color: "var(--ink)", marginRight: 6 }}>
                    {active.pairing.tier}
                  </span>
                ) : null}
                {active.pairing.rationale}
              </p>
            ) : (
              <p style={{ color: "var(--ink-3)" }}>
                {active.sharedCount > 0
                  ? "Affinity scored from shared aromatic compounds (no curated culinary pairing note yet)."
                  : "No curated pairing or shared volatile compounds recorded."}
              </p>
            )}
            {active.shared.length ? (
              <ul style={{ paddingLeft: 18 }}>
                {active.shared.map((c) => (
                  <li key={c.id} className="mono" style={{ fontSize: 13.5 }}>
                    <Link href={`/compounds/${c.id}`}>{c.name}</Link> · <Formula value={c.formula} />
                  </li>
                ))}
              </ul>
            ) : null}
            {!active.self ? (
              <Link href={`/explore/compare?foods=${active.rowId},${active.colId}`}>Compare side by side →</Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
