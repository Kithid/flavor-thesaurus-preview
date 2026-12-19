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

function highDegreeIds(nodes: Node[]) {
  if (!nodes.length) return new Set<string>();
  const ranked = [...nodes].sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));
  const count = Math.min(12, Math.max(6, Math.ceil(ranked.length * 0.15)));
  return new Set(ranked.slice(0, count).map((n) => n.id));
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
  const labeledHighDegree = useMemo(() => highDegreeIds(nodes), [nodes]);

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
      g.selectAll<SVGTextElement, Node>("text.node-label").attr("font-size", () => 12 / scale);
    });
    svg.call(zoom);

    const simNodes = nodes.map((n) => ({ ...n }));
    const simEdges = edges.map((e) => ({ ...e }));
    const radius = (d: Node) => 6 + 14 * Math.sqrt(d.degree / maxDegree);
    const sim = d3
      .forceSimulation(simNodes as d3.SimulationNodeDatum[])
      .force(
        "link",
        d3
          .forceLink(simEdges)
          .id((d) => (d as Node).id)
          .distance(104)
          .strength(0.32),
      )
      .force("charge", d3.forceManyBody().strength(-170).distanceMax(420))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("x", d3.forceX(width / 2).strength(0.035))
      .force("y", d3.forceY(height / 2).strength(0.035))
      .force(
        "collide",
        d3
          .forceCollide<Node>()
          .radius((d) => radius(d) + 16)
          .iterations(3),
      );

    const link = g
      .append("g")
      .attr("class", "graph-links")
      .selectAll("path")
      .data(simEdges)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => (d.weight >= 3 ? "#B5532F" : "#CFC4B3"))
      .attr("stroke-opacity", (d) => (d.weight >= 3 ? 0.6 : 0.45))
      .attr("stroke-width", (d) => 0.5 + d.weight);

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

    node
      .append("circle")
      .attr("r", (d) => radius(d))
      .attr("fill", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].primary : "#EFE8DC"))
      .attr("stroke", (d) => (d.familyId && d.familyId in FAMILIES ? FAMILIES[d.familyId as FamilyId].deep : "#5A4E45"))
      .attr("stroke-width", 1.5)
      .attr("paint-order", "stroke")
      .style("filter", "drop-shadow(0 0 0 #FAF7F2)");

    node
      .append("circle")
      .attr("r", (d) => radius(d) + 3)
      .attr("fill", "none")
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 3);

    node
      .filter((d) => radius(d) * 2 >= 14 && !!d.familyId && d.familyId in FAMILIES)
      .append("path")
      .attr("class", "node-glyph")
      .attr("d", (d) => familyShapePath(FAMILIES[d.familyId as FamilyId].shape))
      .attr("transform", (d) => {
        const size = Math.min(16, radius(d) * 1.2);
        return `translate(${-size / 2},${-size / 2}) scale(${size / 24})`;
      })
      .attr("fill", (d) => FAMILIES[d.familyId as FamilyId].deep)
      .attr("fill-rule", "evenodd")
      .attr("pointer-events", "none");

    node
      .append("text")
      .attr("class", "node-label")
      .text((d) => d.name)
      .attr("x", 14)
      .attr("y", 4)
      .attr("font-size", 12)
      .attr("font-family", "DM Sans, sans-serif")
      .attr("font-weight", 500)
      .attr("fill", "#2A211C")
      .attr("stroke", "#FAF7F2")
      .attr("stroke-width", 3)
      .attr("paint-order", "stroke")
      .attr("opacity", (d) => (labeledHighDegree.has(d.id) ? 1 : 0));

    node
      .on("mouseenter", (event, d) => {
        setHover(d.id);
        setTip({ x: event.offsetX, y: event.offsetY, node: d });
      })
      .on("mouseleave", () => {
        setHover(null);
        setTip(null);
      })
      .on("click", (_, d) => setSelected(d));

    const fit = () => {
      const xs = simNodes.map((d) => d.x ?? 0);
      const ys = simNodes.map((d) => d.y ?? 0);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const dx = Math.max(1, maxX - minX);
      const dy = Math.max(1, maxY - minY);
      const scale = Math.min(1.25, 0.88 / Math.max(dx / width, dy / height));
      const tx = width / 2 - (scale * (minX + maxX)) / 2;
      const ty = height / 2 - (scale * (minY + maxY)) / 2;
      svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    sim.on("tick", () => {
      link.attr("d", (d) => {
        const s = d.source as Node;
        const t = d.target as Node;
        const dx = (t.x ?? 0) - (s.x ?? 0);
        const dy = (t.y ?? 0) - (s.y ?? 0);
        const dr = Math.sqrt(dx * dx + dy * dy) * 1.6;
        return `M${s.x},${s.y}A${dr},${dr} 0 0,1 ${t.x},${t.y}`;
      });
      node.attr("transform", (d) => `translate(${d.x},${d.y})`);
    });
    let cancelled = false;
    sim.on("end", () => {
      if (cancelled) return;
      fit();
      setLayoutReady((n) => n + 1);
    });

    return () => {
      cancelled = true;
      sim.stop();
    };
  }, [nodes, edges, maxDegree, labeledHighDegree]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const neighbor = new Set<string>();
    if (hover) {
      neighbor.add(hover);
      for (const e of edges) {
        const s = edgeEnd(e.source);
        const t = edgeEnd(e.target);
        if (s === hover) neighbor.add(t);
        if (t === hover) neighbor.add(s);
      }
    }
    const focusedId = selected?.id ?? (focusType && focusId ? `${focusType}:${focusId}` : null);

    d3.select(svgEl)
      .selectAll<SVGGElement, Node>("g.graph-node")
      .style("opacity", function () {
        if (!hover) return 1;
        const d = d3.select(this).datum() as Node;
        return neighbor.has(d.id) ? 1 : 0.12;
      });

    d3.select(svgEl)
      .selectAll<SVGPathElement, Edge>("g.graph-links path")
      .attr("stroke-opacity", (d) => {
        const base = d.weight >= 3 ? 0.6 : 0.45;
        if (!hover) return base;
        const s = edgeEnd(d.source);
        const t = edgeEnd(d.target);
        return s === hover || t === hover ? base : 0.06;
      });

    const scale = d3.zoomTransform(svgEl).k || 1;
    const labels = d3.select(svgEl).selectAll<SVGTextElement, Node>("text.node-label");
    labels
      .attr("opacity", (d) => {
        if (showAllLabels) return 1;
        if (focusedId && d.id === focusedId) return 1;
        if (hover && neighbor.has(d.id)) return 1;
        return labeledHighDegree.has(d.id) ? 1 : 0;
      })
      .attr("font-family", (d) => (focusedId && d.id === focusedId ? "Fraunces, serif" : "DM Sans, sans-serif"))
      .attr("font-size", (d) => ((focusedId && d.id === focusedId ? 16 : 12) / scale));

    if (!showAllLabels) {
      const placed: DOMRect[] = [];
      const ranked = labels
        .filter((d) => {
          if (focusedId && d.id === focusedId) return true;
          if (hover && neighbor.has(d.id)) return true;
          return labeledHighDegree.has(d.id);
        })
        .nodes()
        .sort((a, b) => {
          const da = d3.select(a).datum() as Node;
          const db = d3.select(b).datum() as Node;
          const pa = focusedId === da.id || hover === da.id ? 1000 : da.degree;
          const pb = focusedId === db.id || hover === db.id ? 1000 : db.degree;
          return pb - pa;
        });
      for (const el of ranked) {
        const d = d3.select(el).datum() as Node;
        const box = el.getBoundingClientRect();
        const padded = new DOMRect(box.x - 3, box.y - 2, box.width + 6, box.height + 4);
        const hits = placed.some(
          (other) =>
            padded.x < other.x + other.width &&
            padded.x + padded.width > other.x &&
            padded.y < other.y + other.height &&
            padded.y + padded.height > other.y,
        );
        const pinned = focusedId === d.id || hover === d.id;
        if (hits && !pinned) {
          el.setAttribute("opacity", "0");
        } else {
          placed.push(padded);
        }
      }
    }
  }, [hover, edges, showAllLabels, selected, focusType, focusId, labeledHighDegree, nodes, layoutReady]);

  function searchFocus() {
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
            onClick={() => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))}
          >
            {TYPE_LABEL[t]}
          </button>
        ))}
        <select className="field" value={cluster} onChange={(e) => { setCluster(e.target.value); setFocusId(""); }}>
          <option value="">Full graph</option>
          {Object.entries(clusters).map(([id, c]) => (
            <option key={id} value={id}>{c.label}</option>
          ))}
        </select>
        <select className="field" value={hops} onChange={(e) => setHops(Number(e.target.value))}>
          <option value={1}>1 hop</option>
          <option value={2}>2 hops</option>
        </select>
        <input className="field" placeholder="Search to focus…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn btn-secondary" onClick={searchFocus}>Focus</button>
        <button
          className="pill"
          aria-pressed={showAllLabels}
          onClick={() => setShowAllLabels((v) => !v)}
        >
          All labels
        </button>
        <button className="btn btn-ghost" onClick={() => { setFocusId(""); setCluster("mediterranean"); setShowAllLabels(false); }}>Reset</button>
      </div>
      <div style={{ position: "relative" }}>
        <svg ref={svgRef} width="100%" height="72vh" role="img" aria-label="Flavor network graph" />
        {tip ? (
          <div className="network-tip" style={{ left: tip.x + 12, top: tip.y + 12 }}>
            <strong>{tip.node.name}</strong>
            <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{tip.node.entityType}</div>
          </div>
        ) : null}
        <div className="card network-legend">
          <p className="kicker">Legend</p>
          {WHEEL_ORDER.map((id) => (
            <div className="network-legend-item" key={id}>
              <FamilyGlyph familyId={id} size={16} title={FAMILIES[id].name} />
              <span>{FAMILIES[id].name}</span>
            </div>
          ))}
          <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "8px 0 0" }}>Color and shape follow the root flavor family.</p>
        </div>
      </div>
      {selected ? (
        <aside className="drawer">
          <p className="kicker">{selected.entityType}</p>
          <h2 className="page-title" style={{ fontSize: 40 }}>{selected.name}</h2>
          <FamilyChip familyId={selected.familyId} />
          <p style={{ marginTop: 16 }}>
            <Link className="btn btn-primary" href={ENTITY_HREF[selected.entityType](selected.entityId)}>Open entry</Link>
          </p>
          <p>
            <button className="btn btn-secondary" onClick={() => { setFocusType(selected.entityType); setFocusId(selected.entityId); setCluster(""); }}>
              Expand neighborhood
            </button>
          </p>
          {selected.entityType === "food" ? (
            <p>
              <Link href={`/explore/compare?kind=food&ids=${selected.entityId}`}>Compare</Link>
              {" · "}
              <Link href={`/explore/matrix?ids=${selected.entityId}`}>Open in matrix</Link>
            </p>
          ) : null}
          <button className="btn btn-ghost" onClick={() => setSelected(null)}>Close</button>
        </aside>
      ) : null}
    </div>
  );
}
