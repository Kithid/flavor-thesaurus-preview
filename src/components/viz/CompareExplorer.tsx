"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiCatalog, apiCompare, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { FamilyChip } from "@/components/FamilyChip";
import { FamilyGlyph } from "@/components/FamilyGlyph";
import { CustomFields } from "@/components/CustomFields";
import { SensoryFalloffOverlay } from "./SensoryFalloffChart";
import type { BridgeSuggestion, CustomFieldValue, FamilyScore, FoodSubstitution, PairingTier, PersistenceCurve, Source } from "@/lib/types";

type ComparedCompound = {
  id: string;
  name: string;
  formula: string;
  casNumber: string;
  sensoryTags?: string[];
  sensoryDescriptors?: string[];
};

type Item = {
  id: string;
  name: string;
  kicker: string;
  dek: string;
  familyId: string | null;
  profile: FamilyScore[];
  compounds: ComparedCompound[];
  techniques?: { id: string; name: string }[];
  foods?: { id: string; name: string }[];
  substitutions?: FoodSubstitution[];
  customFields: CustomFieldValue[];
  persistenceCurve?: PersistenceCurve;
};

type Catalog = {
  foods: { id: string; name: string }[];
  compounds: { id: string; name: string }[];
};

export function CompareExplorer({ initialKind, initialIds }: { initialKind?: string; initialIds?: string }) {
  const sp = useSearchParams();
  const spFoods = sp.get("foods");
  const spKind = spFoods ? "food" : (sp.get("kind") ?? initialKind);
  const spIds = spFoods ?? sp.get("ids") ?? initialIds;
  const [kind, setKind] = useState<"food" | "compound">(spKind === "compound" ? "compound" : "food");
  const [ids, setIds] = useState(
    (spIds ?? (spKind === "compound" ? "vanillin,linalool" : "strawberry,sweet-basil")).split(",").filter(Boolean),
  );
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [data, setData] = useState<{
    items: Item[];
    sharedCompoundIds?: string[];
    pairings?: {
      a: string;
      b: string;
      pairing: { pairingType: string; tier?: PairingTier; affinityScore?: number; rationale: string; source: Source } | null;
      shared: { id: string; name: string }[];
      bridges?: BridgeSuggestion[];
    }[];
  } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [expandedPairs, setExpandedPairs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiCatalog();
      setCatalog({ foods: d.foods, compounds: d.compounds });
      return;
    }
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => setCatalog({ foods: d.foods ?? [], compounds: d.compounds ?? [] }));
  }, []);

  // Sync URL query params (?foods=id1,id2 for foods, ?kind=compound&ids=... for compounds)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (kind === "food") {
      url.searchParams.delete("kind");
      url.searchParams.delete("ids");
      if (ids.length) url.searchParams.set("foods", ids.join(","));
      else url.searchParams.delete("foods");
    } else {
      url.searchParams.delete("foods");
      url.searchParams.set("kind", "compound");
      if (ids.length) url.searchParams.set("ids", ids.join(","));
      else url.searchParams.delete("ids");
    }
    window.history.replaceState(null, "", url.toString());
  }, [kind, ids]);

  useEffect(() => {
    if (ids.length < 2) {
      setData(null);
      return;
    }
    if (IS_STATIC_EXPORT) {
      try {
        setData(apiCompare(kind, ids) as typeof data);
        setError("");
      } catch (err) {
        setData(null);
        setError(err instanceof Error ? err.message : "Compare failed.");
      }
      return;
    }
    fetch(`/api/compare?kind=${kind}&ids=${ids.join(",")}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? "Compare failed.");
        setData(body);
        setError("");
      })
      .catch((err: Error) => {
        setData(null);
        setError(err.message);
      });
  }, [kind, ids]);

  // Shared union of active families across all compared cards, sorted highest max score first
  const alignedFamilyIds = useMemo(() => {
    if (!data?.items?.length) return [] as FamilyId[];
    const maxByFamily = new Map<FamilyId, number>();
    for (const fid of WHEEL_ORDER) {
      let m = 0;
      for (const item of data.items) {
        const score = item.profile.find((p) => p.familyId === fid)?.score ?? 0;
        if (score > m) m = score;
      }
      if (m > 0.005) maxByFamily.set(fid, m);
    }
    return [...maxByFamily.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([fid]) => fid);
  }, [data]);

  const shared = new Set(data?.sharedCompoundIds ?? []);
  const nameOf = (id: string) => data?.items.find((item) => item.id === id)?.name ?? id;

  function resolveDraft(value: string) {
    const needle = value.trim().toLowerCase();
    const pool = kind === "food" ? catalog?.foods ?? [] : catalog?.compounds ?? [];
    return (
      pool.find((item) => item.id === needle || item.name.toLowerCase() === needle) ??
      pool.find((item) => item.name.toLowerCase().startsWith(needle)) ??
      null
    );
  }

  function addDraft() {
    const match = resolveDraft(draft);
    if (!match) {
      setError(`No ${kind} matches “${draft.trim()}”.`);
      return;
    }
    if (ids.includes(match.id)) {
      setError(`${match.name} is already in the comparison.`);
      return;
    }
    if (ids.length >= 4) {
      setError("Compare up to four entries.");
      return;
    }
    setIds([...ids, match.id]);
    setDraft("");
    setError("");
  }

  function addById(newId: string) {
    if (ids.includes(newId) || ids.length >= 4) return;
    setIds([...ids, newId]);
    setError("");
  }

  return (
    <div className="editorial section">
      <p className="kicker">Side-by-side comparison</p>
      <h1 className="page-title">Two to four, in the same light</h1>
      <div className="toolbar" style={{ paddingLeft: 0, background: "transparent", border: 0 }}>
        <button className="pill" aria-pressed={kind === "food"} onClick={() => { setKind("food"); setIds(["strawberry", "sweet-basil"]); setError(""); }}>Foods</button>
        <button className="pill" aria-pressed={kind === "compound"} onClick={() => { setKind("compound"); setIds(["linalool", "geraniol"]); setError(""); }}>Compounds</button>
        <input
          className="field"
          style={{ minWidth: 236, flex: "0 1 280px" }}
          placeholder={kind === "food" ? "Add ingredient, e.g. tomato" : "Add compound, e.g. vanillin"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addDraft();
            }
          }}
        />
        <button className="btn btn-secondary" onClick={addDraft}>Add</button>
        <button className="btn btn-ghost" onClick={() => { setIds([]); setData(null); setError(""); }}>Clear</button>
      </div>
      {ids.length ? (
        <div className="compare-selected">
          {ids.map((id) => (
            <button
              key={id}
              className="pill"
              onClick={() => setIds(ids.filter((item) => item !== id))}
            >
              {nameOf(id)} ×
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p className="compare-error">{error}</p> : null}
      {data?.items && data.items.length >= 2 ? (
        <>
          <SensoryFalloffOverlay
            series={data.items
              .filter((item) => item.persistenceCurve && item.persistenceCurve.points?.length >= 2)
              .map((item) => ({ id: item.id, name: item.name, curve: item.persistenceCurve! }))}
          />
          <div className="compare-grid" style={{ marginTop: 24 }}>
            {data.items.map((item) => (
              <article className="dossier" key={item.id}>
                <div
                  className="dossier-bar"
                  style={{
                    background: item.familyId && item.familyId in FAMILIES ? FAMILIES[item.familyId as FamilyId].primary : "var(--accent)",
                  }}
                />
                <p className="kicker">{item.kicker}</p>
                <h2 style={{ margin: "4px 0 8px" }}>
                  <Link href={kind === "food" ? `/foods/${item.id}` : `/compounds/${item.id}`}>{item.name}</Link>
                </h2>
                <p style={{ color: "var(--ink-2)", fontSize: 14.5 }}>{item.dek}</p>
                <FamilyChip familyId={item.familyId} />

                <p className="kicker" style={{ marginTop: 20 }}>Aligned flavor profile</p>
                <div style={{ display: "grid", gap: 6 }}>
                  {alignedFamilyIds.map((fid) => {
                    const entry = item.profile.find((p) => p.familyId === fid);
                    const score = entry?.score ?? 0;
                    const pct = Math.round(score * 100);
                    const fam = FAMILIES[fid];
                    return (
                      <div
                        key={fid}
                        onMouseEnter={() => setHover(fid)}
                        onMouseLeave={() => setHover(null)}
                        style={{
                          fontSize: 12.5,
                          background: hover === fid ? "var(--tint)" : "transparent",
                          borderRadius: 4,
                          padding: "2px 4px",
                          opacity: pct > 0 ? 1 : 0.45,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                            <FamilyGlyph familyId={fid} size={13} />
                            <span>{fam.name}</span>
                          </span>
                          <span className="tnum">{pct > 0 ? pct : "—"}</span>
                        </div>
                        <div style={{ height: 5, background: "var(--paper-sunk)", borderRadius: 99, marginTop: 3 }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              background: fam.primary,
                              borderRadius: 99,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="kicker" style={{ marginTop: 20 }}>Key aromatic compounds</p>
                <ul className="compare-compound-list">
                  {item.compounds.map((c) => {
                    const tags = (c.sensoryTags?.length ? c.sensoryTags : c.sensoryDescriptors ?? []).slice(0, 3);
                    const isShared = shared.has(c.id);
                    return (
                      <li
                        key={c.id}
                        style={{
                          fontWeight: isShared ? 600 : 400,
                          background: isShared ? "var(--accent-tint)" : "transparent",
                          padding: "4px 6px",
                          borderRadius: 6,
                        }}
                      >
                        <Link href={`/compounds/${c.id}`}>{c.name}</Link>
                        {tags.length ? (
                          <span style={{ display: "block", fontSize: 12, color: "var(--ink-3)", fontWeight: 400 }}>
                            {tags.join(" · ")}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>

                {item.techniques?.length ? (
                  <>
                    <p className="kicker">Techniques</p>
                    <p style={{ fontSize: 14 }}>{item.techniques.map((t) => t.name).join(" · ")}</p>
                  </>
                ) : null}

                {item.substitutions?.length ? (
                  <>
                    <p className="kicker">Substitutions</p>
                    <ul style={{ paddingLeft: 18, fontSize: 13.5, margin: "4px 0 0" }}>
                      {item.substitutions.map((s, idx) => (
                        <li key={idx}>
                          {s.foodId ? <Link href={`/foods/${s.foodId}`}>{s.substitute}</Link> : <strong>{s.substitute}</strong>}
                          {" — "}{s.note}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                <CustomFields fields={item.customFields} />
              </article>
            ))}
          </div>

          {data.pairings && data.pairings.length > 0 ? (
            <div style={{ marginTop: 24 }}>
              {data.items.length >= 3 ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <p className="kicker" style={{ margin: 0 }}>Pairwise breakdown ({data.pairings.length} pairs)</p>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "4px 10px", fontSize: 13 }}
                    onClick={() => {
                      const keys = data.pairings!.map((pair) => `${pair.a}-${pair.b}`);
                      const allOpen = keys.every((k) => expandedPairs[k]);
                      const next: Record<string, boolean> = {};
                      for (const k of keys) next[k] = !allOpen;
                      setExpandedPairs(next);
                    }}
                  >
                    {data.pairings.every((pair) => expandedPairs[`${pair.a}-${pair.b}`]) ? "Collapse all" : "Expand all"}
                  </button>
                </div>
              ) : null}
              {data.pairings.map((p) => {
                const pairKey = `${p.a}-${p.b}`;
                const isCollapsible = data.items.length >= 3;
                const isOpen = isCollapsible ? Boolean(expandedPairs[pairKey]) : true;
                const itemA = data.items.find((i) => i.id === p.a);
                const itemB = data.items.find((i) => i.id === p.b);
                const subs = [
                  ...(itemA?.substitutions ?? []).map((s) => ({ forFood: itemA!.name, ...s })),
                  ...(itemB?.substitutions ?? []).map((s) => ({ forFood: itemB!.name, ...s })),
                ];
                return (
                  <div className="card compare-pair-card" key={pairKey} style={{ marginTop: 12 }}>
                    {isCollapsible ? (
                      <button
                        type="button"
                        className="compare-pair-toggle"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedPairs((cur) => ({ ...cur, [pairKey]: !cur[pairKey] }))}
                      >
                        <span className="compare-pair-title">{nameOf(p.a)} × {nameOf(p.b)}</span>
                        <span className="compare-pair-summary">
                          {p.pairing ? (
                            <>
                              <span className={`badge badge-${p.pairing.pairingType}`}>{p.pairing.pairingType}</span>
                              {typeof p.pairing.affinityScore === "number" ? (
                                <span className="tnum" style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                                  {p.pairing.affinityScore}/100
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                              {p.shared.length} shared · {p.bridges?.length ?? 0} bridges
                            </span>
                          )}
                          <span aria-hidden="true" style={{ fontSize: 14, color: "var(--ink-2)" }}>{isOpen ? "▾" : "▸"}</span>
                        </span>
                      </button>
                    ) : (
                      <h3 style={{ marginTop: 0 }}>{nameOf(p.a)} × {nameOf(p.b)}</h3>
                    )}
                    {isOpen ? (
                      <div style={{ marginTop: isCollapsible ? 12 : 0 }}>
                {p.pairing ? (
                  <p style={{ margin: 0 }}>
                    <span className={`badge badge-${p.pairing.pairingType}`}>{p.pairing.pairingType}</span>{" "}
                    {p.pairing.tier && p.pairing.tier.toLowerCase() !== String(p.pairing.pairingType).toLowerCase() ? (
                      <span className="badge" style={{ background: "var(--tint)", color: "var(--ink)", marginRight: 6 }}>
                        {p.pairing.tier}
                      </span>
                    ) : null}
                    {typeof p.pairing.affinityScore === "number" ? (
                      <span className="tnum" style={{ fontSize: 13, color: "var(--ink-3)", marginRight: 8 }}>
                        Affinity {p.pairing.affinityScore}/100
                      </span>
                    ) : null}
                    {p.pairing.rationale}
                  </p>
                ) : (
                  <>
                    <p style={{ color: "var(--ink-2)" }}>
                      No direct curated pairing between {nameOf(p.a)} and {nameOf(p.b)}.{" "}
                      Shared molecules: {p.shared.map((c) => c.name).join(", ") || "none"}.
                    </p>
                    {p.bridges && p.bridges.length > 0 ? (
                      <div style={{ marginTop: 14 }}>
                        <p className="kicker" style={{ marginBottom: 8 }}>Suggested bridge ingredients</p>
                        <div className="grid-2" style={{ gap: 10 }}>
                          {p.bridges.map((b) => (
                            <div
                              key={b.foodId}
                              style={{
                                border: "1px solid var(--hairline)",
                                borderRadius: 8,
                                padding: "10px 12px",
                                background: "var(--canvas)",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                                <Link href={`/foods/${b.foodId}`} style={{ fontWeight: 600 }}>
                                  {b.name}
                                </Link>
                                {ids.length < 4 && !ids.includes(b.foodId) ? (
                                  <button
                                    type="button"
                                    className="pill"
                                    style={{ padding: "2px 8px", fontSize: 12 }}
                                    onClick={() => addById(b.foodId)}
                                  >
                                    + Add bridge
                                  </button>
                                ) : null}
                              </div>
                              <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "4px 0 0" }}>{b.reason}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {subs.length > 0 ? (
                      <div style={{ marginTop: 14 }}>
                        <p className="kicker" style={{ marginBottom: 6 }}>Substitution notes</p>
                        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: "var(--ink-2)" }}>
                          {subs.slice(0, 4).map((s, idx) => (
                            <li key={idx}>
                              For <strong>{s.forFood}</strong>:{" "}
                              {s.foodId ? <Link href={`/foods/${s.foodId}`}>{s.substitute}</Link> : <strong>{s.substitute}</strong>}
                              {" — "}{s.note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </>
                )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </>
      ) : (
        <p style={{ color: "var(--ink-3)" }}>Choose at least two entries to compare side by side.</p>
      )}
    </div>
  );
}
