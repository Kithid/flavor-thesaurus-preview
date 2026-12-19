import type { PersistenceCurve } from "./types";

/** True when a value is a usable persistence curve (>= 2 numeric points). */
export function isPersistenceCurve(v: unknown): v is PersistenceCurve {
  if (!v || typeof v !== "object") return false;
  const c = v as Partial<PersistenceCurve>;
  return (
    Array.isArray(c.points) &&
    c.points.filter((p) => p && Number.isFinite(Number(p.t)) && Number.isFinite(Number(p.intensity))).length >= 2
  );
}

export function cleanCurve(v: unknown): PersistenceCurve | undefined {
  if (!isPersistenceCurve(v)) return undefined;
  const points = v.points
    .filter((p) => p && Number.isFinite(Number(p.t)) && Number.isFinite(Number(p.intensity)))
    .map((p) => ({ t: Math.max(0, Number(p.t)), intensity: Math.max(0, Math.min(100, Number(p.intensity))) }))
    .sort((a, b) => a.t - b.t);
  return { ...v, points };
}

export function formatSeconds(sec: number): string {
  const s = Math.round(sec);
  if (s < 60) return s + "s";
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? m + "m " + r + "s" : m + "m";
  }
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return m ? h + "h " + m + "m" : h + "h";
}

export const PRECISION_LABEL: Record<string, string> = {
  "literature-averaged": "Literature-averaged",
  "typical-estimate": "Typical sensory estimate",
};
