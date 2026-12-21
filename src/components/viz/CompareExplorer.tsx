"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiCatalog, apiCompare, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { useLocale, useLocaleHref, useT } from "@/components/LocaleContext";
import { localizedFamilyName, localizedPairingTier, localizedPairingType } from "@/lib/localeOverlay";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { FamilyChip } from "@/components/FamilyChip";
import { FamilyGlyph } from "@/components/FamilyGlyph";
import { CustomFields } from "@/components/CustomFields";
import { HospitalityBadges } from "@/components/HospitalityBadges";
import { PrintBriefButton } from "@/components/PrintBriefButton";
import { SensoryFalloffOverlay } from "./SensoryFalloffChart";
import type { AvoidPairing, BasicTastes, BeverageStructure, BridgeSuggestion, CulinaryStructure, CustomFieldValue, FamilyScore, FoodSubstitution, HospitalityMeta, PairingTier, PersistenceCurve, Source } from "@/lib/types";

const MAX_COMPARE = 6;
const RATIO_WEIGHTS = [
  { id: "1", label: "1×", weight: 1 },
  { id: "0.5", label: "0.5×", weight: 0.5 },
  { id: "dash", label: "dash", weight: 0.15 },
] as const;
type RatioWeightId = (typeof RATIO_WEIGHTS)[number]["id"];

const BASIC_TASTE_META = [
  { key: "sweet", labelKey: "food.tasteSweet", color: "#DB8A4E" },
  { key: "sour", labelKey: "food.tasteSour", color: "#E0B12E" },
  { key: "salty", labelKey: "food.tasteSalty", color: "#6E8EA8" },
  { key: "bitter", labelKey: "food.tasteBitter", color: "#6B4E3D" },
  { key: "umami", labelKey: "food.tasteUmami", color: "#4F7F7A" },
  { key: "pungent", labelKey: "food.tastePungent", color: "#C2452D" },
] as const;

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
  basicTastes?: BasicTastes;
  beverageStructure?: BeverageStructure;
  culinaryStructure?: CulinaryStructure;
  hospitalityMeta?: HospitalityMeta;
  persistenceCurve?: PersistenceCurve;
};

type Catalog = {
  foods: { id: string; name: string }[];
  compounds: { id: string; name: string }[];
};

