import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { localizedFamilyName, t } from "@/lib/localeOverlay";
import type { EntityType } from "@/lib/types";

export type NetworkLayoutMode = "force" | "circular" | "concentric" | "layered";

export const NETWORK_LAYOUT_MODES: Array<{
  id: NetworkLayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: "force", label: "Force", shortLabel: "Force", description: "Organic force-directed cluster graph" },
  { id: "circular", label: "Circular Spline", shortLabel: "Circular", description: "Family wheel with bundled Bézier splines" },
  { id: "concentric", label: "Concentric", shortLabel: "Concentric", description: "Layered rings by entity role" },
  { id: "layered", label: "Layered", shortLabel: "Layered", description: "Left-to-right ingredient → molecule → note columns" },
];

export function parseLayoutMode(value: string | null | undefined): NetworkLayoutMode {
  if (value === "circular" || value === "concentric" || value === "layered" || value === "force") {
    return value;
  }
  return "force";
}

export type LayoutNodeInput = {
  id: string;
  entityType: EntityType;
  entityId: string;
  name: string;
  familyId: string | null;
  degree: number;
};

export type LayoutEdgeInput = {
  source: string;
  target: string;
  kind: string;
  weight: number;
};

export type NodePlacement = {
  x: number;
  y: number;
  angle?: number;
  ringIndex?: number;
  colIndex?: number;
  labelMode: "default" | "radial" | "left" | "right" | "middle";
};

export type FamilyArcGuide = {
  familyId: string;
  label: string;
  primary: string;
  deep: string;
  tint: string;
  startAngle: number; // math radians (0 = 3 o'clock)
  endAngle: number;
  midAngle: number;
  innerRadius: number;
  outerRadius: number;
  bundleX: number;
  bundleY: number;
  count: number;
};

export type ConcentricRingGuide = {
  radius: number;
  label: string;
  count: number;
};

export type LayeredColumnGuide = {
  x: number;
  topY: number;
  bottomY: number;
  label: string;
  count: number;
  align: "left" | "middle" | "right";
  familyBrackets: Array<{
    familyId: string;
    color: string;
    yStart: number;
    yEnd: number;
  }>;
};

export type ComputedLayout = {
  mode: Exclude<NetworkLayoutMode, "force">;
  positions: Map<string, NodePlacement>;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  ringRadius?: number;
  familyArcs?: FamilyArcGuide[];
  concentricRings?: ConcentricRingGuide[];
  layeredColumns?: LayeredColumnGuide[];
  edgePath: (sourceId: string, targetId: string, kind: string) => string;
};

const FAMILY_INDEX = new Map<string, number>(WHEEL_ORDER.map((id, i) => [id, i]));
const TYPE_ORDER: Record<EntityType, number> = { food: 0, compound: 1, note: 2, technique: 3 };

function familyOrderKey(familyId: string | null): number {
  if (!familyId) return WHEEL_ORDER.length;
  return FAMILY_INDEX.get(familyId) ?? WHEEL_ORDER.length;
}

function familyMeta(familyId: string, locale: Locale = DEFAULT_LOCALE) {
  if (familyId in FAMILIES) {
    const f = FAMILIES[familyId as FamilyId];
    return { label: localizedFamilyName(familyId, locale), primary: f.primary, deep: f.deep, tint: f.tint };
  }
  return { label: t(locale, "explore.network.otherAndTechniques"), primary: "#8A7E71", deep: "#4E453D", tint: "#EFE8DC" };
}

function circularMeanAngle(angles: number[]): number | null {
  if (!angles.length) return null;
  let sx = 0;
  let sy = 0;
  for (const a of angles) {
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  if (Math.hypot(sx, sy) < 1e-6) return angles[0];
  return Math.atan2(sy, sx);
}

function normalizeAngleFromTop(a: number): number {
  // Normalize into [-PI/2, 3*PI/2) so sorting proceeds clockwise from 12 o'clock
  let v = a;
  while (v < -Math.PI / 2) v += Math.PI * 2;
  while (v >= (3 * Math.PI) / 2) v -= Math.PI * 2;
  return v;
}

function buildAdjacency(edges: LayoutEdgeInput[]): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }
  return adj;
}

