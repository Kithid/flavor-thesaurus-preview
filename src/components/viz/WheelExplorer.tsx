"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiProfile, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { useLocale, useLocaleHref, useT } from "@/components/LocaleContext";
import { localizedFamilyName } from "@/lib/localeOverlay";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import type { FamilyScore } from "@/lib/types";
import { FamilyGlyph } from "@/components/FamilyGlyph";
import { Formula } from "@/components/Formula";
import { PlainCanvas } from "@/components/PlainCanvas";

const CX = 240;
const CY = 240;
const R_CENTER = 45;
const R_INNER = 50;
const R_MAX = 150;
const R_LABEL = 166;
const GUIDE_LEVELS = [0.25, 0.5, 0.75, 1] as const;

function annularArc(r0: number, r1: number, start: number, end: number): string {
  const x1o = CX + Math.cos(start) * r1;
  const y1o = CY + Math.sin(start) * r1;
  const x2o = CX + Math.cos(end) * r1;
  const y2o = CY + Math.sin(end) * r1;
  const x2i = CX + Math.cos(end) * r0;
  const y2i = CY + Math.sin(end) * r0;
  const x1i = CX + Math.cos(start) * r0;
  const y1i = CY + Math.sin(start) * r0;
  return [
    `M ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
    `A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 0 1 ${x2o.toFixed(2)} ${y2o.toFixed(2)}`,
    `L ${x2i.toFixed(2)} ${y2i.toFixed(2)}`,
    `A ${r0.toFixed(2)} ${r0.toFixed(2)} 0 0 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function outerArc(r: number, start: number, end: number): string {
  const x1 = CX + Math.cos(start) * r;
  const y1 = CY + Math.sin(start) * r;
  const x2 = CX + Math.cos(end) * r;
  const y2 = CY + Math.sin(end) * r;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * Splits on spaces AND hyphens (preserving hyphen at end of broken part)
 * and dynamically scales fontSize so even long names like "Dark Chocolate (70%+)",
 * "Extra-Virgin Olive Oil", or "Parmigiano-Reggiano" stay cleanly inside R_CENTER (45px).
 */
function wrapCenterLabel(text: string): { lines: string[]; fontSize: number } {
  const trimmed = text.trim();
  if (!trimmed) return { lines: [], fontSize: 12.5 };

  // Split into atomic tokens keeping trailing hyphens attached
  const rawTokens = trimmed.split(/\s+/).flatMap((w) => {
    if (w.length <= 10 || !w.includes("-")) return [w];
    const parts = w.split("-");
    return parts.map((p, idx) => (idx < parts.length - 1 ? `${p}-` : p)).filter(Boolean);
  });

  const lines: string[] = [];
  let current = "";
  const maxCharsPerLine = 11;
  for (const token of rawTokens) {
    const sep = current && !current.endsWith("-") ? " " : "";
    const candidate = current ? `${current}${sep}${token}` : token;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = token;
    }
  }
  if (current) lines.push(current);

  const clamped = lines.slice(0, 3).map((l, idx) => {
    if (idx === 2 && lines.length > 3) return `${l.slice(0, 9)}…`;
    if (l.length > 13) return `${l.slice(0, 12)}…`;
    return l;
  });

  const maxLen = Math.max(...clamped.map((l) => l.length));
  // Inner circle chord at top/bottom line is narrower than diameter (2 * R_CENTER = 90px)
  const availWidth = clamped.length >= 3 ? 64 : clamped.length === 2 ? 72 : 76;
  const estCharWidthFactor = 0.58;
  const fittedSize = availWidth / Math.max(1, maxLen * estCharWidthFactor);
  const fontSize = Math.max(8.5, Math.min(12.5, Number(fittedSize.toFixed(1))));
  return { lines: clamped, fontSize };
}

export function WheelExplorer({ initialKind, initialId }: { initialKind?: string; initialId?: string }) {
  const locale = useLocale();
  const lhref = useLocaleHref();
  const t = useT();
  const sp = useSearchParams();
  const spKind = sp.get("kind") ?? initialKind;
  const spId = sp.get("id") ?? initialId;
  const [kind, setKind] = useState<"food" | "compound">(spKind === "compound" ? "compound" : "food");
  const [id, setId] = useState(spId || (spKind === "compound" ? "linalool" : "strawberry"));
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState<FamilyScore[]>([]);
  const [entity, setEntity] = useState<{ id: string; name: string } | null>(null);
  const [foods, setFoods] = useState<{ id: string; name: string }[]>([]);
  const [compounds, setCompounds] = useState<{ id: string; name: string }[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  useEffect(() => {
    setPinned(null);
    setHover(null);
    if (IS_STATIC_EXPORT) {
      const d = apiProfile(kind, id, locale);
      if (d) {
        setProfile(d.profile);
        setEntity(d.entity);
        setFoods(d.foods);
        setCompounds(d.compounds);
      }
      return;
    }
    fetch(`/api/profile?kind=${kind}&id=${id}`)
      .then((r) => r.json())
      .then((d) => {
        setProfile(d.profile ?? []);
        setEntity(d.entity ?? null);
        setFoods(d.foods ?? []);
        setCompounds(d.compounds ?? []);
      });
  }, [kind, id, locale]);

  const list = kind === "food" ? foods : compounds;
  const filtered = useMemo(
    () => list.filter((item) => !query || item.name.toLowerCase().includes(query.toLowerCase())),
    [list, query],
  );

  const scoreByFamily = useMemo(() => {
    const map = new Map<string, FamilyScore>();
    for (const p of profile) map.set(p.familyId, p);
    return map;
  }, [profile]);

  const focusedId = hover ?? pinned;
  const active = useMemo(() => {
    if (focusedId) return profile.find((p) => p.familyId === focusedId) ?? null;
    return [...profile].sort((a, b) => b.score - a.score)[0] ?? null;
  }, [profile, focusedId]);

  const rankedActive = useMemo(
    () => [...profile].filter((p) => p.score > 0.005).sort((a, b) => b.score - a.score),
    [profile],
  );
  const absentCount = WHEEL_ORDER.length - rankedActive.length;

  const centerLabel = useMemo(() => wrapCenterLabel(entity?.name ?? id), [entity?.name, id]);
  const tipFamily = focusedId && focusedId in FAMILIES ? FAMILIES[focusedId as FamilyId] : null;
  const tipScore = focusedId ? Math.round((scoreByFamily.get(focusedId)?.score ?? 0) * 100) : 0;

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="toolbar">
        <button className="pill" aria-pressed={kind === "food"} onClick={() => { setKind("food"); setId("strawberry"); }}>
          {t("explore.wheel.modeFoods")}
        </button>
        <button className="pill" aria-pressed={kind === "compound"} onClick={() => { setKind("compound"); setId("linalool"); }}>
          {t("explore.wheel.modeCompounds")}
        </button>
        <input className="field" placeholder={t("explore.wheel.filterPlaceholder")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="field" value={id} onChange={(e) => setId(e.target.value)}>
          {filtered.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
        {entity ? (
          <Link className="btn btn-secondary" href={lhref(kind === "food" ? `/foods/${entity.id}` : `/compounds/${entity.id}`)}>
            {t("explore.wheel.viewFullPage")}
          </Link>
        ) : null}
      </div>
      <div className="editorial section" style={{ paddingTop: 40 }}>
        <p className="kicker">{t("explore.wheel.heading")}</p>
        <h1 className="page-title">{entity?.name ?? id}</h1>
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="wheel-wrap">
            <svg viewBox="-40 0 560 480" width="100%" role="img" aria-label={`Flavor wheel for ${entity?.name ?? id}`}>
              {/* Base dial plate */}
              <circle cx={CX} cy={CY} r={R_MAX} fill="#FFFDF9" stroke="#E4DCCF" strokeWidth={1} />

              {/* Concentric 25 / 50 / 75 / 100 reference rings */}
              {GUIDE_LEVELS.map((lvl) => {
                const r = R_INNER + lvl * (R_MAX - R_INNER);
                return (
                  <circle
                    key={lvl}
                    cx={CX}
                    cy={CY}
                    r={r}
                    fill="none"
                    stroke={lvl === 1 ? "#CFC4B3" : "#E4DCCF"}
                    strokeWidth={lvl === 1 ? 1 : 0.85}
                    strokeDasharray={lvl === 1 ? undefined : "2.5 3.5"}
                  />
                );
              })}

              {/* 15 radial sector dividers */}
              {WHEEL_ORDER.map((fid, i) => {
                const a = (i / 15) * Math.PI * 2 - Math.PI / 2;
                return (
                  <line
                    key={`div-${fid}`}
                    x1={CX + Math.cos(a) * R_INNER}
                    y1={CY + Math.sin(a) * R_INNER}
                    x2={CX + Math.cos(a) * R_MAX}
                    y2={CY + Math.sin(a) * R_MAX}
                    stroke="#ECE4D8"
                    strokeWidth={0.85}
                  />
                );
              })}

              {/* 15 proportional family wedges */}
              {WHEEL_ORDER.map((fid, i) => {
                const a0 = (i / 15) * Math.PI * 2 - Math.PI / 2;
                const a1 = ((i + 1) / 15) * Math.PI * 2 - Math.PI / 2;
                const pad = 0.018;
                const s0 = a0 + pad;
                const s1 = a1 - pad;
                const mid = (a0 + a1) / 2;

                const entry = scoreByFamily.get(fid);
                const score = Math.max(0, Math.min(1, entry?.score ?? 0));
                const score100 = Math.round(score * 100);
                const fam = FAMILIES[fid];

                const isHovered = hover === fid;
                const isPinned = pinned === fid;
                const isFocused = isHovered || isPinned;
                const isDimmed = Boolean(focusedId && focusedId !== fid);

                const rOuter = score > 0 ? R_INNER + Math.max(0.08, score) * (R_MAX - R_INNER) : R_INNER;
                const fullTrackPath = annularArc(R_INNER, R_MAX, s0, s1);
                const filledWedgePath = score > 0 ? annularArc(R_INNER, rOuter, s0, s1) : "";
                const rimArcPath = score > 0 ? outerArc(rOuter, s0, s1) : "";
                const zeroTickPath = annularArc(R_INNER, R_INNER + 4.5, s0, s1);

                const lx = CX + Math.cos(mid) * R_LABEL;
                const ly = CY + Math.sin(mid) * R_LABEL;
                const cosMid = Math.cos(mid);
                const textAnchor = cosMid > 0.2 ? "start" : cosMid < -0.2 ? "end" : "middle";
                const scoreRadius = Math.max(R_INNER + 16, rOuter - 13);
                const sx = CX + Math.cos(mid) * scoreRadius;
                const sy = CY + Math.sin(mid) * scoreRadius;

                const fillOpacity = isDimmed
                  ? 0.28 + score * 0.22
                  : Math.min(0.96, 0.42 + score * 0.54);

                return (
                  <g
                    key={fid}
                    role="button"
                    tabIndex={0}
                    aria-label={`${localizedFamilyName(fid, locale)}: ${score100} out of 100`}
                    style={{ cursor: "pointer", outline: "none" }}
                    onMouseEnter={() => setHover(fid)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(fid)}
                    onBlur={() => setHover(null)}
                    onClick={() => setPinned((cur) => (cur === fid ? null : fid))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPinned((cur) => (cur === fid ? null : fid));
                      }
                    }}
                  >
                    <title>{`${localizedFamilyName(fid, locale)}: ${score100} / 100`}</title>

                    <path
                      d={fullTrackPath}
                      fill={isFocused ? fam.tint : score > 0 ? fam.tint : "#F4EFE6"}
                      fillOpacity={isFocused ? 0.55 : score > 0 ? 0.22 : 0.35}
                      stroke={isFocused ? fam.deep : "transparent"}
                      strokeWidth={isFocused ? 1 : 0}
                      strokeOpacity={isFocused ? 0.45 : 0}
                    />

                    {score > 0 ? (
                      <>
                        <path
                          d={filledWedgePath}
                          fill={fam.primary}
                          fillOpacity={fillOpacity}
                          stroke={isFocused ? "#2A211C" : fam.deep}
                          strokeWidth={isFocused ? 1.8 : 0.9}
                          strokeOpacity={isFocused ? 0.95 : 0.55}
                        />
                        <path
                          d={rimArcPath}
                          fill="none"
                          stroke={fam.deep}
                          strokeWidth={isFocused ? 2.5 : 1.8}
                          strokeOpacity={isDimmed ? 0.35 : 0.9}
                        />
                      </>
                    ) : (
                      <path
                        d={zeroTickPath}
                        fill="#E4DCCF"
                        fillOpacity={isFocused ? 0.9 : 0.55}
                        stroke={isFocused ? "#6F6458" : "none"}
                        strokeWidth={isFocused ? 0.8 : 0}
                      />
                    )}

                    {score >= 0.3 ? (
                      <text
                        x={sx}
                        y={sy}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={10}
                        fontWeight={600}
                        fontFamily="var(--font-mono)"
                        fill={score >= 0.55 ? "#FAF7F2" : fam.deep}
                        opacity={isDimmed ? 0.35 : 0.95}
                        style={{ pointerEvents: "none" }}
                      >
                        {score100}
                      </text>
                    ) : null}

                    <text
                      x={lx}
                      y={ly}
                      textAnchor={textAnchor}
                      dominantBaseline="central"
                      fontSize={isFocused ? 11 : 10}
                      fontWeight={isFocused ? 700 : score > 0 ? 600 : 400}
                      fill={isFocused ? fam.deep : score > 0 ? "#2A211C" : "#6F6458"}
                      opacity={isDimmed ? 0.45 : score > 0 || isFocused ? 1 : 0.72}
                    >
                      {localizedFamilyName(fid, locale).split(" ")[0]}
                    </text>
                  </g>
                );
              })}

              {/* Center food medallion with strictly bounded wrapped text */}
              <circle cx={CX} cy={CY} r={R_CENTER} fill="#FAF7F2" stroke="#CFC4B3" strokeWidth={1.25} />
              <text
                x={CX}
                y={CY}
                textAnchor="middle"
                fontFamily="var(--font-display)"
                fontSize={centerLabel.fontSize}
                fontWeight={500}
                fill="#2A211C"
                style={{ pointerEvents: "none" }}
              >
                {centerLabel.lines.map((line, idx) => {
                  const lineH = centerLabel.fontSize * 1.18;
                  const yOffset = (idx - (centerLabel.lines.length - 1) / 2) * lineH;
                  return (
                    <tspan key={idx} x={CX} y={CY + yOffset} dominantBaseline="central">
                      {line}
                    </tspan>
                  );
                })}
              </text>
            </svg>

            {tipFamily ? (
              <p className="radar-tip">
                <strong style={{ color: tipFamily.deep }}>{focusedId ? localizedFamilyName(focusedId, locale) : tipFamily.name}</strong>
                {" — "}
                <span className="tnum">{tipScore} / 100</span>
                {pinned === focusedId ? " (pinned · click again to unpin)" : " · click wedge to pin"}
              </p>
            ) : (
              <p className="radar-tip radar-tip-placeholder">
                Wedge radius encodes relative strength (0–100). Hover or click a family to inspect.
              </p>
            )}
          </div>

          {/* Top Active Families ranked horizontal profile */}
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
              <div>
                <p className="kicker" style={{ margin: 0 }}>{t("explore.wheel.topActiveFamilies")}</p>
                <h2 style={{ margin: "4px 0 6px", fontSize: 24 }}>{t("explore.wheel.dominantRegisters")}</h2>
              </div>
              <span className="tnum" style={{ fontSize: 12.5, color: "var(--ink-3)", whiteSpace: "nowrap" }}>
                {t("explore.wheel.activeCount", { count: rankedActive.length, total: 15 })}
              </span>
            </div>
            <p className="score-caption" style={{ marginBottom: 16 }}>
              {t("explore.wheel.rankHint")}
            </p>
            {rankedActive.length ? (
              <div style={{ display: "grid", gap: 10 }}>
                {rankedActive.map((p) => {
                  const fam = p.familyId in FAMILIES ? FAMILIES[p.familyId as FamilyId] : null;
                  const pct = Math.round(p.score * 100);
                  const isFocused = focusedId === p.familyId;
                  return (
                    <button
                      key={p.familyId}
                      type="button"
                      className={`ranked-family-row ${isFocused ? "is-active" : ""}`}
                      onMouseEnter={() => setHover(p.familyId)}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => setPinned((cur) => (cur === p.familyId ? null : p.familyId))}
                    >
                      <span className="ranked-family-label">
                        <FamilyGlyph familyId={p.familyId} size={15} />
                        <span title={p.name} style={{ color: isFocused && fam ? fam.deep : "var(--ink)" }}>{p.name}</span>
                      </span>
                      <span className="ranked-family-track">
                        <span
                          className="ranked-family-fill"
                          style={{
                            width: `${Math.max(3, pct)}%`,
                            background: fam ? fam.primary : "var(--accent)",
                          }}
                        />
                      </span>
                      <span className="tnum ranked-family-score">{pct}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p style={{ color: "var(--ink-3)", margin: 0 }}>{t("explore.wheel.noActiveFamilies")}</p>
            )}
            {absentCount > 0 ? (
              <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "16px 0 0", borderTop: "1px solid var(--hairline)", paddingTop: 12 }}>
                {absentCount === 1 ? t("explore.wheel.absentSingular") : t("explore.wheel.absentPlural", { count: absentCount })}
              </p>
            ) : null}
          </div>
        </div>

        {active ? (
          <div className="card" style={{ marginTop: 24 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <FamilyGlyph familyId={active.familyId} />
              <h2 style={{ margin: 0 }}>{active.name}</h2>
              <span className="tnum">{Math.round(active.score * 100)}</span>
            </div>
            <p className="score-caption">{t("explore.wheel.scoreCaption")}</p>
            {active.notes.length ? (
              <>
                <p className="kicker" style={{ marginTop: 16 }}>{t("explore.wheel.subNotes")}</p>
                <div className="filters">
                  {active.notes.map((n) => (
                    <Link key={n.id} href={lhref(`/notes/${n.id}`)} className="pill">{n.name}</Link>
                  ))}
                </div>
              </>
            ) : null}
            {active.compounds.length ? (
              <>
                <p className="kicker">{t("explore.wheel.contributingCompounds")}</p>
                <div className="filters">
                  {active.compounds.map((c) => (
                    <Link key={c.id} href={lhref(`/compounds/${c.id}`)} className="chip chip-mono">
                      {c.name} <Formula value={c.formula} />
                    </Link>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