export function CompareExplorer({ initialKind, initialIds }: { initialKind?: string; initialIds?: string }) {
  const locale = useLocale();
  const lhref = useLocaleHref();
  const t = useT();
  const sp = useSearchParams();
  const spFoods = sp.get("foods");
  const spKind = spFoods ? "food" : (sp.get("kind") ?? initialKind);
  const spIds = spFoods ?? sp.get("ids") ?? initialIds;
  // Static export: server HTML has no query string, so seed state from props only and
  // apply URL params after mount to avoid a hydration text mismatch (React #418).
  const [kind, setKind] = useState<"food" | "compound">(initialKind === "compound" ? "compound" : "food");
  const [ids, setIds] = useState(
    (initialIds ?? (initialKind === "compound" ? "vanillin,linalool" : "strawberry,sweet-basil")).split(",").filter(Boolean),
  );
  const [urlApplied, setUrlApplied] = useState(false);
  useEffect(() => {
    if (spKind === "compound" || spKind === "food") setKind(spKind === "compound" ? "compound" : "food");
    if (spIds) setIds(spIds.split(",").filter(Boolean));
    else if (spKind === "compound" && initialKind !== "compound") setIds(["vanillin", "linalool"]);
    setUrlApplied(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
      avoid?: AvoidPairing | null;
      shared: { id: string; name: string }[];
      bridges?: BridgeSuggestion[];
    }[];
  } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [ratioWeights, setRatioWeights] = useState<Record<string, RatioWeightId>>({});
  const [expandedPairs, setExpandedPairs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiCatalog(locale);
      setCatalog({ foods: d.foods, compounds: d.compounds });
      return;
    }
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => setCatalog({ foods: d.foods ?? [], compounds: d.compounds ?? [] }));
  }, [locale]);

  // Sync URL query params (?foods=id1,id2 for foods, ?kind=compound&ids=... for compounds)
  useEffect(() => {
    if (typeof window === "undefined" || !urlApplied) return;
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
  }, [kind, ids, urlApplied]);

  useEffect(() => {
    if (ids.length < 2) {
      setData(null);
      return;
    }
    if (IS_STATIC_EXPORT) {
      try {
        setData(apiCompare(kind, ids, locale) as typeof data);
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
  }, [kind, ids, locale]);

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
  const clashes = useMemo(() => (data?.pairings ?? []).filter((p) => Boolean(p.avoid)), [data]);
  const hasCustomWeights = useMemo(
    () => (data?.items ?? []).some((it) => (ratioWeights[it.id] ?? "1") !== "1"),
    [data, ratioWeights],
  );
  const compositeBasicTastes = useMemo(() => {
    if (kind !== "food" || !data?.items?.length) return null;
    const withTastes = data.items.filter((it) => it.basicTastes);
    if (!withTastes.length) return null;
    const weightOf = (id: string) => {
      const wid = ratioWeights[id] ?? "1";
      return RATIO_WEIGHTS.find((w) => w.id === wid)?.weight ?? 1;
    };
    const totalWeight = withTastes.reduce((acc, it) => acc + weightOf(it.id), 0) || 1;
    const avg: Record<string, number> = {};
    for (const { key } of BASIC_TASTE_META) {
      const sum = withTastes.reduce((acc, it) => acc + Number(it.basicTastes?.[key] ?? 0) * weightOf(it.id), 0);
      avg[key] = Math.round(sum / totalWeight);
    }
    return avg;
  }, [data, kind, ratioWeights]);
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
      setError(t("explore.compare.errNoMatch", { q: draft.trim() }));
      return;
    }
    if (ids.includes(match.id)) {
      setError(t("explore.compare.errAlreadyAdded", { name: match.name }));
      return;
    }
    if (ids.length >= MAX_COMPARE) {
      setError(t("explore.compare.errMaxSix"));
      return;
    }
    setIds([...ids, match.id]);
    setDraft("");
    setError("");
  }

  function addById(newId: string) {
    if (ids.includes(newId) || ids.length >= MAX_COMPARE) return;
    setIds([...ids, newId]);
    setError("");
  }

  return (
    <div className="editorial section">
      <p className="kicker">{t("explore.compare.kicker")}</p>
      <h1 className="page-title">{t("explore.compare.heading")}</h1>
      <div className="toolbar" style={{ paddingLeft: 0, background: "transparent", border: 0 }}>
        <button className="pill" aria-pressed={kind === "food"} onClick={() => { setKind("food"); setIds(["strawberry", "sweet-basil"]); setError(""); }}>{t("nav.foods")}</button>
        <button className="pill" aria-pressed={kind === "compound"} onClick={() => { setKind("compound"); setIds(["linalool", "geraniol"]); setError(""); }}>{t("nav.compounds")}</button>
        <input
          className="field"
          style={{ minWidth: 236, flex: "0 1 280px" }}
          placeholder={kind === "food" ? t("explore.compare.addFoodPlaceholder") : t("explore.compare.addCompoundPlaceholder")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addDraft();
            }
          }}
        />
        <button className="btn btn-secondary" onClick={addDraft}>{t("explore.compare.addBtn")}</button>
        <button className="btn btn-ghost" onClick={() => { setIds([]); setData(null); setError(""); }}>{t("explore.compare.clearBtn")}</button>
        <PrintBriefButton label={t("print.staffBrief")} />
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
            locale={locale}
          />

          {/* Pairwise Clash Warnings Banner */}
          {clashes.length > 0 ? (
            <section className="card clash-card" style={{ marginTop: 20, padding: "16px 20px" }} aria-label={t("explore.compare.clashAria")}>
              <div className="clash-callout-head">
                <span className="clash-badge">{clashes.length === 1 ? t("explore.compare.clashesDetectedSingular") : t("explore.compare.clashesDetectedPlural", { count: clashes.length })}</span>
              </div>
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {clashes.map((c) => (
                  <div key={`clash-${c.a}-${c.b}`} style={{ fontSize: 14 }}>
                    <strong>{nameOf(c.a)} × {nameOf(c.b)}</strong>
                    {c.avoid?.clashType ? <span className="clash-type" style={{ marginLeft: 8 }}>{c.avoid.clashType}</span> : null}
                    <p style={{ margin: "4px 0 0", color: "var(--ink)" }}>
                      {c.avoid?.reason || c.avoid?.rationale || c.avoid?.mechanism}
                    </p>
                    {c.avoid?.mitigation ? (
                      <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-2)" }}>
                        <strong>{t("pairing.mitigation")}</strong> {c.avoid.mitigation}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Basic Tastes Composite + Per-Item Comparison */}
          {compositeBasicTastes ? (
            <section className="card" style={{ marginTop: 20, padding: "18px 20px" }} aria-label={t("explore.compare.basicTastesAria")}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
                <p className="kicker" style={{ margin: 0 }}>
                  {t("food.basicTastes")} · {t("explore.compare.compositePalate")} ({hasCustomWeights ? t("explore.compare.ratioWeighted") : t("explore.compareEqualParts")} · {t("explore.compare.entriesCount", { count: data.items.length })})
                </p>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 12.5, color: "var(--ink-3)" }}>
                  <span>{hasCustomWeights ? t("explore.compare.weightedByRatios") : t("explore.compare.equalPartsScale")}</span>
                  {hasCustomWeights ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "2px 8px", fontSize: 12 }}
                      onClick={() => setRatioWeights({})}
                    >
                      {t("explore.compare.resetEqualParts")}
                    </button>
                  ) : null}
                </span>
              </div>
              <div className="basic-tastes-grid">
                {BASIC_TASTE_META.map(({ key, labelKey, color }) => {
                  const val = compositeBasicTastes[key] ?? 0;
                  return (
                    <div key={key} className="basic-taste-item" style={{ opacity: val > 0 ? 1 : 0.45 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                        <span style={{ fontWeight: val >= 40 ? 600 : 400 }}>{t(labelKey)}</span>
                        <span className="tnum" style={{ color: "var(--ink-2)" }}>{val}</span>
                      </div>
                      <div style={{ height: 6, background: "var(--paper-sunk)", borderRadius: 99, marginTop: 5 }}>
                        <div style={{ width: `${val}%`, height: "100%", background: color, borderRadius: 99 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <div className="compare-grid" style={{ marginTop: 24 }}>
            {data.items.map((item) => {
              const kickerParts = item.kicker.split(" · ");
              const itemCategory = kickerParts[0] ?? "";
              const itemSubcategory = kickerParts[1] ?? "";
              const activeWeight: RatioWeightId = ratioWeights[item.id] ?? "1";
              return (
              <article className="dossier compare-col-card" key={item.id}>
                <div
                  className="dossier-bar"
                  style={{
                    background: item.familyId && item.familyId in FAMILIES ? FAMILIES[item.familyId as FamilyId].primary : "var(--accent)",
                  }}
                />
                <div className="compare-col-head">
                  <p className="kicker">{item.kicker}</p>
                  <h2 style={{ margin: "4px 0 8px" }}>
                    <Link href={lhref(kind === "food" ? `/foods/${item.id}` : `/compounds/${item.id}`)}>{item.name}</Link>
                  </h2>
                  <p className="compare-col-dek" style={{ color: "var(--ink-2)", fontSize: 14.5 }}>{item.dek}</p>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <FamilyChip familyId={item.familyId} locale={locale} />
                    {kind === "food" ? (
                      <div className="ratio-weight-group" role="group" aria-label={t("explore.compare.ratioAria", { name: item.name })}>
                        <span className="ratio-weight-label">{t("explore.compare.ratioLabel")}</span>
                        {RATIO_WEIGHTS.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            className="ratio-weight-btn"
                            aria-pressed={activeWeight === w.id}
                            onClick={() => setRatioWeights((prev) => ({ ...prev, [item.id]: w.id }))}
                          >
                            {w.id === "dash" ? t("explore.compare.ratioDash") : w.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {kind === "food" ? (
                  <div className="compare-col-badges">
                    {(item.beverageStructure || item.culinaryStructure || item.hospitalityMeta) ? (
                      <HospitalityBadges
                        beverageStructure={item.beverageStructure}
                        culinaryStructure={item.culinaryStructure}
                        hospitalityMeta={item.hospitalityMeta}
                        category={itemCategory}
                        subcategory={itemSubcategory}
                        name={item.name}
                        compact
                        locale={locale}
                      />
                    ) : null}
                  </div>
                ) : null}

                {kind === "food" && item.basicTastes ? (
                  <div className="compare-col-tastes">
                    <p className="kicker" style={{ marginBottom: 6 }}>{t("food.basicTastes")}</p>
                    <div style={{ display: "grid", gap: 4 }}>
                      {BASIC_TASTE_META.map(({ key, labelKey, color }) => {
                        const val = Math.max(0, Math.min(100, Math.round(Number(item.basicTastes?.[key] ?? 0))));
                        return (
                          <div key={key} style={{ display: "grid", gridTemplateColumns: "62px 1fr 28px", gap: 6, alignItems: "center", fontSize: 12, opacity: val > 0 ? 1 : 0.4 }}>
                            <span>{t(labelKey)}</span>
                            <div style={{ height: 5, background: "var(--paper-sunk)", borderRadius: 99 }}>
                              <div style={{ width: `${val}%`, height: "100%", background: color, borderRadius: 99 }} />
                            </div>
                            <span className="tnum" style={{ textAlign: "right", color: "var(--ink-2)" }}>{val}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <p className="kicker" style={{ marginTop: 20 }}>{t("explore.compare.alignedFlavorProfile")}</p>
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
                            <span>{localizedFamilyName(fid, locale)}</span>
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

                <p className="kicker" style={{ marginTop: 20 }}>{t("food.moleculesInEntry")}</p>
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
                        <Link href={lhref(`/compounds/${c.id}`)}>{c.name}</Link>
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
                    <p className="kicker">{t("explore.compare.techniques")}</p>
                    <p style={{ fontSize: 14 }}>{item.techniques.map((t) => t.name).join(" · ")}</p>
                  </>
                ) : null}

                {item.substitutions?.length ? (
                  <>
                    <p className="kicker">{t("explore.compare.substitutions")}</p>
                    <ul style={{ paddingLeft: 18, fontSize: 13.5, margin: "4px 0 0" }}>
                      {item.substitutions.map((s, idx) => (
                        <li key={idx}>
                          {s.foodId ? <Link href={lhref(`/foods/${s.foodId}`)}>{s.substitute}</Link> : <strong>{s.substitute}</strong>}
                          {" — "}{s.note}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                <CustomFields fields={item.customFields} />
              </article>
              );
            })}
          </div>

          {data.pairings && data.pairings.length > 0 ? (
            <div style={{ marginTop: 24 }}>
              {data.items.length >= 3 ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <p className="kicker" style={{ margin: 0 }}>{t("explore.compare.pairwiseBreakdown", { count: data.pairings.length })}</p>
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
                    {data.pairings.every((pair) => expandedPairs[`${pair.a}-${pair.b}`]) ? t("explore.compare.collapseAll") : t("explore.compare.expandAll")}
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
                          {p.avoid ? (
                            <span className="clash-badge">{t("pairing.badgeClash")}</span>
                          ) : p.pairing ? (
                            <>
                              <span className={`badge badge-${p.pairing.pairingType}`}>{localizedPairingType(p.pairing.pairingType, locale)}</span>
                              {typeof p.pairing.affinityScore === "number" ? (
                                <span className="tnum" style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                                  {p.pairing.affinityScore}/100
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                              {p.shared.length > 0 ? `${t("explore.compare.sharedSummary", { count: p.shared.length })} · ` : ""}{t("explore.compare.bridgesSummary", { count: p.bridges?.length ?? 0 })}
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
                {p.avoid ? (
                  <div className="clash-callout" style={{ marginBottom: 10 }}>
                    <div className="clash-callout-head">
                      <span className="clash-badge">{t("pairing.badgeClash")}</span>
                      {p.avoid.clashType ? <span className="clash-type">{p.avoid.clashType}</span> : null}
                    </div>
                    <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                      {p.avoid.reason || p.avoid.rationale || p.avoid.mechanism}
                    </p>
                    {p.avoid.mitigation ? (
                      <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ink-2)" }}>
                        <strong>{t("pairing.mitigation")}</strong> {p.avoid.mitigation}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {p.pairing ? (
                  <p style={{ margin: 0 }}>
                    <span className={`badge badge-${p.pairing.pairingType}`}>{localizedPairingType(p.pairing.pairingType, locale)}</span>{" "}
                    {p.pairing.tier && p.pairing.tier.toLowerCase() !== String(p.pairing.pairingType).toLowerCase() ? (
                      <span className="badge" style={{ background: "var(--tint)", color: "var(--ink)", marginRight: 6 }}>
                        {localizedPairingTier(p.pairing.tier, locale)}
                      </span>
                    ) : null}
                    {typeof p.pairing.affinityScore === "number" ? (
                      <span className="tnum" style={{ fontSize: 13, color: "var(--ink-3)", marginRight: 8 }}>
                        {t("pairing.affinity", { score: p.pairing.affinityScore })}
                      </span>
                    ) : null}
                    {p.pairing.rationale}
                  </p>
                ) : (
                  <>
                    <p style={{ color: "var(--ink-2)" }}>
                      {t("explore.compare.noDirectPairing", { a: nameOf(p.a), b: nameOf(p.b) })}{" "}
                      {t("explore.compare.sharedMoleculesList", { list: p.shared.map((c) => c.name).join(", ") || t("explore.compare.none") })}
                    </p>
                    {p.bridges && p.bridges.length > 0 ? (
                      <div style={{ marginTop: 14 }}>
                        <p className="kicker" style={{ marginBottom: 8 }}>{t("explore.compare.suggestedBridges")}</p>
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
                                <Link href={lhref(`/foods/${b.foodId}`)} style={{ fontWeight: 600 }}>
                                  {b.name}
                                </Link>
                                {ids.length < MAX_COMPARE && !ids.includes(b.foodId) ? (
                                  <button
                                    type="button"
                                    className="pill"
                                    style={{ padding: "2px 8px", fontSize: 12 }}
                                    onClick={() => addById(b.foodId)}
                                  >
                                    {t("explore.compare.addBridge")}
                                  </button>
                                ) : null}
                              </div>
                              <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "4px 0 0" }}>{b.reason}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
                        {subs.length > 0 ? (
                          <div style={{ marginTop: 12, fontSize: 13, color: "var(--ink-2)" }}>
                            <strong>{t("explore.compare.substitutions86")}</strong>{" "}
                            {subs.slice(0, 4).map((sub, idx) => (
                              <span key={idx}>
                                {idx > 0 ? " · " : ""}
                                {sub.forFood} → {sub.substitute}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </>
      ) : (
        <div className="card" style={{ marginTop: 24, padding: 24, color: "var(--ink-2)" }}>
          {kind === "food" ? t("explore.compare.emptyFoods") : t("explore.compare.emptyCompounds")}
        </div>
      )}
    </div>
  );
}