/**
 * Circular Spline layout:
 * - Nodes arranged around a wheel grouped by 15-family WHEEL_ORDER
 * - Outer family arc bands + curved/radial family labels
 * - Hierarchical edge-bundling cubic Bézier splines through family centroids
 */
export function computeCircularLayout(
  nodes: LayoutNodeInput[],
  locale: Locale = DEFAULT_LOCALE,
): ComputedLayout {
  const groups = new Map<string, LayoutNodeInput[]>();
  for (const n of nodes) {
    const key = n.familyId && n.familyId in FAMILIES ? n.familyId : "other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(n);
  }

  const orderedKeys = [...groups.keys()].sort((a, b) => familyOrderKey(a === "other" ? null : a) - familyOrderKey(b === "other" ? null : b));
  for (const k of orderedKeys) {
    groups.get(k)!.sort(
      (a, b) =>
        TYPE_ORDER[a.entityType] - TYPE_ORDER[b.entityType] ||
        b.degree - a.degree ||
        a.name.localeCompare(b.name),
    );
  }

  const totalNodes = Math.max(1, nodes.length);
  const numGroups = Math.max(1, orderedKeys.length);
  const ringRadius = Math.max(255, Math.min(540, 170 + totalNodes * 2.9));
  const gapAngle = numGroups > 1 ? Math.min(0.085, (Math.PI * 2 * 0.16) / numGroups) : 0;
  const availableAngle = Math.PI * 2 - gapAngle * numGroups;

  const positions = new Map<string, NodePlacement>();
  const nodeFamilyKey = new Map<string, string>();
  const familyArcs: FamilyArcGuide[] = [];
  const bundleByFamily = new Map<string, { x: number; y: number }>();

  let cursor = -Math.PI / 2;
  for (const key of orderedKeys) {
    const list = groups.get(key)!;
    const span = (list.length / totalNodes) * availableAngle;
    const startAngle = cursor;
    const endAngle = cursor + span;
    const midAngle = (startAngle + endAngle) / 2;
    const meta = familyMeta(key, locale);
    const bundleR = ringRadius * 0.36;
    const bundleX = bundleR * Math.cos(midAngle);
    const bundleY = bundleR * Math.sin(midAngle);
    bundleByFamily.set(key, { x: bundleX, y: bundleY });

    familyArcs.push({
      familyId: key,
      label: meta.label,
      primary: meta.primary,
      deep: meta.deep,
      tint: meta.tint,
      startAngle,
      endAngle,
      midAngle,
      innerRadius: ringRadius + 16,
      outerRadius: ringRadius + 23,
      bundleX,
      bundleY,
      count: list.length,
    });

    const step = span / list.length;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      const angle = startAngle + step * (i + 0.5);
      positions.set(n.id, {
        x: ringRadius * Math.cos(angle),
        y: ringRadius * Math.sin(angle),
        angle,
        labelMode: "radial",
      });
      nodeFamilyKey.set(n.id, key);
    }

    cursor = endAngle + gapAngle;
  }

  const isDense = totalNodes > 200;
  const padX = ringRadius + (isDense ? 360 : 335);
  const padTop = ringRadius + (isDense ? 355 : 330);
  const padBottom = ringRadius + (isDense ? 405 : 365);
  const edgePath = (sourceId: string, targetId: string) => {
    const s = positions.get(sourceId);
    const t = positions.get(targetId);
    if (!s || !t) return "";
    const fs = nodeFamilyKey.get(sourceId);
    const ft = nodeFamilyKey.get(targetId);
    if (fs && fs === ft) {
      // Same-family edge: gentle inward quadratic curve
      const mx = (s.x + t.x) / 2;
      const my = (s.y + t.y) / 2;
      const cx = mx * 0.56;
      const cy = my * 0.56;
      return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
    }
    // Cross-family edge: hierarchical edge bundling cubic Bézier through family bundle hubs
    const bs = (fs && bundleByFamily.get(fs)) || { x: 0, y: 0 };
    const bt = (ft && bundleByFamily.get(ft)) || { x: 0, y: 0 };
    const c1x = bs.x * 0.62 + s.x * 0.44 * 0.38;
    const c1y = bs.y * 0.62 + s.y * 0.44 * 0.38;
    const c2x = bt.x * 0.62 + t.x * 0.44 * 0.38;
    const c2y = bt.y * 0.62 + t.y * 0.44 * 0.38;
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
  };

  return {
    mode: "circular",
    positions,
    bounds: { minX: -padX, maxX: padX, minY: -padTop, maxY: padBottom },
    ringRadius,
    familyArcs,
    edgePath,
  };
}

