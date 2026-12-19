"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiCatalog, apiCompare, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import Link from "next/link";
import { FAMILIES, WHEEL_ORDER, type FamilyId } from "@/lib/families";
import { FamilyChip } from "@/components/FamilyChip";
import { Formula } from "@/components/Formula";
import { CustomFields } from "@/components/CustomFields";
import { SourceCite } from "@/components/SourceCite";
import { RadarChart } from "./RadarChart";
import type { CustomFieldValue, FamilyScore, Source } from "@/lib/types";

type Item = {
  id: string;
  name: string;
  kicker: string;
  dek: string;
  familyId: string | null;
  profile: FamilyScore[];
  compounds: { id: string; name: string; formula: string; casNumber: string }[];
  techniques?: { id: string; name: string }[];
  foods?: { id: string; name: string }[];
  customFields: CustomFieldValue[];
};

type Catalog = {
  foods: { id: string; name: string }[];
  compounds: { id: string; name: string }[];
};

export function CompareExplorer({ initialKind, initialIds }: { initialKind?: string; initialIds?: string }) {
  const sp = useSearchParams();
  const spKind = sp.get("kind") ?? initialKind;
  const spIds = sp.get("ids") ?? initialIds;
  const [kind, setKind] = useState<"food" | "compound">(spKind === "compound" ? "compound" : "food");
  const [ids, setIds] = useState((spIds ?? (spKind === "compound" ? "vanillin,linalool" : "strawberry,sweet-basil")).split(",").filter(Boolean));
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [data, setData] = useState<{
    items: Item[];
    sharedCompoundIds?: string[];
    pairings?: {
      a: string;
      b: string;
      pairing: { pairingType: string; rationale: string; source: Source } | null;
      shared: { id: string; name: string }[];
    }[];
  } | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const d = apiCatalog();
      setCatalog({ foods: d.foods, compounds: d.compounds });
      return;
    }
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => setCatalog({ foods: d.foods ?? [], compounds: d.compounds ?? [] }));
  }, []);

  useEffect(() => {
    if (ids.length < 2) {
      setData(null);
      return;
    }
    if (IS_STATIC_EXPORT) {
      try {
        setData(apiCompare(kind, ids) as typeof data);
        setError("");
      } catch (err) {
        setData(null);
        setError(err instanceof Error ? err.message : "Compare failed.");
      }
      return;
    }
    fetch(`/api/compare?kind=${kind}&ids=${ids.join(",")}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? "Compare failed.");
        setData(body);
        setError("");
      })
      .catch((err: Error) => {
        setData(null);
        setError(err.message);
      });
  }, [kind, ids]);

  const shared = new Set(data?.sharedCompoundIds ?? []);
  const nameOf = (id: string) => data?.items.find((item) => item.id === id)?.name ?? id;

  function resolveDraft(value: string) {
    const needle = value.trim().toLowerCase();
    const pool = kind === "food" ? catalog?.foods ?? [] : catalog?.compounds ?? [];
    return pool.find((item) => item.id === needle || item.name.toLowerCase() === needle) ?? null;
  }

  function addDraft() {
    const match = resolveDraft(draft);
    if (!match) {
      setError(`No ${kind} matches “${draft.trim()}”.`);
      return;
    }
    if (ids.includes(match.id)) {
      setError(`${match.name} is already in the comparison.`);
      return;
    }
    if (ids.length >= 4) {
      setError("Compare up to four entries.");
      return;
    }
    setIds([...ids, match.id]);
    setDraft("");
    setError("");
  }

  return (
    <div className="editorial section">
      <p className="kicker">Side-by-side comparison</p>
      <h1 className="page-title">Two to four, in the same light</h1>
      <div className="toolbar" style={{ paddingLeft: 0, background: "transparent", border: 0 }}>
        <button className="pill" aria-pressed={kind === "food"} onClick={() => { setKind("food"); setIds(["strawberry", "sweet-basil"]); setError(""); }}>Foods</button>
        <button className="pill" aria-pressed={kind === "compound"} onClick={() => { setKind("compound"); setIds(["linalool", "geraniol"]); setError(""); }}>Compounds</button>
        <input
          className="field"
          placeholder="Add id or name, e.g. tomato"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addDraft();
            }
          }}
        />
        <button className="btn btn-secondary" onClick={addDraft}>Add</button>
        <button className="btn btn-ghost" onClick={() => { setIds([]); setData(null); setError(""); }}>Clear</button>
      </div>
      {ids.length ? (
        <div className="compare-selected">
          {ids.map((id) => (
            <button
              key={id}
              className="pill"
              onClick={() => setIds(ids.filter((item) => item !== id))}
            >
              {nameOf(id)} ×
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p className="compare-error">{error}</p> : null}
      {data?.items && data.items.length >= 2 ? (
        <>
          <RadarChart
            series={data.items.map((item) => ({
              id: item.id,
              name: item.name,
              values: WHEEL_ORDER.map((fid) => item.profile.find((p) => p.familyId === fid)?.score ?? 0),
            }))}
            onHoverFamily={setHover}
          />
          <div className="compare-grid">
            {data.items.map((item) => (
              <article className="dossier" key={item.id}>
                <div
                  className="dossier-bar"
                  style={{ background: item.familyId && item.familyId in FAMILIES ? FAMILIES[item.familyId as FamilyId].primary : "var(--rule)" }}
                />
                <p className="kicker">{item.kicker}</p>
                <h2 className="page-title" style={{ fontSize: 36 }}>{item.name}</h2>
                <p className="dek" style={{ fontSize: 18 }}>{item.dek}</p>
                <FamilyChip familyId={item.familyId} />
                <div style={{ marginTop: 16, display: "grid", gap: 6 }}>
                  {item.profile.filter((p) => p.score > 0).map((p) => (
                    <div key={p.familyId} style={{ opacity: hover && hover !== p.familyId ? 0.4 : 1 }}>
                      <FamilyChip familyId={p.familyId} />
                      <div style={{ height: 6, background: "var(--paper-sunk)", marginTop: 4 }}>
                        <div
                          style={{
                            width: `${p.score * 100}%`,
                            height: "100%",
                            background: p.familyId in FAMILIES ? FAMILIES[p.familyId as FamilyId].primary : "var(--accent)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="kicker" style={{ marginTop: 16 }}>Compounds</p>
                <ul>
                  {item.compounds.map((c) => (
                    <li key={c.id} className="mono" style={{ fontWeight: shared.has(c.id) ? 600 : 400, background: shared.has(c.id) ? "var(--accent-tint)" : "transparent" }}>
                      <Link href={`/compounds/${c.id}`}>{c.name}</Link> <Formula value={c.formula} /> {c.casNumber}
                    </li>
                  ))}
                </ul>
                {item.techniques?.length ? (
                  <>
                    <p className="kicker">Techniques</p>
                    <p>{item.techniques.map((t) => t.name).join(" · ")}</p>
                  </>
                ) : null}
                <CustomFields fields={item.customFields} />
              </article>
            ))}
          </div>
          {data.pairings?.map((p) => (
            <div className="card" key={`${p.a}-${p.b}`} style={{ marginTop: 16 }}>
              <h3>{nameOf(p.a)} × {nameOf(p.b)}</h3>
              {p.pairing ? (
                <>
                  <p><span className={`badge badge-${p.pairing.pairingType}`}>{p.pairing.pairingType}</span> {p.pairing.rationale}</p>
                  <SourceCite source={p.pairing.source} />
                </>
              ) : (
                <p>No curated pairing note. Shared molecules: {p.shared.map((c) => c.name).join(", ") || "none"}.</p>
              )}
            </div>
          ))}
        </>
      ) : (
        <p>Choose at least two entries.</p>
      )}
    </div>
  );
}
