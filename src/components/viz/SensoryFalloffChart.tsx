import type { PersistenceCurve } from "@/lib/types";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { localizedFinishLabel, t } from "@/lib/localeOverlay";
import { formatSeconds, PRECISION_LABEL } from "@/lib/persistence";

const INK = "#2A211C";
const INK_2 = "#6B5D52";
const RULE = "#E6DDD0";
const TERRACOTTA = "#B5532F";
export const OVERLAY_COLORS = ["#B5532F", "#4B3F72", "#5F7A3E", "#C28A1E"];

const W = 640;
const H = 272;
const M = { top: 46, right: 22, bottom: 34, left: 40 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];

function niceMax(maxT: number) {
  const step = TICK_STEPS.find((s) => maxT / s <= 6) ?? 7200;
  return { step, max: Math.max(step, Math.ceil(maxT / step) * step) };
}

function curveMaxT(c: PersistenceCurve) {
  return Math.max(c.lingerSeconds || 0, ...c.points.map((p) => p.t), 1);
}

/** Monotone cubic (Fritsch–Carlson) path: smooth without overshooting 0–100. */
function monotonePath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n < 2) return "";
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x || 1e-6);
    m.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(pts[i].x + h).toFixed(1)},${(pts[i].y + h * t[i]).toFixed(1)} ${(pts[i + 1].x - h).toFixed(1)},${(pts[i + 1].y - h * t[i + 1]).toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

function Axes({ max, step }: { max: number; step: number }) {
  const ticks: number[] = [];
  for (let v = 0; v <= max + 1e-6; v += step) ticks.push(v);
  return (
    <g>
      {[0, 25, 50, 75, 100].map((v) => {
        const y = M.top + PH - (v / 100) * PH;
        return (
          <g key={v}>
            <line x1={M.left} x2={M.left + PW} y1={y} y2={y} stroke={RULE} strokeWidth={v === 0 ? 1.2 : 0.8} />
            <text x={M.left - 8} y={y + 3.5} textAnchor="end" fontSize={11.5} fill={INK_2} fontFamily="'JetBrains Mono', monospace">
              {v}
            </text>
          </g>
        );
      })}
      {ticks.map((v) => {
        const x = M.left + (v / max) * PW;
        return (
          <text key={v} x={x} y={M.top + PH + 18} textAnchor="middle" fontSize={11.5} fill={INK_2} fontFamily="'JetBrains Mono', monospace">
            {formatSeconds(v)}
          </text>
        );
      })}
    </g>
  );
}

function scale(max: number) {
  return {
    x: (t: number) => M.left + (Math.min(t, max) / max) * PW,
    y: (i: number) => M.top + PH - (Math.max(0, Math.min(100, i)) / 100) * PH,
  };
}

function Badge({ children, tone = "ink" }: { children: React.ReactNode; tone?: "ink" | "accent" | "muted" }) {
  const styles: Record<string, React.CSSProperties> = {
    ink: { background: INK, color: "#FAF7F2" },
    accent: { background: "rgba(181,83,47,0.12)", color: TERRACOTTA, border: "1px solid rgba(181,83,47,0.35)" },
    muted: { background: "#FFFDF9", color: INK_2, border: `1px solid ${RULE}` },
  };
  return (
    <span
      style={{
        display: "inline-block",
        padding: "3px 10px",
        borderRadius: 999,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        ...styles[tone],
      }}
    >
      {children}
    </span>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#FFFDF9",
  border: `1px solid ${RULE}`,
  borderRadius: 14,
  padding: "18px 20px",
  margin: "24px 0",
};

export function SensoryFalloffChart({
  curve,
  accent = TERRACOTTA,
  title,
  idSuffix = "c",
  locale = DEFAULT_LOCALE,
}: {
  curve?: PersistenceCurve | null;
  accent?: string;
  title?: string;
  idSuffix?: string;
  locale?: Locale;
}) {
  if (!curve || !Array.isArray(curve.points) || curve.points.length < 2) return null;
  const points = [...curve.points].sort((a, b) => a.t - b.t);
  const { max, step } = niceMax(curveMaxT(curve));
  const s = scale(max);
  const pts = points.map((p) => ({ x: s.x(p.t), y: s.y(p.intensity) }));
  const line = monotonePath(pts);
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${s.y(0)} L${pts[0].x.toFixed(1)},${s.y(0)} Z`;
  const gid = `falloff-grad-${idSuffix}`;
  const resolvedTitle = title ?? t(locale, "charts.falloffTitle", undefined, "Sensory falloff");
  const markers = [
    { key: "Onset", label: t(locale, "charts.falloffOnset"), t: curve.onsetSeconds },
    { key: "Peak", label: t(locale, "charts.falloffPeak"), t: curve.peakSeconds },
    { key: "Finish", label: t(locale, "charts.falloffFinish"), t: curve.lingerSeconds },
  ].filter((m) => Number.isFinite(m.t));
  // Stagger label rows when markers are horizontally close, with dynamic pill width (Art spec §6).
  let lastX = -Infinity;
  let row = 0;
  const placed = markers.map((m) => {
    const x = s.x(m.t);
    const w = Math.max(52, Math.round(m.label.length * 6.4) + 16);
    row = x - lastX < Math.max(58, w + 6) ? row + 1 : 0;
    lastX = x;
    const half = w / 2;
    return { ...m, x, w, px: Math.max(half, Math.min(W - half, x)), row: row % 2 };
  });
  return (
    <section style={cardStyle} aria-label={resolvedTitle}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
        <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 20, color: INK }}>{resolvedTitle}</h3>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {curve.finishLabel ? <Badge tone="ink">{t(locale, "charts.falloffFinishBadge", { label: localizedFinishLabel(curve.finishLabel, locale) })}</Badge> : null}
          <Badge tone={curve.precision === "literature-averaged" ? "accent" : "muted"}>
            {curve.precision === "literature-averaged" ? t(locale, "charts.falloffLiterature") : curve.precision === "typical-estimate" ? t(locale, "charts.falloffEstimate") : (PRECISION_LABEL[curve.precision] ?? curve.precision)}
          </Badge>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: "block", marginTop: 8, height: "auto" }}>
        <title>{t(locale, "charts.falloffSvgTitle", { onset: formatSeconds(curve.onsetSeconds), peak: formatSeconds(curve.peakSeconds), finish: formatSeconds(curve.lingerSeconds) })}</title>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity={0.32} />
            <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <Axes max={max} step={step} />
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={accent} strokeWidth={2.4} strokeLinecap="round" />
        {placed.map((m) => (
          <g key={m.key}>
            <line x1={m.x} x2={m.x} y1={M.top - 27 + m.row * 18} y2={M.top + PH} stroke={INK} strokeOpacity={0.35} strokeDasharray="3 3" strokeWidth={0.9} />
            <rect x={m.px - m.w / 2} y={M.top - 42 + m.row * 18} width={m.w} height={15} rx={7.5} fill="#FAF7F2" stroke={INK} strokeOpacity={0.4} strokeWidth={0.8} />
            <text x={m.px} y={M.top - 31 + m.row * 18} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={INK} fontFamily="var(--font-sans)">
              {m.label}
            </text>
          </g>
        ))}
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={2.4} fill="#FFFDF9" stroke={accent} strokeWidth={1.4} />
        ))}
      </svg>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", borderTop: `1px solid ${RULE}`, marginTop: 8 }}>
        {markers.map((m) => (
          <div key={m.key} style={{ padding: "10px 4px 0", textAlign: "center" }}>
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: INK_2 }}>{m.label}</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15, color: INK }}>{formatSeconds(m.t)}</div>
          </div>
        ))}
      </div>
      {curve.note ? <p style={{ margin: "12px 0 0", fontSize: 13.5, color: INK_2 }}>{curve.note}</p> : null}
      {curve.source ? (
        <p style={{ margin: "6px 0 0", fontSize: 11.5, color: INK_2, opacity: 0.85 }}>{t(locale, "charts.falloffCurveSource")} {curve.source}</p>
      ) : null}
    </section>
  );
}

export type OverlaySeries = { id: string; name: string; curve: PersistenceCurve };

export function SensoryFalloffOverlay({ series, locale = DEFAULT_LOCALE }: { series: OverlaySeries[]; locale?: Locale }) {
  const usable = series.filter((s) => s.curve && Array.isArray(s.curve.points) && s.curve.points.length >= 2);
  if (usable.length < 2) return null;
  const { max, step } = niceMax(Math.max(...usable.map((s) => curveMaxT(s.curve))));
  const sc = scale(max);
  return (
    <section style={cardStyle} aria-label={t(locale, "charts.falloffOverlayTitle")}>
      <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 20, color: INK }}>{t(locale, "charts.falloffOverlayTitle")}</h3>
      <p style={{ margin: "4px 0 0", fontSize: 13, color: INK_2 }}>{t(locale, "charts.falloffOverlaySubtitle")}</p>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: "block", marginTop: 8, height: "auto" }}>
        <title>{t(locale, "charts.falloffOverlaySvgTitle")}</title>
        <Axes max={max} step={step} />
        {usable.map((s, i) => {
          const color = OVERLAY_COLORS[i % OVERLAY_COLORS.length];
          const pts = [...s.curve.points].sort((a, b) => a.t - b.t).map((p) => ({ x: sc.x(p.t), y: sc.y(p.intensity) }));
          return (
            <g key={s.id}>
              <path d={monotonePath(pts)} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeDasharray={i % 2 ? "0" : undefined} />
              {pts.map((p, j) => (
                <circle key={j} cx={p.x} cy={p.y} r={2.2} fill="#FFFDF9" stroke={color} strokeWidth={1.3} />
              ))}
            </g>
          );
        })}
      </svg>
      <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        {usable.map((s, i) => (
          <li key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: INK }}>
            <span aria-hidden style={{ width: 18, height: 3, borderRadius: 2, background: OVERLAY_COLORS[i % OVERLAY_COLORS.length], flex: "none" }} />
            <strong style={{ fontWeight: 600 }}>{s.name}</strong>
            {s.curve.finishLabel ? <Badge tone="muted">{localizedFinishLabel(s.curve.finishLabel, locale)}</Badge> : null}
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, color: INK_2 }}>
              {t(locale, "charts.falloffPeakShort")} {formatSeconds(s.curve.peakSeconds)} · {t(locale, "charts.falloffLingerShort")} {formatSeconds(s.curve.lingerSeconds)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
