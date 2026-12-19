"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiGraph, apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import * as d3 from "d3";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { ENTITY_HREF, type EntityType } from "@/lib/types";
import { FamilyChip } from "@/components/FamilyChip";
import { FamilyGlyph, familyShapePath } from "@/components/FamilyGlyph";
import { PlainCanvas } from "@/components/PlainCanvas";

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

const TYPE_LABEL: Record<EntityType, string> = {
  food: "Foods",
  compound: "Compounds",
  note: "Flavor notes",
  technique: "Techniques",
};

function edgeEnd(end: string | Node) {
  return typeof end === "string" ? end : end.id;
}

/**
 * Default label candidates: prioritize Foods first (so food names are legible by default),
 * plus top-degree hub compounds/notes. Collision detection still prevents overlap.
 */
function defaultLabelIds(nodes: Node[]) {
  if (!nodes.length) return new Set<string>();
  const foods = nodes
    .filter((n) => n.entityType === "food")
    .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));
  const others = nodes
    .filter((n) => n.entityType !== "food")
    .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));

  const out = new Set<string>();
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
  const sp = useSearchParams();
  const spFocusType = sp.get("focusType") ?? initialFocusType ?? "";
  const spFocusId = sp.get("focusId") ?? initialFocusId ?? "";
  const svgRef = useRef<SVGSVGElement>(null);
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
  const [layoutReady, setLayoutReady] = useState(0);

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
  const defaultLabels = useMemo(() => defaultLabelIds(nodes), [nodes]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Connected compounds & paired foods for the selected drawer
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
    const g = svg.append("g");
    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.3, 4]).on("zoom", (event) => {
      g.attr("transform", event.transform.toString());
      const scale = event.transform.k || 1;
      g.selectAll<SVGTextElement, Node>("text.node-label").attr("font-size", (d) =>
        (d.entityType === "food" ? 12.5 : 11) / scale,
      );
    });
    svg.call(zoom);
    svg.on("mouseleave", () => {
      setHover(null);
      setTip(null);
    });

    const simNodes = nodes.map((n) => ({ ...n }));
    const simEdges = edges.map((e) => ({ ...e }));
    const radius = (d: Node) => {
      const base = d.entityType === "food" ? 9.5 : d.entityType === "compound" ? 7 : 6;
      return base + 11 * Math.sqrt(d.degree / maxDegree);
    };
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
          .iterations(3),
      );

    const link = g
      .append("g")
      .attr("class", "graph-links")
      .selectAll("path")
      .data(simEdges)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => {
        if (d.kind.startsWith("pairing-")) return "#B5532F";
        return d.weight >= 3 ? "#8A7752" : "#CFC4B3";
      })
      .attr("stroke-dasharray", (d) => (d.kind.startsWith("pairing-") ? "5 4" : null))
      .attr("stroke-opacity", (d) => (d.kind.startsWith("pairing-") ? 0.42 : d.weight >= 3 ? 0.55 : 0.38))
      .attr("stroke-width", (d) => (d.kind.startsWith("pairing-") ? 1.8 : 0.6 + d.weight * 0.65));

    const node = g
      .append("g")
      .attr("class", "graph-nodes")
      .selectAll<SVGGElement, Node>("g")
      .data(simNodes)
      .join("g")
      .attr("class", "graph-node")
      .style("cursor", "pointer")
      .call(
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

    // Distinct shapes per entityType:
    // 1. Foods: double-ringed solid circle with crisp linen halo + family glyph
    const foodNodes = node.filter((d) => d.entityType === "food");
    foodNodes
      .append("circle")
      .attr("r", (d) => radius(d) + 3.5)
      .attr("fill", "#FAF7F2")
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#2A211C"))
      .attr("stroke-width", 1.4)
      .attr("stroke-opacity", 0.65);
    foodNodes
      .append("circle")
      .attr("r", (d) => radius(d))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].primary : "#EFE8DC"))
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 1.6);
    foodNodes
      .filter((d) => !!d.familyId && d.familyId in FAMILIES)
      .append("path")
      .attr("class", "node-glyph")
      .attr("d", (d) => familyShapePath(FAMILIES[d.familyId as FamilyId].shape))
      .attr("transform", (d) => {
        const size = Math.min(15, radius(d) * 1.15);
        return `translate(${-size / 2},${-size / 2}) scale(${size / 24})`;
      })
      .attr("fill", (d) => FAMILIES[d.familyId as FamilyId].deep)
      .attr("fill-rule", "evenodd")
      .attr("pointer-events", "none");

    // 2. Compounds: rotated diamond with crisp stroke
    const compoundNodes = node.filter((d) => d.entityType === "compound");
    compoundNodes
      .append("path")
      .attr("d", (d) => diamondPath(radius(d) + 2))
      .attr("fill", "#FAF7F2");
    compoundNodes
      .append("path")
      .attr("d", (d) => diamondPath(radius(d)))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].tint : "#F4EFE6"))
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#5A4E45"))
      .attr("stroke-width", 1.75);

    // 3. Flavor notes: dashed soft ring
    const noteNodes = node.filter((d) => d.entityType === "note");
    noteNodes
      .append("circle")
      .attr("r", (d) => radius(d))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].tint : "#EFE8DC"))
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#6F6458"))
      .attr("stroke-width", 1.25)
      .attr("stroke-dasharray", "3 2");

    // 4. Techniques: rounded square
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

    node
      .append("text")
      .attr("class", "node-label")
      .text((d) => d.name)
      .attr("x", (d) => radius(d) + 7)
      .attr("y", 4)
      .attr("font-size", (d) => (d.entityType === "food" ? 12.5 : 11))
      .attr("font-family", "DM Sans, sans-serif")
      .attr("font-weight", (d) => (d.entityType === "food" ? 600 : 400))
      .attr("fill", "#2A211C")
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 3.5)
      .attr("paint-order", "stroke")
      .attr("opacity", (d) => (defaultLabels.has(d.id) ? 1 : 0));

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

    const fit = () => {
      const xs = simNodes.map((d) => d.x ?? 0);
      const ys = simNodes.map((d) => d.y ?? 0);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const dx = Math.max(1, maxX - minX);
      const dy = Math.max(1, maxY - minY);
      const scale = Math.min(1.25, 0.85 / Math.max(dx / width, dy / height));
      const tx = width / 2 - (scale * (minX + maxX)) / 2;
      const ty = height / 2 - (scale * (minY + maxY)) / 2;
      svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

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
    };

    // Pre-settle layout synchronously so food labels & collision avoidance render crisply right away
    sim.stop();
    for (let i = 0; i < 160; i++) sim.tick();
    renderPositions();
    fit();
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
    };
  }, [nodes, edges, maxDegree, defaultLabels]);

  // Highlight neighborhood for BOTH hover and clicked selection (highlighting compounds AND paired foods)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const activeId = hover ?? selected?.id ?? null;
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
      .attr("stroke-opacity", (d) => {
        const isPair = d.kind.startsWith("pairing-");
        const base = isPair ? 0.45 : d.weight >= 3 ? 0.55 : 0.38;
        if (!activeId) return base;
        const s = edgeEnd(d.source);
        const t = edgeEnd(d.target);
        return s === activeId || t === activeId ? Math.max(0.82, base) : 0.05;
      })
      .attr("stroke-width", (d) => {
        const isPair = d.kind.startsWith("pairing-");
        const baseW = isPair ? 1.8 : 0.6 + d.weight * 0.65;
        if (!activeId) return baseW;
        const s = edgeEnd(d.source);
        const t = edgeEnd(d.target);
        return s === activeId || t === activeId ? baseW + 1.1 : baseW;
      });

    const scale = d3.zoomTransform(svgEl).k || 1;
    const labels = d3.select(svgEl).selectAll<SVGTextElement, Node>("text.node-label");
    labels
      .attr("opacity", (d) => {
        if (showAllLabels) return 1;
        if (focusedId && d.id === focusedId) return 1;
        if (activeId && neighbor.has(d.id)) return 1;
        if (activeId) return 0;
        return defaultLabels.has(d.id) ? 1 : 0;
      })
      .attr("font-family", (d) => (focusedId && d.id === focusedId ? "Fraunces, serif" : "DM Sans, sans-serif"))
      .attr("font-size", (d) => ((focusedId && d.id === focusedId ? 15 : d.entityType === "food" ? 12.5 : 11) / scale));

    if (!showAllLabels) {
      const placed: DOMRect[] = [];
      const ranked = labels
        .filter((d) => {
          if (focusedId && d.id === focusedId) return true;
          if (activeId && neighbor.has(d.id)) return true;
          if (activeId) return false;
          return defaultLabels.has(d.id);
        })
        .nodes()
        .sort((a, b) => {
          const da = d3.select(a).datum() as Node;
          const db = d3.select(b).datum() as Node;
          const score = (n: Node) =>
            (focusedId === n.id || activeId === n.id ? 2000 : 0) +
            (n.entityType === "food" ? 500 : 0) +
            n.degree;
          return score(db) - score(da);
        });
      for (const el of ranked) {
        const d = d3.select(el).datum() as Node;
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        const padded = new DOMRect(box.x - 3, box.y - 2, box.width + 6, box.height + 4);
        const hits = placed.some(
          (other) =>
            padded.x < other.x + other.width &&
            padded.x + padded.width > other.x &&
            padded.y < other.y + other.height &&
            padded.y + padded.height > other.y,
        );
        const pinned = focusedId === d.id || activeId === d.id;
        if (hits && !pinned) {
          el.setAttribute("opacity", "0");
        } else {
          placed.push(padded);
        }
      }
    }
  }, [hover, edges, showAllLabels, selected, focusType, focusId, defaultLabels, nodes, layoutReady]);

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
        const first = apiSearch({ q: query }).hits[0];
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

  return (
    <div className="explore-shell canvas-plain">
      <PlainCanvas />
      <div className="wrap network-heading">
        <p className="kicker">View 1</p>
        <h1 className="page-title">Network graph</h1>
      </div>
      <div className="toolbar">
        {(Object.keys(TYPE_LABEL) as EntityType[]).map((t) => (
          <button
            key={t}
            className="pill"
            aria-pressed={types.includes(t)}
            onClick={() => {
              setTip(null);
              setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
            }}
          >
            {TYPE_LABEL[t]}
          </button>
        ))}
        <select className="field" value={cluster} onChange={(e) => { setTip(null); setSelected(null); setCluster(e.target.value); setFocusId(""); }}>
          <option value="">Full graph</option>
          {Object.entries(clusters).map(([id, c]) => (
            <option key={id} value={id}>{c.label}</option>
          ))}
        </select>
        <select className="field" value={hops} onChange={(e) => { setTip(null); setHops(Number(e.target.value)); }}>
          <option value={1}>1 hop</option>
          <option value={2}>2 hops</option>
        </select>
        <input
          className="field"
          placeholder="Search to focus…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") searchFocus(); }}
        />
        <button className="btn btn-secondary" onClick={searchFocus}>Focus</button>
        <button
          className="pill"
          aria-pressed={showAllLabels}
          onClick={() => setShowAllLabels((v) => !v)}
        >
          All labels
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => { setTip(null); setSelected(null); setFocusId(""); setCluster("mediterranean"); setShowAllLabels(false); }}
        >
          Reset
        </button>
      </div>
      <div className="network-stage" style={{ position: "relative" }}>
        <svg ref={svgRef} width="100%" height="72vh" role="img" aria-label="Flavor network graph" />
        {tip ? (
          <div className="network-tip" style={{ left: tip.x + 12, top: tip.y + 12 }}>
            <strong>{tip.node.name}</strong>
            <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{tip.node.entityType}</div>
          </div>
        ) : null}
        {!selected ? (
          <div className="card network-legend">
            <p className="kicker" style={{ marginTop: 0 }}>Node shapes</p>
            <div className="network-legend-shapes">
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <circle r="8.5" fill="#FAF7F2" stroke="#2A211C" strokeWidth="1.3" />
                  <circle r="5.8" fill="#B5532F" />
                </svg>
                <span>Food (double ring)</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <path d="M 0 -7 L 7 0 L 0 7 L -7 0 Z" fill="#F4EFE6" stroke="#5A4E45" strokeWidth="1.5" />
                </svg>
                <span>Compound (diamond)</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <circle r="6.5" fill="#EFE8DC" stroke="#6F6458" strokeWidth="1.2" strokeDasharray="2.5 2" />
                </svg>
                <span>Flavor note (dashed)</span>
              </div>
              <div className="network-legend-item">
                <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden>
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#B5532F" strokeWidth="2" strokeDasharray="3 2" />
                </svg>
                <span>Food pairing edge</span>
              </div>
            </div>
            <p className="kicker" style={{ marginTop: 12 }}>Families</p>
            {WHEEL_ORDER.map((id) => (
              <div className="network-legend-item" key={id}>
                <FamilyGlyph familyId={id} size={15} title={FAMILIES[id].name} />
                <span>{FAMILIES[id].name}</span>
              </div>
            ))}
          </div>
        ) : null}
        {selected ? (
          <aside className="drawer drawer-stage">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <p className="kicker" style={{ margin: 0 }}>{selected.entityType}</p>
              <button className="btn btn-ghost" style={{ padding: "4px 10px" }} onClick={() => setSelected(null)}>Close ×</button>
            </div>
            <h2 className="page-title" style={{ fontSize: 32, margin: "6px 0 10px" }}>{selected.name}</h2>
            <FamilyChip familyId={selected.familyId} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
              <Link className="btn btn-primary" href={ENTITY_HREF[selected.entityType](selected.entityId)}>Open entry</Link>
              <button
                className="btn btn-secondary"
                onClick={() => { setTip(null); setFocusType(selected.entityType); setFocusId(selected.entityId); setCluster(""); }}
              >
                Expand neighborhood
              </button>
            </div>
            {selected.entityType === "food" ? (
              <p style={{ marginTop: 12, fontSize: 13.5 }}>
                <Link href={`/explore/compare?foods=${selected.entityId}`}>Compare</Link>
                {" · "}
                <Link href={`/explore/matrix?ids=${selected.entityId}`}>Open in matrix</Link>
              </p>
            ) : null}
            {selectedConnections.foods.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="kicker" style={{ marginBottom: 6 }}>Paired foods ({selectedConnections.foods.length})</p>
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
                <p className="kicker" style={{ marginBottom: 6 }}>Key compounds ({selectedConnections.compounds.length})</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {selectedConnections.compounds.map((c) => (
                    <button key={c.id} type="button" className="chip chip-mono" style={{ cursor: "pointer" }} onClick={() => setSelected(c)}>
                      {c.name}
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
