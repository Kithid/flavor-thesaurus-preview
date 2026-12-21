"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiGraph, apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { useLocale, useLocaleHref, useT } from "@/components/LocaleContext";
import { localizedEntityLabel, localizedFamilyName } from "@/lib/localeOverlay";
import * as d3 from "d3";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { ENTITY_HREF, type EntityType } from "@/lib/types";
import { FamilyChip } from "@/components/FamilyChip";
import { FamilyGlyph, familyShapePath } from "@/components/FamilyGlyph";
import { PlainCanvas } from "@/components/PlainCanvas";
import {
  computeCircularLayout,
  computeConcentricLayout,
  computeLayeredLayout,
  NETWORK_LAYOUT_MODES,
  parseLayoutMode,
  type ComputedLayout,
  type NetworkLayoutMode,
  type NodePlacement,
} from "./networkLayouts";

type Node = {
  id: string;
  entityType: EntityType;
  entityId: string;
  name: string;
  familyId: string | null;
  degree: number;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
};
type Edge = { source: string | Node; target: string | Node; kind: string; weight: number };

const TYPE_LABEL_KEY: Record<EntityType, string> = {
  food: "nav.foods",
  compound: "nav.compounds",
  note: "nav.notes",
  technique: "nav.techniques",
};

function edgeEnd(end: string | Node) {
  return typeof end === "string" ? end : end.id;
}

function truncateLabel(name: string, maxLen: number) {
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

function angularDistance(a: number, b: number) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

/**
 * Default label candidates: prioritize Foods first (so food names are legible by default),
 * plus top-degree hub compounds/notes. Collision detection still prevents overlap.
 */
function defaultLabelIds(nodes: Node[], mode: NetworkLayoutMode) {
  if (!nodes.length) return new Set<string>();
  const foods = nodes
    .filter((n) => n.entityType === "food")
    .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));
  const others = nodes
    .filter((n) => n.entityType !== "food")
    .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));

  const out = new Set<string>();
  if (mode === "circular" || mode === "layered") {
    // Allow all foods and generous compounds/notes to participate in geometric spacing / collision pass
    for (const f of foods) out.add(f.id);
    const otherCap = mode === "layered" ? Math.min(48, others.length) : Math.min(36, Math.max(12, Math.ceil(others.length * 0.55)));
    for (const o of others.slice(0, otherCap)) out.add(o.id);
    return out;
  }
  if (mode === "concentric") {
    for (const f of foods) out.add(f.id);
    const isDense = nodes.length > 75;
    const otherCap = isDense
      ? Math.min(12, Math.max(6, Math.ceil(others.length * 0.12)))
      : Math.min(20, Math.max(8, Math.ceil(others.length * 0.25)));
    for (const o of others.slice(0, otherCap)) out.add(o.id);
    return out;
  }
  const foodCap = foods.length <= 24 ? foods.length : Math.min(28, Math.ceil(foods.length * 0.35));
  for (const f of foods.slice(0, foodCap)) out.add(f.id);
  const otherCap = Math.min(8, Math.max(4, Math.ceil(others.length * 0.08)));
  for (const o of others.slice(0, otherCap)) out.add(o.id);
  return out;
}

function diamondPath(r: number) {
  const s = r * 1.28;
  return `M 0 ${-s} L ${s} 0 L 0 ${s} L ${-s} 0 Z`;
}

