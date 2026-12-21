"use client";

import { useState } from "react";
import Link from "next/link";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n";
import { localizedProminence, t } from "@/lib/localeOverlay";
import type { OralRegion, ReceptorId } from "@/lib/types";
import {
  ORAL_REGION_META,
  RECEPTOR_META,
  type ReceptorActivation,
  type ReceptorActivationProfile,
  type TrigeminalReceptorId,
} from "@/lib/receptors";

const INK = "#2A211C";
const INK_2 = "#5A4E45";
const INK_3 = "#6F6458";
const RULE = "#E4DCCF";
const TERRACOTTA = "#B5532F";

// Deterministic anterior fungiform papillae stipple positions (x, y, r) inside sleek tongue contour
const FUNGIFORM_DOTS: readonly [number, number, number][] = [
  [96, 166, 2.0], [112, 162, 1.8], [148, 162, 1.8], [164, 166, 2.0],
  [90, 180, 2.1], [105, 178, 1.9], [120, 176, 1.7], [140, 176, 1.7], [155, 178, 1.9], [170, 180, 2.1],
  [92, 195, 2.2], [108, 194, 1.9], [122, 192, 1.7], [138, 192, 1.7], [152, 194, 1.9], [168, 195, 2.2],
  [98, 210, 2.2], [113, 210, 2.0], [147, 210, 2.0], [162, 210, 2.2],
  [105, 224, 2.3], [120, 222, 2.0], [140, 222, 2.0], [155, 224, 2.3],
  [114, 236, 2.2], [130, 234, 2.1], [146, 236, 2.2], [123, 245, 2.0], [137, 245, 2.0],
];

// 9 circumvallate dome papillae along the posterior V-shaped sulcus terminalis
const CIRCUMVALLATE_DOMES: readonly [number, number][] = [
  [90, 86], [100, 92], [110, 98], [120, 104],
  [130, 108],
  [140, 104], [150, 98], [160, 92], [170, 86],
];

const FOLIATE_Y: readonly number[] = [116, 124, 132, 140, 148, 156];

const TONGUE_PATH =
  "M 80,74 C 75,110 74,158 84,200 C 92,232 108,252 130,252 C 152,252 168,232 176,200 C 186,158 185,110 180,74 C 165,63 148,59 130,59 C 112,59 95,63 80,74 Z";

