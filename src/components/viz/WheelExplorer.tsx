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

  useEffect(() => {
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
  const active = profile.find((p) => p.familyId === hover) ?? [...profile].sort((a, b) => b.score - a.score)[0];

  const wedges = useMemo(() => {
    const cx = 220;
    const cy = 220;
    return WHEEL_ORDER.map((familyId, i) => {
      const start = (i * 24 - 90) * (Math.PI / 180);
      const end = ((i + 1) * 24 - 90) * (Math.PI / 180);
      const midAngle = (start + end) / 2;
      const arc = (r: number) => {
        const x1 = cx + Math.cos(start) * r;
        const y1 = cy + Math.sin(start) * r;
        const x2 = cx + Math.cos(end) * r;
        const y2 = cy + Math.sin(end) * r;
        return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
      };
      return {
        familyId,
        inner: arc(78),
        mid: arc(128),
        score: profile.find((p) => p.familyId === familyId)?.score ?? 0,
        lx: cx + Math.cos(midAngle) * 168,
        ly: cy + Math.sin(midAngle) * 168,
        anchor: Math.cos(midAngle) > 0.2 ? "start" : Math.cos(midAngle) < -0.2 ? "end" : "middle",
      };
    });
  }, [profile]);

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
          <svg viewBox="-40 -20 520 480" width="100%" role="img" aria-label="Fifteen family flavor wheel">
            {wedges.map((w) => {
              const fam = FAMILIES[w.familyId as FamilyId];
              return (
                <g key={w.familyId} onMouseEnter={() => setHover(w.familyId)} onMouseLeave={() => setHover(null)}>
                  <path d={w.mid} fill={fam.tint} stroke="#FAF7F2" />
                  <path d={w.inner} fill={fam.primary} stroke="#FAF7F2" opacity={0.45 + w.score * 0.55} />
                  <title>{fam.name}</title>
                  <text
                    x={w.lx}
                    y={w.ly}
                    textAnchor={w.anchor as "start" | "middle" | "end"}
                    fontFamily="DM Sans, sans-serif"
                    fontSize="11"
                    fill={fam.deep}
                  >
                    {fam.name}
                  </text>
                </g>
              );
            })}
            <circle cx="220" cy="220" r="52" fill="#FFFDF9" stroke="#E4DCCF" />
            <text x="220" y="224" textAnchor="middle" fontFamily="Fraunces, serif" fontSize="14" fill="#2A211C">
              {entity?.name}
            </text>
          </svg>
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