/**
 * Concentric layout:
 * - Outer ring: Foods & Drinks (grouped by flavor family)
 * - Middle ring: Aroma Compounds (barycenter-ordered to minimize crossings)
 * - Inner ring: Flavor Notes & Techniques (barycenter-ordered)
 * - Gracefully collapses empty rings when filtered
 */
export function computeConcentricLayout(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  locale: Locale = DEFAULT_LOCALE,
): ComputedLayout {
  const foods = nodes.filter((n) => n.entityType === "food");
  const compounds = nodes.filter((n) => n.entityType === "compound");
  const notesAndTech = nodes.filter((n) => n.entityType === "note" || n.entityType === "technique");

  const hasNotes = notesAndTech.some((n) => n.entityType === "note");
  const hasTech = notesAndTech.some((n) => n.entityType === "technique");
  const innerLabel =
    hasNotes && hasTech
      ? t(locale, "explore.network.colNotesTechniques")
      : hasNotes
        ? t(locale, "explore.network.colFlavorNotes")
        : t(locale, "explore.network.colTechniques");

  const ringSpecs: Array<{ label: string; items: LayoutNodeInput[]; isOuter: boolean }> = [];
  if (foods.length > 0) ringSpecs.push({ label: t(locale, "explore.network.colFoodsDrinks"), items: foods, isOuter: true });
  if (compounds.length > 0) ringSpecs.push({ label: t(locale, "explore.network.colAromaCompounds"), items: compounds, isOuter: false });
  if (notesAndTech.length > 0) ringSpecs.push({ label: innerLabel, items: notesAndTech, isOuter: false });

  const outerCount = ringSpecs[0]?.items.length ?? 1;
  const rOuter = Math.max(295, Math.min(430, 210 + outerCount * 4.2));
  const radii =
    ringSpecs.length === 3
      ? [rOuter, Math.round(rOuter * 0.68), Math.round(rOuter * 0.41)]
      : ringSpecs.length === 2
        ? [Math.round(rOuter * 0.92), Math.round(rOuter * 0.5)]
        : [Math.round(rOuter * 0.8)];

  const adj = buildAdjacency(edges);
  const positions = new Map<string, NodePlacement>();
  const placedAngle = new Map<string, number>();
  const familyMeanAngle = new Map<string, number>();
  const concentricRings: ConcentricRingGuide[] = [];

  for (let rIdx = 0; rIdx < ringSpecs.length; rIdx++) {
    // Wider angular gap around 12 o'clock on inner rings so quiet ring header badges never collide with nodes
    const topGap = rIdx === 0 ? 0.16 : rIdx === 1 ? 0.28 : 0.46;
    const startBase = -Math.PI / 2 + topGap / 2;
    const usableSpan = Math.PI * 2 - topGap;
    const spec = ringSpecs[rIdx];
    const radius = radii[rIdx];
    concentricRings.push({ radius, label: spec.label, count: spec.items.length });

    let ordered: LayoutNodeInput[];
    if (rIdx === 0) {
      ordered = [...spec.items].sort(
        (a, b) =>
          familyOrderKey(a.familyId) - familyOrderKey(b.familyId) ||
          a.name.localeCompare(b.name),
      );
    } else {
      // Order by circular mean angle of already-placed neighbors (barycenter)
      const scored = spec.items.map((n) => {
        const nbrs = adj.get(n.id);
        const angles: number[] = [];
        if (nbrs) {
          for (const nid of nbrs) {
            const a = placedAngle.get(nid);
            if (a !== undefined) angles.push(a);
          }
        }
        let target = circularMeanAngle(angles);
        if (target === null && n.familyId && familyMeanAngle.has(n.familyId)) {
          target = familyMeanAngle.get(n.familyId)!;
        }
        const sortKey =
          target !== null
            ? normalizeAngleFromTop(target)
            : -Math.PI / 2 + (familyOrderKey(n.familyId) / (WHEEL_ORDER.length + 1)) * Math.PI * 2;
        return { node: n, sortKey };
      });
      scored.sort((a, b) => a.sortKey - b.sortKey || a.node.name.localeCompare(b.node.name));
      ordered = scored.map((s) => s.node);
    }

    const familyAnglesAccum = new Map<string, number[]>();
    const count = ordered.length;
    for (let i = 0; i < count; i++) {
      const n = ordered[i];
      const angle = count === 1 && rIdx === ringSpecs.length - 1 && ringSpecs.length > 1
        ? Math.PI / 2
        : startBase + ((i + 0.5) / count) * usableSpan;
      const x = count === 1 && rIdx === ringSpecs.length - 1 && ringSpecs.length > 1 ? 0 : radius * Math.cos(angle);
      const y = count === 1 && rIdx === ringSpecs.length - 1 && ringSpecs.length > 1 ? 0 : radius * Math.sin(angle);
      positions.set(n.id, {
        x,
        y,
        angle,
        ringIndex: rIdx,
        labelMode: rIdx === 0 ? "radial" : "default",
      });
      placedAngle.set(n.id, angle);
      if (rIdx === 0 && n.familyId) {
        if (!familyAnglesAccum.has(n.familyId)) familyAnglesAccum.set(n.familyId, []);
        familyAnglesAccum.get(n.familyId)!.push(angle);
      }
    }

    if (rIdx === 0) {
      for (const [fid, arr] of familyAnglesAccum.entries()) {
        const m = circularMeanAngle(arr);
        if (m !== null) familyMeanAngle.set(fid, m);
      }
    }
  }

  const maxR = radii[0] ?? 295;
  const longestOuter = ringSpecs[0]?.items.reduce((m, n) => Math.max(m, n.name.length), 14) ?? 14;
  const labelAllowance = Math.max(210, Math.min(280, Math.round(longestOuter * 8.5) + 80));
  const padX = maxR + labelAllowance;
  const padY = maxR + labelAllowance + 30;

  const edgePath = (sourceId: string, targetId: string) => {
    const s = positions.get(sourceId);
    const t = positions.get(targetId);
    if (!s || !t) return "";
    if (s.ringIndex === t.ringIndex) {
      // Same-ring arc: pull softly inward toward center so it never collides with outer labels
      const cx = (s.x + t.x) * 0.36;
      const cy = (s.y + t.y) * 0.36;
      return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
    }
    // Cross-ring arc: gentle inward curve
    const mx = (s.x + t.x) / 2;
    const my = (s.y + t.y) / 2;
    const cx = mx * 0.86;
    const cy = my * 0.86;
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
  };

  return {
    mode: "concentric",
    positions,
    bounds: { minX: -padX, maxX: padX, minY: -padY, maxY: padY },
    concentricRings,
    edgePath,
  };
}