function PathwayGlyph({ receptor, color }: { receptor: ReceptorId; color: string }) {
  switch (receptor) {
    case "T1R2/T1R3":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <circle cx="6" cy="6" r="4.2" fill={color} />
        </svg>
      );
    case "OTOP1":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <polygon points="6,1.5 10.8,10 1.2,10" fill={color} />
        </svg>
      );
    case "ENaC":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <polygon points="6,1.2 10.8,6 6,10.8 1.2,6" fill={color} />
        </svg>
      );
    case "TAS2R":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <rect x="2" y="2" width="8" height="8" rx="1.2" fill={color} />
        </svg>
      );
    case "T1R1/T1R3":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <circle cx="6" cy="6" r="4.2" fill="none" stroke={color} strokeWidth="2.1" />
          <circle cx="6" cy="6" r="1.5" fill={color} />
        </svg>
      );
    case "TRPV1":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 1.2 C7.8 3.6 9.6 5.2 9.6 7.5 C9.6 9.5 8 10.8 6 10.8 C4 10.8 2.4 9.5 2.4 7.5 C2.4 5.7 3.6 4.6 4.5 3.4 C4.6 4.7 5.2 5.2 5.8 5.2 C5.3 3.7 5.6 2.3 6 1.2 Z" fill={color} />
        </svg>
      );
    case "TRPM8":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 1.2 V10.8 M1.2 6 H10.8 M2.6 2.6 L9.4 9.4 M9.4 2.6 L2.6 9.4" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "TRPA1":
    case "TRPV3":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 1 L7.4 4.6 L11 6 L7.4 7.4 L6 11 L4.6 7.4 L1 6 L4.6 4.6 Z" fill={color} />
        </svg>
      );
    case "PRP-Astringency":
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 3 L10 3 M2 6 L10 6 M2 9 L10 9 M3.5 1.5 L3.5 10.5 M8.5 1.5 L8.5 10.5" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    case "OR":
    default:
      return (
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3.5 9.5 C3.5 7 5 6 5 3.5 M6.5 9.5 C6.5 7 8 6 8 3.5 M3.5 4.2 L5 2.4 L6.5 4.2" fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

function trigeminalPatternId(idSuffix: string, receptor: TrigeminalReceptorId | null): string | null {
  if (!receptor) return null;
  switch (receptor) {
    case "TRPV1":
      return "pat-trpv1-" + idSuffix;
    case "TRPM8":
      return "pat-trpm8-" + idSuffix;
    case "TRPA1":
      return "pat-trpa1-" + idSuffix;
    case "TRPV3":
      return "pat-trpv3-" + idSuffix;
    case "PRP-Astringency":
      return "pat-prp-" + idSuffix;
  }
}

function opacityForScore(score: number, isDimmed: boolean, isFocused: boolean): number {
  if (isDimmed) return 0.14;
  if (score <= 0) return 0.12;
  const base = 0.18 + (Math.min(100, score) / 100) * 0.72;
  return isFocused ? Math.min(0.98, base + 0.14) : base;
}

function locSensation(raw: string, locale: Locale): string {
  const low = raw.toLowerCase().trim();
  if (low === "sweet") return t(locale, "food.tasteSweet");
  if (low === "sour") return t(locale, "food.tasteSour");
  if (low === "salty") return t(locale, "food.tasteSalty");
  if (low === "bitter") return t(locale, "food.tasteBitter");
  if (low === "umami") return t(locale, "food.tasteUmami");
  if (low === "pungent" || low === "pungent heat") return t(locale, "food.tastePungent");
  for (const meta of Object.values(RECEPTOR_META)) {
    if (meta.sensation.toLowerCase() === low) return t(locale, receptorKey(meta.id, "sensation"), {}, raw);
  }
  return raw;
}

function receptorKey(id: string, field: "sensation" | "mechanism"): string {
  return "receptor." + id.replace(/\//g, "-") + "." + field;
}

export function TongueReceptorChart({
  locale = DEFAULT_LOCALE,
  profile,
  mode = "entry",
  accent = TERRACOTTA,
  standalone = false,
  idSuffix = "t",
}: {
  locale?: Locale;
  profile: ReceptorActivationProfile;
  mode?: "entry" | "compound";
  accent?: string;
  standalone?: boolean;
  idSuffix?: string;
}) {
  const [selectedReceptor, setSelectedReceptor] = useState<ReceptorId | null>(null);
  const [hoveredReceptor, setHoveredReceptor] = useState<ReceptorId | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<OralRegion | null>(null);

  const activeReceptorId = hoveredReceptor ?? selectedReceptor;
  const activeActivation: ReceptorActivation | null =
    profile.activations.find((a) => a.receptor === activeReceptorId) ??
    (selectedRegion ? null : profile.activations[0] ?? null);

  const focusedRegions: Set<OralRegion> | null = (() => {
    if (activeReceptorId) {
      const act = profile.activations.find((a) => a.receptor === activeReceptorId);
      if (act) return new Set(act.primaryRegions);
    }
    if (selectedRegion) return new Set([selectedRegion]);
    return null;
  })();

  const activeTrigeminal: TrigeminalReceptorId | null = (() => {
    if (
      activeReceptorId &&
      (activeReceptorId === "TRPV1" ||
        activeReceptorId === "TRPM8" ||
        activeReceptorId === "TRPA1" ||
        activeReceptorId === "TRPV3" ||
        activeReceptorId === "PRP-Astringency")
    ) {
      return activeReceptorId;
    }
    return profile.dominantTrigeminal;
  })();

  const activeTrigeminalScore = activeTrigeminal
    ? profile.activations.find((a) => a.receptor === activeTrigeminal)?.score ?? profile.regions["trigeminal-mucosa"]
    : profile.regions["trigeminal-mucosa"];

  const activeTrigeminalMeta = activeTrigeminal ? RECEPTOR_META[activeTrigeminal] : null;
  const patternId = trigeminalPatternId(idSuffix, activeTrigeminal);

  const isPureOR = profile.isPureOlfactory;
  const gustatoryTint =
    activeReceptorId && RECEPTOR_META[activeReceptorId].pathway === "gustatory"
      ? RECEPTOR_META[activeReceptorId].color
      : accent;

  const regionHighlighted = (region: OralRegion) => !focusedRegions || focusedRegions.has(region);
  const regionFocused = (region: OralRegion) => Boolean(focusedRegions && focusedRegions.has(region));

  const handleRegionClick = (region: OralRegion) => {
    setSelectedReceptor(null);
    setHoveredReceptor(null);
    setSelectedRegion((prev) => (prev === region ? null : region));
  };

  const handlePillClick = (receptor: ReceptorId) => {
    setSelectedRegion(null);
    setSelectedReceptor((prev) => (prev === receptor ? null : receptor));
  };

  const cardTitle = isPureOR ? t(locale, "charts.tongueCardTitleOR") : t(locale, "charts.tongueCardTitle");
  const kickerText = isPureOR ? t(locale, "charts.tongueKickerOR") : t(locale, "charts.tongueKicker");
  const clipId = "tongue-clip-" + idSuffix;
  const gradId = "tongue-parchment-" + idSuffix;

  const svgMarkup = (
    <div className="tongue-svg-wrap">
      <svg
        viewBox="0 0 260 280"
        width="100%"
        role="img"
        aria-label={
          isPureOR
            ? t(locale, "charts.tongueAriaOR", { name: profile.entityName })
            : t(locale, "charts.tongueAria", { name: profile.entityName })
        }
        style={{ display: "block", width: "100%", maxWidth: 268, margin: "0 auto", height: "auto" }}
      >
        <title>
          {isPureOR
            ? profile.entityName + ": " + t(locale, "charts.tongueSvgTitleSuffixOR")
            : profile.entityName + ": " + t(locale, "charts.tongueSvgTitleSuffix")}
        </title>
        <desc>
          {t(locale, "charts.tongueSvgDesc")}
        </desc>

        <defs>
          <radialGradient id={gradId} cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#FCF8F0" />
            <stop offset="100%" stopColor="#F2E8D8" />
          </radialGradient>

          <clipPath id={clipId}>
            <path d={TONGUE_PATH} />
          </clipPath>

          <pattern id={"pat-trpv1-" + idSuffix} width="14" height="10" patternUnits="userSpaceOnUse">
            <path d="M0 5 Q3.5 1.5 7 5 T14 5" fill="none" stroke="#C2452D" strokeWidth="1.0" strokeOpacity="0.55" />
          </pattern>
          <pattern id={"pat-trpm8-" + idSuffix} width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M0 6 H12 M6 0 V12 M2 2 L10 10 M10 2 L2 10" fill="none" stroke="#3B7A8C" strokeWidth="0.7" strokeOpacity="0.5" />
          </pattern>
          <pattern id={"pat-trpa1-" + idSuffix} width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M2 10 L6 2 L10 10" fill="none" stroke="#A67608" strokeWidth="0.9" strokeOpacity="0.55" />
          </pattern>
          <pattern id={"pat-trpv3-" + idSuffix} width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.1" fill="#A0643A" fillOpacity="0.5" />
            <circle cx="8" cy="8" r="1.1" fill="#A0643A" fillOpacity="0.5" />
          </pattern>
          <pattern id={"pat-prp-" + idSuffix} width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 8 L8 0 M0 0 L8 8" fill="none" stroke="#7B4B6A" strokeWidth="0.7" strokeOpacity="0.48" />
          </pattern>
        </defs>

        {/* 1. Soft Palate & Retronasal Arch (OR) */}
        <g
          data-region="soft-palate"
          onClick={() => handleRegionClick("soft-palate")}
          style={{ cursor: "pointer" }}
          opacity={isPureOR ? 1 : opacityForScore(profile.regions["soft-palate"], !regionHighlighted("soft-palate"), regionFocused("soft-palate"))}
        >
          <path
            d="M 58,54 Q 130,22 202,54"
            fill="none"
            stroke={isPureOR || regionFocused("soft-palate") ? accent : INK_2}
            strokeWidth={isPureOR || regionFocused("soft-palate") ? 2.1 : 1.3}
            strokeLinecap="round"
          />
          <path
            d="M 68,58 Q 130,31 192,58"
            fill="none"
            stroke={isPureOR || regionFocused("soft-palate") ? accent : INK_3}
            strokeWidth="0.85"
            strokeDasharray="2.5 2.5"
            strokeOpacity="0.75"
          />
          <g stroke={isPureOR ? accent : INK_2} strokeWidth={isPureOR ? 1.5 : 1.1} fill="none" strokeLinecap="round">
            <path d="M 114,44 C 110,33 114,24 114,15" strokeDasharray="3 2.5" />
            <path d="M 111,18.5 L 114,13.5 L 117,18.5" />
            <path d="M 130,40 C 130,30 130,22 130,13" strokeDasharray="3 2.5" />
            <path d="M 127,16.5 L 130,11.5 L 133,16.5" />
            <path d="M 146,44 C 150,33 146,24 146,15" strokeDasharray="3 2.5" />
            <path d="M 143,18.5 L 146,13.5 L 149,18.5" />
          </g>
          <rect
            x="162"
            y="14"
            width="34"
            height="16"
            rx="8"
            fill={isPureOR ? accent : "#FFFDF9"}
            stroke={isPureOR ? accent : RULE}
            strokeWidth="1"
          />
          <text
            x="179"
            y="25"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="600"
            fontFamily="'JetBrains Mono', monospace"
            fill={isPureOR ? "#FAF7F2" : INK}
          >
            OR
          </text>
        </g>

        {/* Dorsal tongue parchment body & anatomical contour */}
        <g opacity={isPureOR ? 0.36 : 1}>
          <path d={TONGUE_PATH} fill={"url(#" + gradId + ")"} stroke={INK} strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M 130,114 L 130,242" stroke={INK} strokeWidth="0.7" strokeOpacity="0.2" strokeDasharray="2 3" />

          {/* 5. Trigeminal Mucosa & Filiform Surface Overlay */}
          <g
            data-region="trigeminal-mucosa"
            clipPath={"url(#" + clipId + ")"}
            onClick={() => handleRegionClick("trigeminal-mucosa")}
            style={{ cursor: "pointer" }}
            opacity={
              !isPureOR && activeTrigeminalScore > 15
                ? opacityForScore(activeTrigeminalScore, !regionHighlighted("trigeminal-mucosa"), regionFocused("trigeminal-mucosa"))
                : regionFocused("trigeminal-mucosa")
                  ? 0.6
                  : 0.14
            }
          >
            {activeTrigeminal && activeTrigeminalScore > 15 && activeTrigeminalMeta ? (
              <>
                <rect x="70" y="56" width="120" height="202" fill={activeTrigeminalMeta.color} fillOpacity="0.16" />
                {patternId ? <rect x="70" y="56" width="120" height="202" fill={"url(#" + patternId + ")"} /> : null}
              </>
            ) : (
              <g stroke={INK_3} strokeWidth="0.55" strokeOpacity="0.35">
                <line x1="106" y1="130" x2="112" y2="134" />
                <line x1="148" y1="134" x2="154" y2="130" />
                <line x1="100" y1="148" x2="106" y2="152" />
                <line x1="154" y1="152" x2="160" y2="148" />
                <line x1="114" y1="156" x2="120" y2="160" />
                <line x1="140" y1="160" x2="146" y2="156" />
              </g>
            )}
          </g>

          {/* 2. Circumvallate Papillae (Posterior V-row) */}
          <g
            data-region="circumvallate"
            onClick={() => handleRegionClick("circumvallate")}
            style={{ cursor: "pointer" }}
            opacity={
              isPureOR
                ? 0.55
                : opacityForScore(profile.regions.circumvallate, !regionHighlighted("circumvallate"), regionFocused("circumvallate"))
            }
          >
            <path d="M 86,84 L 130,111 L 174,84" fill="none" stroke={INK} strokeWidth="0.7" strokeOpacity="0.28" />
            {CIRCUMVALLATE_DOMES.map(([cx, cy], idx) => (
              <g key={idx}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={regionFocused("circumvallate") ? 5.2 : 4.5}
                  fill="#FFFDF9"
                  stroke={isPureOR ? INK_3 : gustatoryTint}
                  strokeWidth="1.0"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={2.3}
                  fill={isPureOR ? INK_3 : gustatoryTint}
                  fillOpacity={isPureOR ? 0.35 : 0.75}
                />
              </g>
            ))}
          </g>

          {/* 3. Foliate Papillae (Posterior lateral vertical folds) */}
          <g
            data-region="foliate"
            onClick={() => handleRegionClick("foliate")}
            style={{ cursor: "pointer" }}
            opacity={
              isPureOR
                ? 0.55
                : opacityForScore(profile.regions.foliate, !regionHighlighted("foliate"), regionFocused("foliate"))
            }
          >
            <rect
              x="76"
              y="112"
              width="12"
              height="49"
              rx="6"
              fill={isPureOR ? "transparent" : gustatoryTint}
              fillOpacity={regionFocused("foliate") ? 0.28 : 0.16}
            />
            <rect
              x="172"
              y="112"
              width="12"
              height="49"
              rx="6"
              fill={isPureOR ? "transparent" : gustatoryTint}
              fillOpacity={regionFocused("foliate") ? 0.28 : 0.16}
            />
            {FOLIATE_Y.map((y) => (
              <g key={y} stroke={isPureOR ? INK_3 : gustatoryTint} strokeWidth="1.45" strokeLinecap="round">
                <line x1="78" y1={y} x2="86" y2={y + 1.5} />
                <line x1="182" y1={y} x2="174" y2={y + 1.5} />
              </g>
            ))}
          </g>

          {/* 4. Fungiform Papillae (Anterior two-thirds & tip) */}
          <g
            data-region="fungiform"
            onClick={() => handleRegionClick("fungiform")}
            style={{ cursor: "pointer" }}
            opacity={
              isPureOR
                ? 0.55
                : opacityForScore(profile.regions.fungiform, !regionHighlighted("fungiform"), regionFocused("fungiform"))
            }
          >
            {FUNGIFORM_DOTS.map(([cx, cy, r], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={regionFocused("fungiform") ? r + 0.45 : r}
                fill={isPureOR ? INK_3 : gustatoryTint}
                fillOpacity={isPureOR ? 0.35 : 0.78}
                stroke="#FFFDF9"
                strokeWidth="0.55"
              />
            ))}
          </g>
        </g>

        {/* Crisp non-overlapping anatomical margin labels + hairlines */}
        <g fontFamily="var(--font-sans)" fontSize="9.2" fill={INK_2}>
          <line x1="58" y1="30" x2="82" y2="41" stroke={INK_3} strokeWidth="0.65" strokeOpacity="0.55" />
          <text x="6" y="25" fontWeight={isPureOR || regionFocused("soft-palate") ? 700 : 500} fill={isPureOR || regionFocused("soft-palate") ? INK : INK_2}>
            {t(locale, "charts.tongueRegionSoftPalate")}
          </text>
          <text x="6" y="36" fontSize="8.3" fill={INK_3}>
            {t(locale, "charts.tongueBadgeOR")}
          </text>

          <line x1="176" y1="84" x2="195" y2="75" stroke={INK_3} strokeWidth="0.65" strokeOpacity="0.55" />
          <text
            x="255"
            y="77"
            textAnchor="end"
            fontWeight={regionFocused("circumvallate") ? 700 : 500}
            fill={regionFocused("circumvallate") ? INK : INK_2}
          >
            {t(locale, "charts.tongueRegionCircumvallate")}
          </text>

          <line x1="43" y1="136" x2="75" y2="136" stroke={INK_3} strokeWidth="0.65" strokeOpacity="0.55" />
          <text
            x="6"
            y="139"
            fontWeight={regionFocused("foliate") ? 700 : 500}
            fill={regionFocused("foliate") ? INK : INK_2}
          >
            {t(locale, "charts.tongueRegionFoliate")}
          </text>

          <line x1="181" y1="172" x2="200" y2="172" stroke={INK_3} strokeWidth="0.65" strokeOpacity="0.55" />
          <text
            x="255"
            y="170"
            textAnchor="end"
            fontWeight={regionFocused("trigeminal-mucosa") ? 700 : 500}
            fill={regionFocused("trigeminal-mucosa") ? INK : INK_2}
          >
            {t(locale, "charts.tongueRegionTrigeminal")}
          </text>
          <text x="255" y="180" textAnchor="end" fontSize="8.3" fill={INK_3}>
            {t(locale, "charts.tongueRegionMucosa")}
          </text>

          <line x1="56" y1="226" x2="100" y2="226" stroke={INK_3} strokeWidth="0.65" strokeOpacity="0.55" />
          <text
            x="6"
            y="229"
            fontWeight={regionFocused("fungiform") ? 700 : 500}
            fill={regionFocused("fungiform") ? INK : INK_2}
          >
            {t(locale, "charts.tongueRegionFungiform")}
          </text>
        </g>

        <text
          x="130"
          y="273"
          textAnchor="middle"
          fontSize="8.4"
          letterSpacing="0.06em"
          fontFamily="var(--font-sans)"
          fill={INK_3}
        >
          {t(locale, "charts.tongueAnteriorTip")}
        </text>
      </svg>
    </div>
  );

  const detailsPanel = (
    <div className="tongue-details-col">
      {isPureOR ? (
        <div className="tongue-or-callout">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <PathwayGlyph receptor="OR" color={accent} />
            <span style={{ fontWeight: 600, fontSize: 13.5, color: INK }}>
              {t(locale, "charts.tongueOrTitle")} (<span className="mono">OR</span>)
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: INK_2 }}>
            {(profile.olfactoryNoteKey ? t(locale, profile.olfactoryNoteKey, {}, profile.olfactoryNote) : profile.olfactoryNote) ||
              t(locale, "charts.tongueOrDefault")}
          </p>
          {profile.olfactorySource ? (
            <p style={{ margin: "6px 0 0", fontSize: 11.5, color: INK_3 }}>{t(locale, "charts.tongueSource")} {profile.olfactorySource}</p>
          ) : null}
        </div>
      ) : (
        <>
          {profile.activations.length > 0 ? (
            <div className="receptor-pill-list" role="group" aria-label={t(locale, "charts.tongueActiveReceptorsAria")}>
              {profile.activations.map((act) => {
                const meta = RECEPTOR_META[act.receptor];
                const isSelected = selectedReceptor === act.receptor;
                const isHovered = hoveredReceptor === act.receptor;
                const active = isSelected || isHovered;
                return (
                  <button
                    key={act.receptor}
                    type="button"
                    aria-pressed={isSelected}
                    className={active ? "receptor-pill is-active" : "receptor-pill"}
                    style={{
                      borderColor: active ? meta.color : RULE,
                      background: active ? meta.tint : "#FFFDF9",
                    }}
                    onClick={() => handlePillClick(act.receptor)}
                    onMouseEnter={() => setHoveredReceptor(act.receptor)}
                    onMouseLeave={() => setHoveredReceptor(null)}
                  >
                    <PathwayGlyph receptor={act.receptor} color={meta.color} />
                    <span className="receptor-pill-label">{locSensation(act.sensation, locale)}</span>
                    <span className="receptor-pill-symbol">{meta.shortSymbol}</span>
                    <span className="receptor-pill-score">{act.score}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p style={{ margin: "0 0 10px", fontSize: 13, color: INK_2 }}>
              {t(locale, "charts.tongueSubtle")}
            </p>
          )}

          <div className="receptor-readout" aria-live="polite">
            {selectedRegion ? (
              <>
                <div className="receptor-readout-head">
                  <strong>{t(locale, `oralRegion.${selectedRegion}.label`, {}, ORAL_REGION_META[selectedRegion].label)}</strong>
                  <span className="receptor-readout-meta">{ORAL_REGION_META[selectedRegion].innervation}</span>
                </div>
                <p className="receptor-readout-body">{t(locale, `oralRegion.${selectedRegion}.description`, {}, ORAL_REGION_META[selectedRegion].description)}</p>
              </>
            ) : activeActivation ? (
              <>
                <div className="receptor-readout-head">
                  <span>
                    <strong style={{ color: RECEPTOR_META[activeActivation.receptor].color }}>
                      {locSensation(activeActivation.sensation, locale)}
                    </strong>{" "}
                    <span className="mono" style={{ fontSize: 11.5, color: INK_2 }}>
                      {RECEPTOR_META[activeActivation.receptor].symbol}
                    </span>
                  </span>
                  <span className="receptor-readout-meta">
                    {activeActivation.pathway === "gustatory"
                      ? t(locale, "charts.tonguePathwayGustatory")
                      : activeActivation.pathway === "astringency"
                        ? t(locale, "charts.tonguePathwayAstringency")
                        : t(locale, "charts.tonguePathwayTrigeminal")}
                  </span>

                </div>

                {activeActivation.subtypes.length > 0 ? (
                  <p className="receptor-readout-subtypes">
                    {t(locale, "charts.tongueSubtypes")} <span className="mono">{activeActivation.subtypes.join(", ")}</span>
                  </p>
                ) : null}

                <p className="receptor-readout-body">
                  {(activeActivation.implicitNoteKey ? t(locale, activeActivation.implicitNoteKey, {}, activeActivation.implicitNote) : activeActivation.implicitNote) || t(locale, receptorKey(activeActivation.receptor, "mechanism"), {}, RECEPTOR_META[activeActivation.receptor].mechanism)}
                </p>

                {mode === "entry" && activeActivation.compounds.length > 0 ? (
                  <div className="receptor-compound-links">
                    <span style={{ fontSize: 11.5, color: INK_3 }}>{t(locale, "charts.tongueActivatedBy")}</span>
                    {activeActivation.compounds.map((c) => (
                      <Link key={c.compoundId} href={localePath(locale, "/compounds/" + c.compoundId)} className="chip chip-mono">
                        {c.compoundName}
                        <span style={{ opacity: 0.72, marginLeft: 4 }}>· {localizedProminence(c.prominence, locale)}</span>
                      </Link>
                    ))}
                  </div>
                ) : null}

                {activeActivation.source ? (
                  <p className="receptor-readout-source">{t(locale, "charts.tongueSource")} {activeActivation.source}</p>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      )}

      {mode === "entry" && profile.retronasalCompounds.length > 0 ? (
        <div className="retronasal-strip">
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <PathwayGlyph receptor="OR" color={INK_2} />
            <span style={{ fontSize: 12.5, fontWeight: 600, color: INK }}>
              {t(locale, "charts.tongueRetronasalLabel")} (<span className="mono">OR</span>):
            </span>
            <span style={{ fontSize: 12.5, color: INK_2 }}>
              {t(locale, profile.totalLinkedCompounds === 1 ? "charts.tongueRetronasalCountOne" : "charts.tongueRetronasalCountMany", { count: profile.retronasalCompounds.length, total: profile.totalLinkedCompounds })}
            </span>
          </div>
          <div className="retronasal-chips">
            {profile.retronasalCompounds.slice(0, 6).map((c) => (
              <Link key={c.id} href={localePath(locale, "/compounds/" + c.id)} className="chip chip-mono">
                {c.name}
              </Link>
            ))}
            {profile.retronasalCompounds.length > 6 ? (
              <span style={{ fontSize: 11.5, color: INK_3 }}>{t(locale, "charts.tongueMore", { count: profile.retronasalCompounds.length - 6 })}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      className={standalone ? "tongue-receptor-card tongue-receptor-card--standalone" : "tongue-receptor-card"}
      aria-label={cardTitle}
    >
      <div className="tongue-card-header">
        <div>
          <p className="kicker" style={{ margin: "0 0 2px", fontSize: 11 }}>
            {kickerText}
          </p>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 20, color: INK }}>{cardTitle}</h3>
        </div>
        <span
          className="tongue-mode-badge"
          style={
            isPureOR
              ? { background: "rgba(181,83,47,0.12)", color: TERRACOTTA, border: "1px solid rgba(181,83,47,0.35)" }
              : { background: "#FFFDF9", color: INK_2, border: "1px solid " + RULE }
          }
        >
          {isPureOR ? t(locale, "charts.tongueBadgeOR") : t(locale, "charts.tongueBadgeZones")}
        </span>
      </div>

      <div className={standalone ? "tongue-chart-body tongue-chart-body--standalone" : "tongue-chart-body"}>
        {svgMarkup}
        {detailsPanel}
      </div>

      <div className="tongue-disclaimer">
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.48, color: INK_3 }}>
          {t(locale, "charts.tongueDisclaimer")}
        </p>
        <details className="tongue-myth-details">
          <summary>{t(locale, "charts.tongueMythSummary")}</summary>
          <p>
            {t(locale, "charts.tongueMythBody")}
          </p>
        </details>
      </div>
    </section>
  );
}
