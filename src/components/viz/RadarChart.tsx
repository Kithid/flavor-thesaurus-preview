"use client";

import { useState } from "react";
import { FAMILIES, WHEEL_ORDER, SERIES, SERIES_DASH, type FamilyId } from "@/lib/families";
import { FamilyGlyph } from "@/components/FamilyGlyph";

export type RadarSeries = {
  id: string;
  name: string;
  values: number[];
};

const SHORT_LABEL: Record<FamilyId, string> = {
  citrus: "Citrus",
  "sweet-caramel": "Sweet",
  "creamy-dairy": "Creamy",
  nutty: "Nutty",
  "roasted-toasty": "Roasted",
  "woody-resinous": "Woody",
  "smoky-phenolic": "Smoky",
  "sulfurous-allium": "Allium",
  "savory-umami": "Umami",
  "green-vegetal": "Green",
  "earthy-musty": "Earthy",
  herbal: "Herbal",
  floral: "Floral",
  fruity: "Fruity",
  spicy: "Spicy",
};

export function RadarChart({
  series,
  size = 360,
  onHoverFamily,
}: {
  series: RadarSeries[];
  size?: number;
  onHoverFamily?: (id: string | null) => void;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.28;
  const n = WHEEL_ORDER.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number) => {
    const a = angle(i);
    return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v] as const;
  };
  const colors = [SERIES.a, SERIES.b, SERIES.c, SERIES.d];
  const [tip, setTip] = useState<string | null>(null);

  return (
    <div className="radar-wrap">
      <svg className="radar-frame" viewBox={`-48 -40 ${size + 96} ${size + 88}`} width="100%" role="img" aria-label="Flavor family radar">
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <polygon
            key={g}
            fill="none"
            stroke="#E4DCCF"
            strokeDasharray="2 3"
            points={WHEEL_ORDER.map((_, i) => pt(i, g).join(",")).join(" ")}
          />
        ))}
        {WHEEL_ORDER.map((id, i) => {
          const family = FAMILIES[id as FamilyId];
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.52);
          return (
            <g
              key={id}
              onMouseEnter={() => {
                setTip(family.name);
                onHoverFamily?.(id);
              }}
              onMouseLeave={() => {
                setTip(null);
                onHoverFamily?.(null);
              }}
            >
              <title>{family.name}</title>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="#E4DCCF" />
              <foreignObject x={x - 9} y={y - 9} width="18" height="18">
                <FamilyGlyph familyId={id} size={16} title={family.name} />
              </foreignObject>
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontFamily="DM Sans, sans-serif"
                fontSize="11"
                fill={family.deep}
              >
                {SHORT_LABEL[id as FamilyId]}
              </text>
            </g>
          );
        })}
        {series.map((s, si) => {
          const points = s.values.map((v, i) => pt(i, Math.max(0.04, v)).join(",")).join(" ");
          return (
            <polygon
              key={s.id}
              points={points}
              fill={colors[si % colors.length]}
              fillOpacity={0.14}
              stroke={colors[si % colors.length]}
              strokeWidth={2}
              strokeDasharray={SERIES_DASH[si % SERIES_DASH.length]}
            />
          );
        })}
      </svg>
      {tip ? <p className="radar-tip">{tip}</p> : <p className="radar-tip radar-tip-placeholder">Hover a family spoke for its full name.</p>}
      {series.length > 1 ? (
        <div className="radar-legend">
          {series.map((s, si) => (
            <span key={s.id}>
              <i
                style={{
                  background: colors[si % colors.length],
                  borderTopStyle: si % 4 === 1 ? "dashed" : si % 4 === 2 ? "dotted" : "solid",
                }}
              />
              {s.name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