/**
 * Layered (Bipartite / Sankey-style columns) layout:
 * - Left column: Foods & Drinks (grouped by family with subtle color ticks)
 * - Middle column: Aroma Compounds (ordered by barycenter of connected foods)
 * - Right column: Flavor Notes & Techniques (ordered by barycenter of connected compounds/foods)
 * - Horizontal cubic Bézier splines across columns + gentle side-arcs for same-column pairings
 */
export function computeLayeredLayout(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  locale: Locale = DEFAULT_LOCALE,
): ComputedLayout {
  const foods = nodes.filter((n) => n.entityType === "food");
  const compounds = nodes.filter((n) => n.entityType === "compound");
  const notesAndTech = nodes.filter((n) => n.entityType === "note" || n.entityType === "technique");

  const hasNotes = notesAndTech.some((n) => n.entityType === "note");
  const hasTech = notesAndTech.some((n) => n.entityType === "technique");
  const rightLabel =
    hasNotes && hasTech
      ? t(locale, "explore.network.colNotesTechniques")
      : hasNotes
        ? t(locale, "explore.network.colFlavorNotes")
        : t(locale, "explore.network.colTechniques");

  const colSpecs: Array<{ label: string; items: LayoutNodeInput[]; isFoodCol: boolean }> = [];
  if (foods.length > 0) colSpecs.push({ label: t(locale, "explore.network.colFoodsDrinks"), items: foods, isFoodCol: true });
  if (compounds.length > 0) colSpecs.push({ label: t(locale, "explore.network.colAromaCompounds"), items: compounds, isFoodCol: false });
  if (notesAndTech.length > 0) colSpecs.push({ label: rightLabel, items: notesAndTech, isFoodCol: false });

  const numCols = colSpecs.length;
  const colXs =
    numCols === 3 ? [-430, 0, 430] : numCols === 2 ? [-260, 260] : [0];

  const maxColLen = Math.max(1, ...colSpecs.map((c) => c.items.length));
  const totalHeight = Math.max(540, Math.min(820, maxColLen * 16.5));
  const topY = -totalHeight / 2;
  const bottomY = totalHeight / 2;

  const adj = buildAdjacency(edges);
  const positions = new Map<string, NodePlacement>();
  const placedY = new Map<string, number>();
  const familyMeanY = new Map<string, number>();
  const layeredColumns: LayeredColumnGuide[] = [];

  for (let cIdx = 0; cIdx < numCols; cIdx++) {
    const spec = colSpecs[cIdx];
    const x = colXs[cIdx];
    const align: "left" | "middle" | "right" =
      numCols === 1 ? "left" : cIdx === 0 ? "left" : cIdx === numCols - 1 ? "right" : "middle";

    let ordered: LayoutNodeInput[];
    if (cIdx === 0) {
      ordered = [...spec.items].sort(
        (a, b) =>
          familyOrderKey(a.familyId) - familyOrderKey(b.familyId) ||
          a.name.localeCompare(b.name),
      );
    } else {
      const scored = spec.items.map((n) => {
        const nbrs = adj.get(n.id);
        const ys: number[] = [];
        if (nbrs) {
          for (const nid of nbrs) {
            const py = placedY.get(nid);
            if (py !== undefined) ys.push(py);
          }
        }
        let targetY: number;
        if (ys.length > 0) {
          targetY = ys.reduce((a, b) => a + b, 0) / ys.length;
        } else if (n.familyId && familyMeanY.has(n.familyId)) {
          targetY = familyMeanY.get(n.familyId)!;
        } else {
          targetY = topY + (familyOrderKey(n.familyId) / (WHEEL_ORDER.length + 1)) * totalHeight;
        }
        return { node: n, targetY };
      });
      scored.sort((a, b) => a.targetY - b.targetY || a.node.name.localeCompare(b.node.name));
      ordered = scored.map((s) => s.node);
    }

    const familyBrackets: LayeredColumnGuide["familyBrackets"] = [];
    const familyYs = new Map<string, number[]>();

    // For Food column, add tiny visual breathing room between family clusters
    if (spec.isFoodCol && ordered.length > 1) {
      let groupTransitions = 0;
      for (let i = 1; i < ordered.length; i++) {
        if ((ordered[i].familyId ?? "other") !== (ordered[i - 1].familyId ?? "other")) {
          groupTransitions += 1;
        }
      }
      const gapWeight = 0.45;
      const units = ordered.length - 1 + groupTransitions * gapWeight;
      const unitStep = units > 0 ? totalHeight / units : 0;

      let acc = 0;
      let curFam = ordered[0].familyId ?? "other";
      let famStartY = topY;
      for (let i = 0; i < ordered.length; i++) {
        const n = ordered[i];
        const fam = n.familyId ?? "other";
        if (i > 0) {
          acc += fam !== curFam ? 1 + gapWeight : 1;
        }
        const y = topY + acc * unitStep;
        if (i > 0 && fam !== curFam) {
          const prevY = placedY.get(ordered[i - 1].id) ?? y;
          familyBrackets.push({
            familyId: curFam,
            color: familyMeta(curFam).primary,
            yStart: famStartY - 6,
            yEnd: prevY + 6,
          });
          curFam = fam;
          famStartY = y;
        }
        positions.set(n.id, { x, y, colIndex: cIdx, labelMode: align });
        placedY.set(n.id, y);
        if (n.familyId) {
          if (!familyYs.has(n.familyId)) familyYs.set(n.familyId, []);
          familyYs.get(n.familyId)!.push(y);
        }
      }
      const lastY = placedY.get(ordered[ordered.length - 1].id) ?? bottomY;
      familyBrackets.push({
        familyId: curFam,
        color: familyMeta(curFam).primary,
        yStart: famStartY - 6,
        yEnd: lastY + 6,
      });
    } else {
      const count = ordered.length;
      const step = count > 1 ? totalHeight / (count - 1) : 0;
      for (let i = 0; i < count; i++) {
        const n = ordered[i];
        const y = count === 1 ? 0 : topY + i * step;
        positions.set(n.id, { x, y, colIndex: cIdx, labelMode: align });
        placedY.set(n.id, y);
        if (cIdx === 0 && n.familyId) {
          if (!familyYs.has(n.familyId)) familyYs.set(n.familyId, []);
          familyYs.get(n.familyId)!.push(y);
        }
      }
    }

    if (cIdx === 0) {
      for (const [fid, arr] of familyYs.entries()) {
        familyMeanY.set(fid, arr.reduce((a, b) => a + b, 0) / arr.length);
      }
    }

    layeredColumns.push({
      x,
      topY,
      bottomY,
      label: spec.label,
      count: ordered.length,
      align,
      familyBrackets,
    });
  }

  const leftPad = (colXs[0] ?? 0) - 220;
  const rightPad = (colXs[colXs.length - 1] ?? 0) + 220;

  const edgePath = (sourceId: string, targetId: string) => {
    const s = positions.get(sourceId);
    const t = positions.get(targetId);
    if (!s || !t) return "";
    if (s.colIndex === t.colIndex) {
      // Same-column edge (e.g., food-to-food pairing in Left col): gentle side arc clear of labels
      const isRightmost = s.colIndex === numCols - 1 && numCols > 1;
      const bow = Math.min(72, 22 + Math.abs(t.y - s.y) * 0.16) * (isRightmost ? -1 : 1);
      const cx = s.x + bow;
      const cy = (s.y + t.y) / 2;
      return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
    }
    // Cross-column Sankey-style horizontal cubic Bézier spline
    const mx = (s.x + t.x) / 2;
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} C ${mx.toFixed(1)} ${s.y.toFixed(1)}, ${mx.toFixed(1)} ${t.y.toFixed(1)}, ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
  };

  return {
    mode: "layered",
    positions,
    bounds: {
      minX: leftPad,
      maxX: rightPad,
      minY: topY - 72,
      maxY: bottomY + 36,
    },
    layeredColumns,
    edgePath,
  };
}