export function NetworkExplorer({
  initialFocusType,
  initialFocusId,
}: {
  initialFocusType?: string;
  initialFocusId?: string;
}) {
  const locale = useLocale();
  const lhref = useLocaleHref();
  const t = useT();
  const sp = useSearchParams();
  const spFocusType = sp.get("focusType") ?? initialFocusType ?? "";
  const spFocusId = sp.get("focusId") ?? initialFocusId ?? "";
  const spLayoutRaw = sp.get("layout");
  const spLayout = parseLayoutMode(spLayoutRaw);
  const svgRef = useRef<SVGSVGElement>(null);
  const placementRef = useRef<Map<string, NodePlacement>>(new Map());
  const ringRadiusRef = useRef<number>(300);
  const suppressLabelsRef = useRef<() => void>(() => {});
  const zoomRafRef = useRef<number | null>(null);

  const [layoutMode, setLayoutMode] = useState<NetworkLayoutMode>("force");
  const [types, setTypes] = useState<EntityType[]>(["food", "compound", "note"]);
  const [hops, setHops] = useState(1);
  const [cluster, setCluster] = useState(spFocusId ? "" : "mediterranean");
  const [focusType, setFocusType] = useState(spFocusType);
  const [focusId, setFocusId] = useState(spFocusId);
  const [query, setQuery] = useState("");
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [clusters, setClusters] = useState<Record<string, { label: string }>>({});
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<Node | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; node: Node } | null>(null);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [layoutReady, setLayoutReady] = useState(0);

  useEffect(() => {
    if (spLayoutRaw) {
      setLayoutMode(spLayout);
    } else if (typeof window !== "undefined" && window.innerWidth < 768) {
      setLayoutMode("layered");
    } else {
      setLayoutMode(spLayout);
    }
  }, [spLayout, spLayoutRaw]);

  function changeLayout(next: NetworkLayoutMode) {
    setTip(null);
    setHover(null);
    setLayoutMode(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "force") url.searchParams.delete("layout");
      else url.searchParams.set("layout", next);
      window.history.replaceState(null, "", url.toString());
    }
  }

  useEffect(() => {
    setTip(null);
    setHover(null);
    if (IS_STATIC_EXPORT) {
      const d = apiGraph({
        types,
        hops,
        focusType: focusType && focusId ? (focusType as EntityType) : undefined,
        focusId: focusType && focusId ? focusId : undefined,
        cluster: !(focusType && focusId) && cluster ? cluster : undefined,
        locale,
      });
      setNodes(d.nodes);
      setEdges(d.edges);
      setClusters(d.clusters);
      return;
    }
    const params = new URLSearchParams();
    params.set("types", types.join(","));
    params.set("hops", String(hops));
    if (focusType && focusId) {
      params.set("focusType", focusType);
      params.set("focusId", focusId);
    } else if (cluster) {
      params.set("cluster", cluster);
    }
    fetch(`/api/graph?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setNodes(d.nodes ?? []);
        setEdges(d.edges ?? []);
        setClusters(d.clusters ?? {});
      });
  }, [types, hops, cluster, focusType, focusId]);

  const maxDegree = useMemo(() => Math.max(1, ...nodes.map((n) => n.degree)), [nodes]);
  const defaultLabels = useMemo(() => defaultLabelIds(nodes, layoutMode), [nodes, layoutMode]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Connected compounds, paired foods & notes for the selected drawer
  const selectedConnections = useMemo(() => {
    if (!selected) return { compounds: [] as Node[], foods: [] as Node[], notes: [] as Node[] };
    const compounds: Node[] = [];
    const foods: Node[] = [];
    const notes: Node[] = [];
    const seen = new Set<string>();
    for (const e of edges) {
      const s = edgeEnd(e.source);
      const t = edgeEnd(e.target);
      const otherId = s === selected.id ? t : t === selected.id ? s : null;
      if (!otherId || seen.has(otherId)) continue;
      seen.add(otherId);
      const other = nodeById.get(otherId);
      if (!other) continue;
      if (other.entityType === "compound") compounds.push(other);
      else if (other.entityType === "food") foods.push(other);
      else if (other.entityType === "note") notes.push(other);
    }
    return {
      compounds: compounds.sort((a, b) => a.name.localeCompare(b.name)),
      foods: foods.sort((a, b) => a.name.localeCompare(b.name)),
      notes: notes.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [selected, edges, nodeById]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || nodes.length === 0) return;
    const width = svgEl.clientWidth || 960;
    const height = svgEl.clientHeight || 640;
    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();

    const defs = svg.append("defs");
    const g = svg.append("g");

    const isForce = layoutMode === "force";
    const radius = (d: Node) => {
      if (isForce) {
        const base = d.entityType === "food" ? 9.5 : d.entityType === "compound" ? 7 : 6;
        return base + 11 * Math.sqrt(d.degree / maxDegree);
      }
      const base = d.entityType === "food" ? 7.2 : d.entityType === "compound" ? 5.6 : 5;
      return base + 4.4 * Math.sqrt(d.degree / maxDegree);
    };

    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.25, 4.5]).on("zoom", (event) => {
      g.attr("transform", event.transform.toString());
      const scale = event.transform.k || 1;
      if (isForce) {
        g.selectAll<SVGTextElement, Node>("text.node-label").attr("font-size", (d) =>
          (d.entityType === "food" ? 12.5 : 11) / scale,
        );
      } else {
        const isNarrow = (svgEl.clientWidth || 960) < 640;
        const clamped = Math.max(isNarrow ? 0.66 : 0.68, Math.min(1.8, scale));
        g.selectAll<SVGTextElement, Node>("text.node-label").attr("font-size", (d) =>
          Math.min(22, (d.entityType === "food" ? 11.2 : 10) / clamped),
        );
      }
      if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = null;
        suppressLabelsRef.current();
      });
    });
    svg.call(zoom);
    svg.on("mouseleave", () => {
      setHover(null);
      setTip(null);
    });

    const simNodes = nodes.map((n) => ({ ...n }));
    const simEdges: Edge[] = edges.map((e) => ({
      ...e,
      source: edgeEnd(e.source),
      target: edgeEnd(e.target),
    }));

    let computed: ComputedLayout | null = null;
    if (!isForce) {
      const normalizedEdges = simEdges.map((e) => ({
        source: String(e.source),
        target: String(e.target),
        kind: e.kind,
        weight: e.weight,
      }));
      if (layoutMode === "circular") {
        computed = computeCircularLayout(simNodes, locale);
      } else if (layoutMode === "concentric") {
        computed = computeConcentricLayout(simNodes, normalizedEdges, locale);
      } else {
        computed = computeLayeredLayout(simNodes, normalizedEdges, locale);
      }
      placementRef.current = computed.positions;
      ringRadiusRef.current =
        computed.ringRadius ?? computed.concentricRings?.[0]?.radius ?? 300;
      for (const n of simNodes) {
        const pos = computed.positions.get(n.id);
        if (pos) {
          n.x = pos.x;
          n.y = pos.y;
        }
      }
    } else {
      placementRef.current = new Map();
    }

    // 1. Background editorial guides for structured layouts
    const guideLayer = g.append("g").attr("class", "graph-guides");
    if (computed?.mode === "circular" && computed.familyArcs && computed.ringRadius) {
      const R = computed.ringRadius;
      guideLayer
        .append("circle")
        .attr("r", R)
        .attr("fill", "none")
        .attr("stroke", "#EAE1D3")
        .attr("stroke-width", 1);

      const arcGen = d3
        .arc<{ startAngle: number; endAngle: number; innerRadius: number; outerRadius: number }>()
        .cornerRadius(3);

      for (let i = 0; i < computed.familyArcs.length; i++) {
        const fa = computed.familyArcs[i];
        const d3Start = fa.startAngle + Math.PI / 2;
        const d3End = fa.endAngle + Math.PI / 2;
        guideLayer
          .append("path")
          .attr(
            "d",
            arcGen({
              startAngle: d3Start,
              endAngle: d3End,
              innerRadius: fa.innerRadius,
              outerRadius: fa.outerRadius,
            }) ?? "",
          )
          .attr("fill", fa.primary)
          .attr("fill-opacity", 0.85);

        // Outer family label along an arc outside the radial node labels
        const labelR = R + (nodes.length > 200 ? 276 : 262);
        const arcSpan = fa.endAngle - fa.startAngle;
        const arcLen = arcSpan * labelR;
        const estWidth = fa.label.length * 9.5 + 16;

        // Subtle outer bracket hairline
        const bracketGen = d3
          .arc<{ startAngle: number; endAngle: number; innerRadius: number; outerRadius: number }>();
        guideLayer
          .append("path")
          .attr(
            "d",
            bracketGen({
              startAngle: d3Start,
              endAngle: d3End,
              innerRadius: labelR - 11,
              outerRadius: labelR - 9.5,
            }) ?? "",
          )
          .attr("fill", fa.primary)
          .attr("fill-opacity", 0.48);

        if (arcLen >= estWidth) {
          // Curved textPath along the outer arc; flip bottom half so text is always right-side up
          const isBottom = Math.sin(fa.midAngle) > 0.12;
          const a0 = isBottom ? fa.endAngle : fa.startAngle;
          const a1 = isBottom ? fa.startAngle : fa.endAngle;
          const x0 = labelR * Math.cos(a0);
          const y0 = labelR * Math.sin(a0);
          const x1 = labelR * Math.cos(a1);
          const y1 = labelR * Math.sin(a1);
          const largeArc = arcSpan > Math.PI ? 1 : 0;
          const sweep = isBottom ? 0 : 1;
          const pathId = `circ-fam-arc-${i}`;
          defs
            .append("path")
            .attr("id", pathId)
            .attr("d", `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${labelR} ${labelR} 0 ${largeArc} ${sweep} ${x1.toFixed(1)} ${y1.toFixed(1)}`);

          guideLayer
            .append("text")
            .attr("font-family", "JetBrains Mono, monospace")
            .attr("font-size", 13)
            .attr("font-weight", 600)
            .attr("letter-spacing", "0.08em")
            .attr("fill", fa.deep)
            .attr("dy", isBottom ? 8 : -2)
            .append("textPath")
            .attr("href", `#${pathId}`)
            .attr("startOffset", "50%")
            .attr("text-anchor", "middle")
            .text(fa.label.toUpperCase());
        } else if (fa.count >= 2 || arcLen >= 34) {
          // Compact short family label radially aligned at midAngle
          const lx = (labelR + 6) * Math.cos(fa.midAngle);
          const ly = (labelR + 6) * Math.sin(fa.midAngle);
          const shortName = fa.label.split(/\s+(?:&|och|і|й)\s+/i)[0].toUpperCase();
          const onLeft = Math.cos(fa.midAngle) < 0;
          guideLayer
            .append("text")
            .attr("x", lx)
            .attr("y", ly)
            .attr("text-anchor", Math.abs(Math.cos(fa.midAngle)) < 0.22 ? "middle" : onLeft ? "end" : "start")
            .attr("dy", "0.35em")
            .attr("font-family", "JetBrains Mono, monospace")
            .attr("font-size", 12)
            .attr("font-weight", 600)
            .attr("letter-spacing", "0.06em")
            .attr("fill", fa.deep)
            .text(shortName);
        }
      }
    } else if (computed?.mode === "concentric" && computed.concentricRings) {
      for (const ring of computed.concentricRings) {
        guideLayer
          .append("circle")
          .attr("r", ring.radius)
          .attr("fill", "none")
          .attr("stroke", "#D7CCBC")
          .attr("stroke-width", 1.1)
          .attr("stroke-dasharray", "4 5");

        const labelText = `${ring.label} (${ring.count})`;
        const approxW = labelText.length * 7.2 + 20;
        const lg = guideLayer.append("g").attr("transform", `translate(0, ${-ring.radius})`);
        const pill = lg.append("rect")
          .attr("x", -approxW / 2)
          .attr("y", -10.5)
          .attr("width", approxW)
          .attr("height", 21)
          .attr("rx", 10.5)
          .attr("fill", "#FAF7F2")
          .attr("stroke", "#DDD3C4")
          .attr("stroke-width", 1);
        lg.append("text")
          .attr("text-anchor", "middle")
          .attr("dy", "0.35em")
          .attr("font-family", "JetBrains Mono, monospace")
          .attr("font-size", 10.5)
          .attr("font-weight", 600)
          .attr("letter-spacing", "0.09em")
          .attr("fill", "#8A7E71")
          .text(labelText);
        // Size the pill to the measured text so longer sv/uk ring labels never spill out
        const tn = lg.select<SVGTextElement>("text").node();
        const measured = tn && typeof tn.getComputedTextLength === "function" ? tn.getComputedTextLength() : 0;
        if (measured > 0) {
          const w = Math.max(approxW, measured + 22);
          pill.attr("x", -w / 2).attr("width", w);
        }
      }
    } else if (computed?.mode === "layered" && computed.layeredColumns) {
      for (const col of computed.layeredColumns) {
        // Vertical column hairline
        guideLayer
          .append("line")
          .attr("x1", col.x)
          .attr("y1", col.topY - 8)
          .attr("x2", col.x)
          .attr("y2", col.bottomY + 8)
          .attr("stroke", "#EAE1D3")
          .attr("stroke-width", 1);

        // Column header
        const headerY = col.topY - 40;
        guideLayer
          .append("text")
          .attr("x", col.x)
          .attr("y", headerY)
          .attr("text-anchor", "middle")
          .attr("font-family", "JetBrains Mono, monospace")
          .attr("font-size", 13)
          .attr("font-weight", 600)
          .attr("letter-spacing", "0.1em")
          .attr("fill", "#6F6458")
          .text(`${col.label} · ${col.count}`);

        guideLayer
          .append("line")
          .attr("x1", col.x - 74)
          .attr("y1", headerY + 11)
          .attr("x2", col.x + 74)
          .attr("y2", headerY + 11)
          .attr("stroke", "#DDD3C4")
          .attr("stroke-width", 1);

        // Subtle family grouping color bars alongside the Food column
        for (const fb of col.familyBrackets) {
          guideLayer
            .append("line")
            .attr("x1", col.x - 16)
            .attr("y1", fb.yStart)
            .attr("x2", col.x - 16)
            .attr("y2", fb.yEnd)
            .attr("stroke", fb.color)
            .attr("stroke-width", 3)
            .attr("stroke-linecap", "round")
            .attr("stroke-opacity", 0.78);
        }
      }
    }

    // 2. Edges
    const defaultEdgeOpacity = (d: Edge) => {
      const isPair = d.kind.startsWith("pairing-");
      if (layoutMode === "circular") return isPair ? 0.48 : d.weight >= 3 ? 0.38 : 0.26;
      if (layoutMode === "concentric" || layoutMode === "layered") return isPair ? 0.5 : d.weight >= 3 ? 0.42 : 0.28;
      return isPair ? 0.42 : d.weight >= 3 ? 0.55 : 0.38;
    };
    const defaultEdgeWidth = (d: Edge) => {
      const isPair = d.kind.startsWith("pairing-");
      if (layoutMode === "circular") return isPair ? 1.55 : d.weight >= 3 ? 1.25 : 0.95;
      if (layoutMode === "concentric" || layoutMode === "layered") return isPair ? 1.55 : 0.8 + d.weight * 0.35;
      return isPair ? 1.8 : 0.6 + d.weight * 0.65;
    };

    const link = g
      .append("g")
      .attr("class", "graph-links")
      .selectAll("path")
      .data(simEdges)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => {
        if (d.kind.startsWith("pairing-")) return "#B5532F";
        return d.weight >= 3 ? "#7D6949" : isForce ? "#CFC4B3" : "#A69783";
      })
      .attr("stroke-dasharray", (d) => (d.kind.startsWith("pairing-") ? "5 4" : null))
      .attr("stroke-opacity", (d) => defaultEdgeOpacity(d))
      .attr("stroke-width", (d) => defaultEdgeWidth(d));

    // 3. Nodes (same 4 distinct editorial shapes across all 4 modes)
    const node = g
      .append("g")
      .attr("class", "graph-nodes")
      .selectAll<SVGGElement, Node>("g")
      .data(simNodes)
      .join("g")
      .attr("class", "graph-node")
      .style("cursor", "pointer");

    // Foods: double-ringed solid circle with linen halo + family glyph
    const foodNodes = node.filter((d) => d.entityType === "food");
    foodNodes
      .append("circle")
      .attr("r", (d) => radius(d) + (isForce ? 3.5 : 2.6))
      .attr("fill", "#FAF7F2")
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#2A211C"))
      .attr("stroke-width", 1.35)
      .attr("stroke-opacity", 0.68);
    foodNodes
      .append("circle")
      .attr("r", (d) => radius(d))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].primary : "#EFE8DC"))
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 1.4);
    foodNodes
      .filter((d) => !!d.familyId && d.familyId in FAMILIES)
      .append("path")
      .attr("class", "node-glyph")
      .attr("d", (d) => familyShapePath(FAMILIES[d.familyId as FamilyId].shape))
      .attr("transform", (d) => {
        const size = Math.min(13, radius(d) * 1.15);
        return `translate(${-size / 2},${-size / 2}) scale(${size / 24})`;
      })
      .attr("fill", (d) => FAMILIES[d.familyId as FamilyId].deep)
      .attr("fill-rule", "evenodd")
      .attr("pointer-events", "none");

    // Compounds: rotated diamond with crisp stroke
    const compoundNodes = node.filter((d) => d.entityType === "compound");
    compoundNodes
      .append("path")
      .attr("d", (d) => diamondPath(radius(d) + 1.8))
      .attr("fill", "#FAF7F2");
    compoundNodes
      .append("path")
      .attr("d", (d) => diamondPath(radius(d)))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].tint : "#F4EFE6"))
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#5A4E45"))
      .attr("stroke-width", 1.65);

    // Flavor notes: dashed soft ring
    const noteNodes = node.filter((d) => d.entityType === "note");
    noteNodes
      .append("circle")
      .attr("r", (d) => radius(d))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].tint : "#EFE8DC"))
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#6F6458"))
      .attr("stroke-width", 1.25)
      .attr("stroke-dasharray", "3 2");

    // Techniques: rounded square
    const techNodes = node.filter((d) => d.entityType === "technique");
    techNodes
      .append("rect")
      .attr("x", (d) => -radius(d))
      .attr("y", (d) => -radius(d))
      .attr("width", (d) => radius(d) * 2)
      .attr("height", (d) => radius(d) * 2)
      .attr("rx", 3)
      .attr("fill", "#2A211C")
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 1.5);

    // 4. Mode-aware labels (in Force mode, draw in a top-level layer above all nodes so shapes never obscure text)
    const labelsLayer = isForce ? g.append("g").attr("class", "labels-layer") : null;
    const labelText = (isForce
      ? labelsLayer!
          .selectAll<SVGTextElement, Node>("text.node-label")
          .data(simNodes)
          .join("text")
      : node.append("text")
    )
      .attr("class", "node-label")
      .text((d) => (layoutMode === "circular" ? truncateLabel(d.name, 20) : layoutMode === "layered" ? truncateLabel(d.name, 26) : locale === "en" ? d.name : truncateLabel(d.name, 28)))
      .attr("font-size", (d) => (isForce ? (d.entityType === "food" ? 12.5 : 11) : d.entityType === "food" ? 11.2 : 10))
      .attr("font-family", "var(--font-sans)")
      .attr("font-weight", (d) => (d.entityType === "food" ? 600 : 400))
      .attr("fill", "#2A211C")
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 3.2)
      .attr("paint-order", "stroke")
      .attr("pointer-events", "none")
      .attr("opacity", (d) => (defaultLabels.has(d.id) ? 1 : 0));

    if (isForce) {
      labelText.attr("x", (d) => radius(d) + 7).attr("y", 4);
    } else {
      labelText.each(function (d) {
        const el = d3.select(this);
        const pos = computed?.positions.get(d.id);
        if (!pos) return;
        if (pos.labelMode === "radial" && pos.angle !== undefined) {
          const deg = (pos.angle * 180) / Math.PI;
          const onLeft = Math.cos(pos.angle) < 0;
          const offset = layoutMode === "circular" ? 29 : radius(d) + 10;
          el.attr("transform", `rotate(${onLeft ? deg + 180 : deg}) translate(${onLeft ? -offset : offset}, 0)`)
            .attr("text-anchor", onLeft ? "end" : "start")
            .attr("dy", "0.35em");
        } else if (pos.labelMode === "left") {
          el.attr("x", -(radius(d) + 24))
            .attr("y", 4)
            .attr("text-anchor", "end");
        } else if (pos.labelMode === "right") {
          el.attr("x", radius(d) + 10)
            .attr("y", 4)
            .attr("text-anchor", "start");
        } else {
          el.attr("x", radius(d) + 8)
            .attr("y", 4)
            .attr("text-anchor", "start");
        }
      });
    }

    node
      .on("mouseenter", (event, d) => {
        setHover(d.id);
        setTip({ x: event.offsetX, y: event.offsetY, node: d });
      })
      .on("mouseleave", () => {
        setHover(null);
        setTip(null);
      })
      .on("click", (event, d) => {
        event.stopPropagation();
        setTip(null);
        setSelected((cur) => (cur?.id === d.id ? null : d));
      });

    svg.on("click", () => {
      setSelected(null);
      setTip(null);
    });

    // Fit viewport cleanly (accounting for right-hand desktop legend so nothing sits behind it)
    const fitBounds = (minX: number, maxX: number, minY: number, maxY: number, maxScale = 1.25) => {
      const reserveRight = width >= 960 ? 244 : 0;
      const usableW = Math.max(300, width - reserveRight);
      const dx = Math.max(1, maxX - minX);
      const dy = Math.max(1, maxY - minY);
      const fill = width < 640 ? 0.94 : 0.88;
      const scale = Math.min(maxScale, fill / Math.max(dx / usableW, dy / height));
      const tx = usableW / 2 - (scale * (minX + maxX)) / 2;
      const ty = height / 2 - (scale * (minY + maxY)) / 2;
      svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    if (!isForce && computed) {
      const layoutRef = computed;
      link.attr("d", (d) => layoutRef.edgePath(edgeEnd(d.source), edgeEnd(d.target), d.kind));
      node.attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
      fitBounds(
        layoutRef.bounds.minX,
        layoutRef.bounds.maxX,
        layoutRef.bounds.minY,
        layoutRef.bounds.maxY,
        1.14,
      );
      setLayoutReady((n) => n + 1);
      return;
    }

    // Force-directed simulation (default mode)
    // v2.0 safeguard: at >350 nodes (e.g. full ~548-node graph), use 2 collision
    // iterations and 110 pre-settle ticks to keep synchronous settle ~535 ms
    // (matching v1.5's 340-node baseline) while keeping <=350-node graphs unchanged.
    const isLargeGraph = simNodes.length > 350;
    const collideIterations = isLargeGraph ? 2 : 3;
    const settleTicks = isLargeGraph ? 110 : 160;
    const sim = d3
      .forceSimulation(simNodes as d3.SimulationNodeDatum[])
      .force(
        "link",
        d3
          .forceLink(simEdges)
          .id((d) => (d as Node).id)
          .distance((d) => ((d as Edge).kind.startsWith("pairing-") ? 130 : 100))
          .strength((d) => ((d as Edge).kind.startsWith("pairing-") ? 0.18 : 0.34)),
      )
      .force("charge", d3.forceManyBody().strength(-190).distanceMax(440))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("x", d3.forceX(width / 2).strength(0.035))
      .force("y", d3.forceY(height / 2).strength(0.035))
      .force(
        "collide",
        d3
          .forceCollide<Node>()
          .radius((d) => radius(d) + 18)
          .iterations(collideIterations),
      );

    node.call(
      d3
        .drag<SVGGElement, Node>()
        .on("start", (event, d) => {
          setTip(null);
          if (!event.active) sim.alphaTarget(0.2).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on("end", (event, d) => {
          if (!event.active) sim.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }) as never,
    );

    const renderPositions = () => {
      link.attr("d", (d) => {
        const s = d.source as Node;
        const t = d.target as Node;
        const dx = (t.x ?? 0) - (s.x ?? 0);
        const dy = (t.y ?? 0) - (s.y ?? 0);
        const dr = Math.sqrt(dx * dx + dy * dy) * 1.6;
        return `M${s.x},${s.y}A${dr},${dr} 0 0,1 ${t.x},${t.y}`;
      });
      node.attr("transform", (d) => `translate(${d.x},${d.y})`);
      if (isForce) {
        labelText.attr("x", (d) => (d.x ?? 0) + radius(d) + 7).attr("y", (d) => (d.y ?? 0) + 4);
      }
    };

    // Pre-settle layout synchronously so food labels & collision avoidance render crisply right away
    sim.stop();
    for (let i = 0; i < settleTicks; i++) sim.tick();
    renderPositions();
    const xs = simNodes.map((d) => d.x ?? 0);
    const ys = simNodes.map((d) => d.y ?? 0);
    fitBounds(Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), 1.25);
    setLayoutReady((n) => n + 1);

    sim.on("tick", renderPositions);
    let cancelled = false;
    sim.on("end", () => {
      if (cancelled) return;
      setLayoutReady((n) => n + 1);
    });

    return () => {
      cancelled = true;
      sim.stop();
      if (zoomRafRef.current !== null) {
        cancelAnimationFrame(zoomRafRef.current);
        zoomRafRef.current = null;
      }
    };
  }, [nodes, edges, maxDegree, defaultLabels, layoutMode, locale]);

  // Highlight neighborhood for BOTH hover and clicked selection (highlighting compounds AND paired foods)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const activeId = hover ?? selected?.id ?? null;
    const activeNode = activeId ? nodeById.get(activeId) ?? null : null;
    const activeColor =
      activeNode?.familyId && activeNode.familyId in FAMILIES
        ? FAMILIES[activeNode.familyId as FamilyId].deep
        : "#B5532F";

    const neighbor = new Set<string>();
    if (activeId) {
      neighbor.add(activeId);
      for (const e of edges) {
        const s = edgeEnd(e.source);
        const t = edgeEnd(e.target);
        if (s === activeId) neighbor.add(t);
        if (t === activeId) neighbor.add(s);
      }
    }
    const focusedId = selected?.id ?? (focusType && focusId ? `${focusType}:${focusId}` : null);

    d3.select(svgEl)
      .selectAll<SVGGElement, Node>("g.graph-node")
      .style("opacity", function () {
        if (!activeId) return 1;
        const d = d3.select(this).datum() as Node;
        return neighbor.has(d.id) ? 1 : 0.14;
      });

    d3.select(svgEl)
      .selectAll<SVGPathElement, Edge>("g.graph-links path")
      .attr("stroke", (d) => {
        const isPair = d.kind.startsWith("pairing-");
        if (activeId) {
          const s = edgeEnd(d.source);
          const t = edgeEnd(d.target);
          if (s === activeId || t === activeId) {
            return isPair ? "#B5532F" : activeColor;
          }
        }
        if (isPair) return "#B5532F";
        return d.weight >= 3 ? "#7D6949" : layoutMode === "force" ? "#CFC4B3" : "#A69783";
      })
      .attr("stroke-opacity", (d) => {
        const isPair = d.kind.startsWith("pairing-");
        const base =
          layoutMode === "circular"
            ? isPair ? 0.48 : d.weight >= 3 ? 0.38 : 0.26
            : layoutMode === "concentric" || layoutMode === "layered"
              ? isPair ? 0.5 : d.weight >= 3 ? 0.42 : 0.28
              : isPair ? 0.45 : d.weight >= 3 ? 0.55 : 0.38;
        if (!activeId) return base;
        const s = edgeEnd(d.source);
        const t = edgeEnd(d.target);
        return s === activeId || t === activeId ? 0.92 : layoutMode === "force" ? 0.05 : 0.035;
      })
      .attr("stroke-width", (d) => {
        const isPair = d.kind.startsWith("pairing-");
        const baseW =
          layoutMode === "circular"
            ? isPair ? 1.35 : d.weight >= 3 ? 1.15 : 0.85
            : layoutMode === "concentric" || layoutMode === "layered"
              ? isPair ? 1.45 : 0.7 + d.weight * 0.35
              : isPair ? 1.8 : 0.6 + d.weight * 0.65;
        if (!activeId) return baseW;
        const s = edgeEnd(d.source);
        const t = edgeEnd(d.target);
        return s === activeId || t === activeId ? Math.max(2.2, baseW + 1.05) : baseW;
      });

    const runLabelSuppression = () => {
      const scale = d3.zoomTransform(svgEl).k || 1;
      const isNarrow = (svgEl.clientWidth || 960) < 640;
      const clampedScale = Math.max(isNarrow ? 0.66 : 0.68, Math.min(1.8, scale));
      const labels = d3.select(svgEl).selectAll<SVGTextElement, Node>("text.node-label");
      labels
        .attr("font-family", (d) => (focusedId && d.id === focusedId ? "var(--font-display)" : "var(--font-sans)"))
        .attr("font-size", (d) => {
          if (layoutMode === "force") {
            return (focusedId && d.id === focusedId ? 15 : d.entityType === "food" ? 12.5 : 11) / scale;
          }
          return Math.min(22, (focusedId && d.id === focusedId ? 13 : d.entityType === "food" ? 11.2 : 10) / clampedScale);
        });

      if (showAllLabels) {
        labels.attr("opacity", 1).attr("display", null);
        return;
      }

      const isCandidate = (d: Node) => {
        if (focusedId && d.id === focusedId) return true;
        if (activeId && neighbor.has(d.id)) return true;
        if (activeId) return false;
        return defaultLabels.has(d.id);
      };

      // Hide non-candidates completely from layout & bounding-box checks; reset candidates for accurate measurement
      labels.each(function (d) {
        if (isCandidate(d)) {
          this.setAttribute("opacity", "1");
          this.removeAttribute("display");
        } else {
          this.setAttribute("opacity", "0");
          this.setAttribute("display", "none");
        }
      });

      const placedRects: DOMRect[] = [];
      // Reserve static guide labels (ring headers, column headers, outer family arc labels) so node labels never collide with them
      svgEl.querySelectorAll<SVGTextElement>("g.graph-guides text").forEach((guideEl) => {
        const gb = guideEl.getBoundingClientRect();
        if (gb.width > 0 && gb.height > 0) {
          placedRects.push(new DOMRect(gb.x - 2, gb.y - 2, gb.width + 4, gb.height + 4));
        }
      });

      const placedRadialAngles: number[] = [];
      const radialScreenRadius = ringRadiusRef.current * scale;

      const overlapsRect = (rect: DOMRect) =>
        placedRects.some(
          (other) =>
            rect.x < other.x + other.width &&
            rect.x + rect.width > other.x &&
            rect.y < other.y + other.height &&
            rect.y + rect.height > other.y,
        );

      const ranked = labels
        .filter((d) => isCandidate(d))
        .nodes()
        .sort((a, b) => {
          const da = d3.select(a).datum() as Node;
          const db = d3.select(b).datum() as Node;
          const score = (n: Node) =>
            (focusedId === n.id || activeId === n.id ? 3000 : 0) +
            (activeId && neighbor.has(n.id) ? 1000 : 0) +
            (n.entityType === "food" ? 500 : n.entityType === "compound" ? 150 : 50) +
            n.degree;
          return score(db) - score(da);
        });

      for (const el of ranked) {
        const d = d3.select(el).datum() as Node;
        const pinned = focusedId === d.id || activeId === d.id;
        const pos = placementRef.current.get(d.id);
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;

        if (pos?.labelMode === "radial" && pos.angle !== undefined) {
          const minArcPx = activeId
            ? 12
            : layoutMode === "circular"
              ? nodes.length > 200
                ? 24
                : 22
              : layoutMode === "concentric" && nodes.length > 75
                ? 18
                : 16;
          const angularHit = placedRadialAngles.some(
            (a) => angularDistance(a, pos.angle!) * radialScreenRadius < minArcPx,
          );
          const padded = new DOMRect(box.x - 2, box.y - 2, box.width + 4, box.height + 4);
          const rectHit = overlapsRect(padded);
          if ((angularHit || rectHit) && !pinned) {
            el.setAttribute("opacity", "0");
            el.setAttribute("display", "none");
          } else {
            placedRadialAngles.push(pos.angle);
            placedRects.push(padded);
          }
          continue;
        }

        const padded = new DOMRect(box.x - 3, box.y - 1.5, box.width + 6, box.height + 3);
        if (overlapsRect(padded) && !pinned) {
          el.setAttribute("opacity", "0");
          el.setAttribute("display", "none");
        } else {
          placedRects.push(padded);
        }
      }
    };

    suppressLabelsRef.current = runLabelSuppression;
    runLabelSuppression();
  }, [hover, edges, showAllLabels, selected, focusType, focusId, defaultLabels, nodes, layoutReady, layoutMode, nodeById]);

  function searchFocus() {
    setTip(null);
    const hit = nodes.find((n) => n.name.toLowerCase().includes(query.toLowerCase()) || n.entityId === query);
    if (hit) {
      setFocusType(hit.entityType);
      setFocusId(hit.entityId);
      setCluster("");
      setSelected(hit);
    } else if (query) {
      if (IS_STATIC_EXPORT) {
        const first = apiSearch({ q: query, locale }).hits[0];
        if (first) {
          setFocusType(first.type);
          setFocusId(first.id);
          setCluster("");
        }
        return;
      }
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then((r) => r.json())
        .then((d) => {
          const first = d.hits?.[0];
          if (first) {
            setFocusType(first.type);
            setFocusId(first.id);
            setCluster("");
          }
        });
    }
  }

  const modeMeta = (id: NetworkLayoutMode) => {
    if (id === "circular") return { label: t("explore.network.modeCircular"), short: t("explore.network.modeCircularShort"), desc: t("explore.network.modeCircularDesc") };
    if (id === "concentric") return { label: t("explore.network.modeConcentric"), short: t("explore.network.modeConcentricShort"), desc: t("explore.network.modeConcentricDesc") };
    if (id === "layered") return { label: t("explore.network.modeLayered"), short: t("explore.network.modeLayeredShort"), desc: t("explore.network.modeLayeredDesc") };
    return { label: t("explore.network.modeForce"), short: t("explore.network.modeForceShort"), desc: t("explore.network.modeForceDesc") };
  };
  const activeModeMeta = modeMeta(layoutMode);
  const activeClusterLabel = cluster ? (clusters[cluster]?.label ?? cluster) : t("explore.network.fullGraph");

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="wrap network-heading">
        <p className="kicker">{t("home.view1Kicker")}</p>
        <h1 className="page-title">{t("explore.networkTitle")}</h1>
      </div>
      <div className="toolbar network-toolbar">
        <div className="network-toolbar-primary">
          <div className="segmented-control" role="group" aria-label="Network layout mode">
            {NETWORK_LAYOUT_MODES.map((m) => {
              const mm = modeMeta(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={layoutMode === m.id}
                  title={mm.desc}
                  onClick={() => changeLayout(m.id)}
                >
                  <span className="segmented-label-full">{mm.label}</span>
                  <span className="segmented-label-short">{mm.short}</span>
                </button>
              );
            })}
          </div>
          <span className="network-mode-caption" title={activeModeMeta.desc}>
            {activeModeMeta.desc}
          </span>
        </div>
        <div className="mobile-controls-row">
          <button
            type="button"
            className="pill mobile-controls-toggle"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            <span>{t("explore.matrixFiltersToggle")}</span>
            <span className="mobile-controls-meta">{activeClusterLabel} · {t("explore.network.typesCount", { count: types.length })}</span>
            <span aria-hidden="true">{mobileFiltersOpen ? "▴" : "▾"}</span>
          </button>
        </div>
        <span className="toolbar-sep" aria-hidden="true" />
        <div className={`network-toolbar-secondary ${mobileFiltersOpen ? "is-open" : ""}`}>
          {(Object.keys(TYPE_LABEL_KEY) as EntityType[]).map((et) => (
            <button
              key={et}
              type="button"
              className="pill"
              aria-pressed={types.includes(et)}
              onClick={() => {
                setTip(null);
                setTypes((cur) => (cur.includes(et) ? cur.filter((x) => x !== et) : [...cur, et]));
              }}
            >
              {t(TYPE_LABEL_KEY[et])}
            </button>
          ))}
          <select className="field" value={cluster} onChange={(e) => { setTip(null); setSelected(null); setCluster(e.target.value); setFocusId(""); }}>
            <option value="">{t("explore.network.fullGraph")}</option>
            {Object.entries(clusters).map(([id, c]) => (
              <option key={id} value={id}>{c.label}</option>
            ))}
          </select>
          <select className="field" value={hops} onChange={(e) => { setTip(null); setHops(Number(e.target.value)); }}>
            <option value={1}>{t("explore.network.hop1")}</option>
            <option value={2}>{t("explore.network.hop2")}</option>
          </select>
          <input
            className="field network-focus-input"
            placeholder={t("explore.network.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") searchFocus(); }}
          />
          <button type="button" className="btn btn-secondary" onClick={searchFocus}>{t("explore.network.focusBtn")}</button>
          <button
            type="button"
            className="pill"
            aria-pressed={showAllLabels}
            onClick={() => setShowAllLabels((v) => !v)}
          >
            {t("explore.network.allLabels")}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setTip(null);
              setSelected(null);
              setFocusId("");
              setCluster("mediterranean");
              setShowAllLabels(false);
            }}
          >
            {t("explore.network.reset")}
          </button>
        </div>
      </div>
      <div className="network-stage" style={{ position: "relative" }}>
        <svg ref={svgRef} width="100%" height="72vh" role="img" aria-label={`Flavor network graph (${layoutMode} layout)`} />
        {tip ? (
          <div className="network-tip" style={{ left: tip.x + 12, top: tip.y + 12 }}>
            <strong>{tip.node.name}</strong>
            <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{localizedEntityLabel(tip.node.entityType, locale)}</div>
          </div>
        ) : null}
        {!selected ? (
          <div className="card network-legend">
            <p className="kicker" style={{ marginTop: 0 }}>{t("explore.network.nodeShapes")}</p>
            <div className="network-legend-shapes">
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <circle r="8.5" fill="#FAF7F2" stroke="#2A211C" strokeWidth="1.3" />
                  <circle r="5.8" fill="#B5532F" />
                </svg>
                <span>{t("explore.network.shapeFood")}</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <path d="M 0 -7 L 7 0 L 0 7 L -7 0 Z" fill="#F4EFE6" stroke="#5A4E45" strokeWidth="1.5" />
                </svg>
                <span>{t("explore.network.shapeCompound")}</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <circle r="6.5" fill="#EFE8DC" stroke="#6F6458" strokeWidth="1.2" strokeDasharray="2.5 2" />
                </svg>
                <span>{t("explore.network.shapeNote")}</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <rect x="-6.5" y="-6.5" width="13" height="13" rx="3" fill="#EDE3D5" stroke="#5A4E45" strokeWidth="1.4" />
                </svg>
                <span>{t("explore.network.shapeTechnique")}</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#B5532F" strokeWidth="2" strokeDasharray="3 2" />
                </svg>
                <span>{t("explore.network.shapePairingEdge")}</span>
              </div>
            </div>
            <p className="kicker" style={{ marginTop: 12 }}>{t("explore.network.families")}</p>
            {WHEEL_ORDER.map((id) => (
              <div className="network-legend-item" key={id}>
                <FamilyGlyph familyId={id} size={15} title={localizedFamilyName(id, locale)} />
                <span>{localizedFamilyName(id, locale)}</span>
              </div>
            ))}
          </div>
        ) : null}
        {selected ? (
          <aside className="drawer drawer-stage">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <p className="kicker" style={{ margin: 0 }}>{localizedEntityLabel(selected.entityType, locale)}</p>
              <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px" }} onClick={() => setSelected(null)}>{t("explore.network.close")}</button>
            </div>
            <h2 className="page-title" style={{ fontSize: 32, margin: "6px 0 10px" }}>{selected.name}</h2>
            <FamilyChip familyId={selected.familyId} locale={locale} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
              <Link className="btn btn-primary" href={lhref(ENTITY_HREF[selected.entityType](selected.entityId))}>{t("explore.viewFullPage")}</Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => { setTip(null); setFocusType(selected.entityType); setFocusId(selected.entityId); setCluster(""); }}
              >
                {t("explore.network.expandNeighborhood")}
              </button>
            </div>
            {selected.entityType === "food" ? (
              <p style={{ marginTop: 12, fontSize: 13.5 }}>
                <Link href={lhref(`/explore/compare?foods=${selected.entityId}`)}>{t("food.compareBtn")}</Link>
                {" · "}
                <Link href={lhref(`/explore/matrix?ids=${selected.entityId}`)}>{t("explore.network.openInMatrix")}</Link>
              </p>
            ) : null}
            {selectedConnections.foods.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="kicker" style={{ marginBottom: 6 }}>{t("explore.network.pairedFoods", { count: selectedConnections.foods.length })}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {selectedConnections.foods.map((f) => (
                    <button key={f.id} type="button" className="pill" onClick={() => setSelected(f)}>
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {selectedConnections.compounds.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="kicker" style={{ marginBottom: 6 }}>{t("explore.network.keyCompounds", { count: selectedConnections.compounds.length })}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {selectedConnections.compounds.map((c) => (
                    <button key={c.id} type="button" className="chip chip-mono" style={{ cursor: "pointer" }} onClick={() => setSelected(c)}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {selectedConnections.notes.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="kicker" style={{ marginBottom: 6 }}>{t("explore.network.flavorNotesCount", { count: selectedConnections.notes.length })}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {selectedConnections.notes.map((n) => (
                    <button key={n.id} type="button" className="pill" onClick={() => setSelected(n)}>
                      {n.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
