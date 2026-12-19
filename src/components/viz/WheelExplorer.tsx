"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiProfile, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import type { FamilyScore } from "@/lib/types";
import { FamilyGlyph } from "@/components/FamilyGlyph";
import { Formula } from "@/components/Formula";
import { RadarChart } from "./RadarChart";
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

function wrapCenterLabel(text: string): { lines: string[]; fontSize: number } {
  const trimmed = text.trim();
  if (!trimmed) return { lines: [], fontSize: 13 };
  if (trimmed.length <= 10) return { lines: [trimmed], fontSize: 13 };
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= 11 || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  const clamped = lines.slice(0, 3).map((l, idx) =>
    idx === 2 && lines.length > 3 ? `${l.slice(0, 9)}…` : l.length > 13 ? `${l.slice(0, 12)}…` : l,
  );
  const maxLen = Math.max(...clamped.map((l) => l.length));
  const fontSize = maxLen > 11 || clamped.length >= 3 ? 10.5 : 12;
  return { lines: clamped, fontSize };
}

export function WheelExplorer({ initialKind, initialId }: { initialKind?: string; initialId?: string }) {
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
      const d = apiProfile(kind, id);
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
  }, [kind, id]);

  const options = kind === "food" ? foods : compounds;
  const filtered = options.filter((o) => o.name.toLowerCase().includes(query.toLowerCase()));
  const focusedId = hover ?? pinned;
  const active =
    profile.find((p) => p.familyId === focusedId) ??
    [...profile].sort((a, b) => b.score - a.score)[0];

  const wedges = useMemo(() => {
    return WHEEL_ORDER.map((familyId, i) => {
      const start = (i * 24 - 90) * (Math.PI / 180);
      const end = ((i + 1) * 24 - 90) * (Math.PI / 180);
      const midAngle = (start + end) / 2;
      const score = Math.max(0, Math.min(1, profile.find((p) => p.familyId === familyId)?.score ?? 0));
      const scoreInt = Math.round(score * 100);
      const hasScore = score > 0;
      const rValue = hasScore ? R_INNER + Math.max(0.08, score) * (R_MAX - R_INNER) : R_INNER;
      const cosM = Math.cos(midAngle);
      const sinM = Math.sin(midAngle);
      return {
        familyId,
        score,
        scoreInt,
        hasScore,
        trackPath: annularArc(R_INNER, R_MAX, start, end),
        hitPath: annularArc(R_INNER, R_LABEL + 6, start, end),
        stubPath: annularArc(R_INNER, R_INNER + 3, start, end),
        valuePath: hasScore ? annularArc(R_INNER, rValue, start, end) : "",
        capPath: hasScore ? outerArc(rValue, start, end) : "",
        tickX1: CX + cosM * (R_MAX + 3),
        tickY1: CY + sinM * (R_MAX + 3),
        tickX2: CX + cosM * (R_MAX + 10),
        tickY2: CY + sinM * (R_MAX + 10),
        lx: CX + cosM * R_LABEL,
        ly: CY + sinM * R_LABEL,
        anchor: (cosM > 0.15 ? "start" : cosM < -0.15 ? "end" : "middle") as "start" | "middle" | "end",
      };
    });
  }, [profile]);

  const centerText = useMemo(() => wrapCenterLabel(entity?.name ?? ""), [entity?.name]);
  const tipFamily = focusedId && focusedId in FAMILIES ? FAMILIES[focusedId as FamilyId] : null;
  const tipScore = focusedId
    ? Math.round((profile.find((p) => p.familyId === focusedId)?.score ?? 0) * 100)
    : null;

  return (
    <div className="explore-shell">
      <PlainCanvas />
      <div className="toolbar">
        <button className="pill" aria-pressed={kind === "food"} onClick={() => { setKind("food"); setId("strawberry"); }}>Foods</button>
        <button className="pill" aria-pressed={kind === "compound"} onClick={() => { setKind("compound"); setId("linalool"); }}>Compounds</button>
        <input className="field" placeholder="Find an entity…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="field" value={id} onChange={(e) => setId(e.target.value)}>
          {filtered.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </div>
      <div className="editorial section" style={{ paddingTop: 32 }}>
        <p className="kicker">Flavor wheel & radar</p>
        <h1 className="page-title">{entity?.name ?? "Sensory profile"}</h1>
        <div className="grid-2">
          <div className="wheel-wrap">
            <svg viewBox="-72 24 624 432" width="100%" role="img" aria-label={`Fifteen family flavor wheel for ${entity?.name ?? "selected entry"}`}>
              {/* Background recessed tracks */}
              {wedges.map((w) => {
                const fam = FAMILIES[w.familyId as FamilyId];
                const isFocused = focusedId === w.familyId;
                return (
                  <path
                    key={`track-${w.familyId}`}
                    d={w.trackPath}
                    fill={w.hasScore ? fam.tint : "#F4EFE6"}
                    fillOpacity={w.hasScore ? (isFocused ? 0.72 : 0.45) : (isFocused ? 0.85 : 0.55)}
                    stroke="#FAF7F2"
                    strokeWidth="1.5"
                  />
                );
              })}

              {/* Concentric reference guide rings (25 / 50 / 75 / 100) */}
              {GUIDE_LEVELS.map((lvl) => {
                const r = R_INNER + lvl * (R_MAX - R_INNER);
                const isOuter = lvl === 1;
                return (
                  <circle
                    key={`guide-${lvl}`}
                    cx={CX}
                    cy={CY}
                    r={r}
                    fill="none"
                    stroke={isOuter ? "#D4C9B8" : "#DCD3C4"}
                    strokeWidth={isOuter ? 1.1 : 1}
                    strokeDasharray={isOuter ? undefined : "2 3"}
                    pointerEvents="none"
                  />
                );
              })}

              {/* Interactive score-scaled wedges and outer labels */}
              {wedges.map((w) => {
                const fam = FAMILIES[w.familyId as FamilyId];
                const isFocused = focusedId === w.familyId;
                const isDimmed = Boolean(hover && hover !== w.familyId);
                return (
                  <g
                    key={w.familyId}
                    role="button"
                    tabIndex={0}
                    aria-label={`${fam.name}: ${w.scoreInt} out of 100`}
                    style={{ cursor: "pointer", outline: "none" }}
                    onMouseEnter={() => setHover(w.familyId)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(w.familyId)}
                    onBlur={() => setHover(null)}
                    onClick={() => setPinned((prev) => (prev === w.familyId ? null : w.familyId))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPinned((prev) => (prev === w.familyId ? null : w.familyId));
                      }
                    }}
                  >
                    <title>{`${fam.name}: ${w.scoreInt} / 100`}</title>
                    {/* Invisible generous hit sector */}
                    <path d={w.hitPath} fill="transparent" />

                    {w.hasScore ? (
                      <>
                        <path
                          d={w.valuePath}
                          fill={fam.primary}
                          fillOpacity={isFocused ? 0.98 : isDimmed ? 0.62 : 0.8 + w.score * 0.18}
                          stroke="#FAF7F2"
                          strokeWidth="1.5"
                        />
                        <path
                          d={w.capPath}
                          fill="none"
                          stroke={fam.deep}
                          strokeWidth={isFocused ? 2.5 : 1.75}
                          strokeOpacity={isFocused ? 1 : isDimmed ? 0.45 : 0.78}
                          strokeLinecap="butt"
                        />
                      </>
                    ) : (
                      <path
                        d={w.stubPath}
                        fill="#DFD6C7"
                        fillOpacity={isFocused ? 0.95 : 0.65}
                        stroke="#FAF7F2"
                        strokeWidth="1"
                      />
                    )}

                    {isFocused ? (
                      <path
                        d={w.trackPath}
                        fill="none"
                        stroke={fam.deep}
                        strokeWidth="1.25"
                        strokeOpacity="0.45"
                        strokeDasharray="3 2"
                        pointerEvents="none"
                      />
                    ) : null}

                    {/* Leader tick */}
                    <line
                      x1={w.tickX1}
                      y1={w.tickY1}
                      x2={w.tickX2}
                      y2={w.tickY2}
                      stroke={w.hasScore ? fam.primary : "#D4C9B8"}
                      strokeWidth={w.hasScore ? (isFocused ? 2.5 : 2) : 1}
                      strokeOpacity={w.hasScore ? (isDimmed ? 0.5 : 1) : 0.7}
                      pointerEvents="none"
                    />

                    {/* Outer family label */}
                    <text
                      x={w.lx}
                      y={w.ly}
                      textAnchor={w.anchor}
                      dominantBaseline="middle"
                      fontFamily="DM Sans, sans-serif"
                      fontSize="11"
                      fontWeight={isFocused ? 700 : w.hasScore ? 600 : 400}
                      fill={w.hasScore ? fam.deep : "#8A7E71"}
                      fillOpacity={isFocused ? 1 : w.hasScore ? (isDimmed ? 0.6 : 1) : 0.72}
                    >
                      {fam.name}
                      {w.hasScore ? (
                        <tspan
                          fontFamily="JetBrains Mono, monospace"
                          fontSize="10"
                          fontWeight={isFocused ? 600 : 500}
                          fill={fam.deep}
                          fillOpacity={0.85}
                        >
                          {` ${w.scoreInt}`}
                        </tspan>
                      ) : null}
                    </text>
                  </g>
                );
              })}

              {/* Scale numerals along the 12 o'clock axis */}
              {GUIDE_LEVELS.map((lvl) => {
                const r = R_INNER + lvl * (R_MAX - R_INNER);
                return (
                  <text
                    key={`scale-${lvl}`}
                    x={CX + 4}
                    y={CY - r + 3}
                    textAnchor="start"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="8.5"
                    fill="#7D7165"
                    stroke="#FAF7F2"
                    strokeWidth="2.5"
                    paintOrder="stroke"
                    pointerEvents="none"
                  >
                    {Math.round(lvl * 100)}
                  </text>
                );
              })}

              {/* Center paper disc */}
              <circle cx={CX} cy={CY} r={R_CENTER} fill="#FFFDF9" stroke="#E4DCCF" strokeWidth="1.25" />
              <text
                x={CX}
                y={CY - ((centerText.lines.length - 1) * (centerText.fontSize + 2)) / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontFamily="Fraunces, serif"
                fontSize={centerText.fontSize}
                fill="#2A211C"
              >
                {centerText.lines.map((line, idx) => (
                  <tspan key={idx} x={CX} dy={idx === 0 ? 0 : centerText.fontSize + 2}>
                    {line}
                  </tspan>
                ))}
              </text>
            </svg>
            {tipFamily && tipScore !== null ? (
              <p className="radar-tip">
                <strong style={{ color: tipFamily.deep }}>{tipFamily.name}</strong>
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
          <div>
            <RadarChart
              series={[{ id, name: entity?.name ?? id, values: WHEEL_ORDER.map((fid) => profile.find((p) => p.familyId === fid)?.score ?? 0) }]}
              onHoverFamily={setHover}
            />
          </div>
        </div>
        {active ? (
          <div className="card" style={{ marginTop: 24 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <FamilyGlyph familyId={active.familyId} />
              <h2 style={{ margin: 0 }}>{active.name}</h2>
              <span className="tnum">{Math.round(active.score * 100)}</span>
            </div>
            <p className="score-caption">This 0–100 score is a relative qualitative index, not a concentration or ppm measurement.</p>
            <p className="kicker" style={{ marginTop: 16 }}>Sub-notes</p>
            <div className="filters">
              {active.notes.map((n) => (
                <Link key={n.id} href={`/notes/${n.id}`} className="pill">{n.name}</Link>
              ))}
            </div>
            <p className="kicker">Contributing compounds</p>
            <div className="filters">
              {active.compounds.map((c) => (
                <Link key={c.id} href={`/compounds/${c.id}`} className="chip chip-mono">
                  {c.name} <Formula value={c.formula} />
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
