"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiMatrix, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { AFFINITY_RAMP, RAMP_TEXT, FAMILIES, rampStep, type FamilyId } from "@/lib/families";
import { Formula } from "@/components/Formula";
import { SourceCite } from "@/components/SourceCite";
import { PlainCanvas } from "@/components/PlainCanvas";
import type { Source } from "@/lib/types";

type Food = { id: string; name: string; familyId?: string | null; category: string };
type Cell = {
  rowId: string;
  colId: string;
  sharedCount: number;
  shared: { id: string; name: string; formula: string; casNumber: string }[];
  pairing: { pairingType: string; rationale: string; source: Source } | null;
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
      cells.flat().filter((c) => !c.self && (c.rowId === id || c.colId === id)).reduce((sum, c) => sum + c.sharedCount, 0);
    if (sort === "az") copy.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "affinity") copy.sort((a, b) => affinity(b.id) - affinity(a.id) || a.name.localeCompare(b.name));
    else copy.sort((a, b) => (a.familyId ?? "").localeCompare(b.familyId ?? "") || a.name.localeCompare(b.name));
    return copy;
  }, [foods, cells, sort]);

  const max = Math.max(1, ...cells.flat().filter((c) => !c.self).map((c) => c.sharedCount));

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="toolbar">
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
      <div className="wrap" style={{ padding: "24px 0 48px" }}>
        <p className="kicker">Pairing matrix</p>
        <h1 className="page-title">Shared molecules, at a glance</h1>
        <div className="matrix-scroll">
          <table>
            <thead>
              <tr>
                <th />
                {ordered.map((f) => (
                  <th key={f.id} className={hover?.col === f.id ? "is-hot" : undefined}>
                    <span className="matrix-col-label">
                      <span
                        className="matrix-family-bar"
                        style={{
                          background: f.familyId && f.familyId in FAMILIES ? FAMILIES[f.familyId as FamilyId].primary : "#CFC4B3",
                        }}
                      />
                      {f.name}
                    </span>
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
                    const step = cell?.self ? 0 : rampStep(cell?.sharedCount ?? 0, max);
                    const empty = !cell || (!cell.self && cell.sharedCount === 0 && !cell.pairing);
                    const mark = cell?.pairing?.pairingType === "contrasting" || cell?.pairing?.pairingType === "bridge"
                      ? cell.pairing.pairingType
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
                            background: empty
                              ? "repeating-linear-gradient(45deg, #FFFDF9, #FFFDF9 4px, #E4DCCF 4px, #E4DCCF 5px)"
                              : AFFINITY_RAMP[step],
                            color: RAMP_TEXT[step],
                          }}
                          onClick={() => cell && setActive(cell)}
                          title={`${row.name} × ${col.name}${mark ? ` · ${mark}` : ""}`}
                        >
                          {cell && !cell.self ? cell.sharedCount : ""}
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
          {AFFINITY_RAMP.map((hex, i) => (
            <span key={hex} style={{ width: 28, height: 16, background: hex, border: "1px solid var(--hairline)" }} title={`${i} shared compounds`} />
          ))}
          <span>Shared-compound count, from fewer overlaps to more</span>
          <span className="matrix-legend-mark"><i className="matrix-mark matrix-mark-contrasting" /> Contrasting pair</span>
          <span className="matrix-legend-mark"><i className="matrix-mark matrix-mark-bridge" /> Bridge pair</span>
        </div>
        {active ? (
          <div className="card" style={{ marginTop: 24, maxWidth: 420 }}>
            <h3>
              {foods.find((f) => f.id === active.rowId)?.name} × {foods.find((f) => f.id === active.colId)?.name}
            </h3>
            <p className="data" style={{ fontSize: 40 }}>{active.sharedCount}</p>
            <p className="score-caption">Shared-compound count</p>
            {active.pairing ? (
              <>
                <p>
                  <span className={`badge badge-${active.pairing.pairingType}`}>{active.pairing.pairingType}</span>{" "}
                  {active.pairing.rationale}
                </p>
                <SourceCite source={active.pairing.source} />
              </>
            ) : (
              <p style={{ color: "var(--ink-3)" }}>No curated pairing note; overlap is computed from shared compounds.</p>
            )}
            <ul>
              {active.shared.map((c) => (
                <li key={c.id} className="mono">
                  <Link href={`/compounds/${c.id}`}>{c.name}</Link> · <Formula value={c.formula} /> · {c.casNumber}
                </li>
              ))}
            </ul>
            <Link href={`/explore/compare?kind=food&ids=${active.rowId},${active.colId}`}>Compare side by side →</Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
