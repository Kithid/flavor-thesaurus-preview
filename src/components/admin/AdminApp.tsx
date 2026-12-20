"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { IS_STATIC_EXPORT, staticCounts } from "@/lib/staticQueries";
import type { CustomFieldDef, EntityType } from "@/lib/types";

type Session = { configured: boolean; authenticated: boolean };

const TABS = ["food", "compound", "note", "technique", "relationships", "fields", "import"] as const;

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("food");

  async function refresh() {
    const res = await fetch("/api/admin/session");
    setSession(await res.json());
  }

  useEffect(() => {
    if (IS_STATIC_EXPORT) return;
    refresh();
  }, []);

  if (IS_STATIC_EXPORT) {
    const counts = staticCounts();
    const totalEntities = counts.foods + counts.compounds + counts.notes + counts.techniques;
    return (
      <div className="reading section">
        <p className="kicker">Static preview</p>
        <h1 className="page-title">Admin mode requires a Node + SQLite server.</h1>
        <article className="card" style={{ marginTop: 24 }}>
          <p className="dek" style={{ marginTop: 0 }}>
            You are viewing the read-only GitHub Pages edition of Aroma Concordance.
          </p>
          <p style={{ color: "var(--ink-2)" }}>
            All public views — cross-search, all {totalEntities} entity pages ({counts.foods} foods &amp; drinks, {counts.compounds} compounds, {counts.notes} flavor notes, {counts.techniques} techniques), the network graph, flavor wheel, pairing matrix,
            and side-by-side comparison — run 100% interactively in your browser from the verified seed dataset.
          </p>
          <p style={{ color: "var(--ink-2)" }}>
            Editing entities, attaching custom fields, and running CSV/JSON bulk imports persist to a local SQLite
            database and require running the Next.js server with <code>FLAVOR_ADMIN_PASSCODE</code> configured.
          </p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
            <Link className="btn btn-primary" href="/">Return to front page</Link>
            <Link className="btn btn-secondary" href="/search">Browse catalog</Link>
            <Link className="btn btn-secondary" href="/explore/network">Open network graph</Link>
          </div>
        </article>
      </div>
    );
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "Login failed");
    else {
      setPasscode("");
      refresh();
    }
  }

  if (!session) return <div className="editorial section">Checking admin session…</div>;

  if (!session.authenticated) {
    return (
      <div className="reading section">
        <p className="kicker">Protected admin</p>
        <h1 className="page-title">Editor sign-in</h1>
        <p>Public visitors can browse everything without an account. Writes require the admin passcode.</p>
        {!session.configured ? (
          <p className="card">Admin mode is locked until <span className="mono">ADMIN_PASSCODE</span> is configured.</p>
        ) : (
          <form onSubmit={login} className="card" style={{ display: "grid", gap: 12 }}>
            <label className="field">
              Passcode
              <input className="field" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
            </label>
            {error ? <p style={{ color: "var(--accent)" }}>{error}</p> : null}
            <button className="btn btn-primary" type="submit">Enter admin mode</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="editorial section">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div>
          <p className="kicker">Admin mode</p>
          <h1 className="page-title">Catalog editor</h1>
        </div>
        <button
          className="btn btn-secondary"
          onClick={async () => {
            await fetch("/api/admin/logout", { method: "POST" });
            refresh();
          }}
        >
          Sign out
        </button>
      </div>
      <div className="filters">
        {TABS.map((t) => (
          <button key={t} className="pill" aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "food" || tab === "compound" || tab === "note" || tab === "technique" ? <EntityEditor type={tab} /> : null}
      {tab === "relationships" ? <RelationshipEditor /> : null}
      {tab === "fields" ? <FieldsEditor /> : null}
      {tab === "import" ? <ImportEditor /> : null}
    </div>
  );
}

function EntityEditor({ type }: { type: EntityType }) {
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [form, setForm] = useState<Record<string, string>>({ id: "", name: "" });
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/entities?type=${type}`);
    const data = await res.json();
    setItems(data.items ?? []);
  }, [type]);
  useEffect(() => {
    load();
    setForm({ id: "", name: "" });
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const entity: Record<string, unknown> = {
      ...form,
      source: { name: form.source_name ?? "", url: form.source_url ?? "" },
    };
    if (type === "compound") {
      entity.sensoryDescriptors = (form.sensoryDescriptors ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    }
    const res = await fetch("/api/admin/entities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, entity }),
    });
    const data = await res.json();
    setMessage(res.ok ? `Saved ${data.id}` : data.error);
    load();
  }

  const extra =
    type === "food"
      ? ["category", "subcategory", "flavorProfile", "description"]
      : type === "compound"
        ? ["chemicalClass", "casNumber", "formula", "pubchemCid", "sensoryDescriptors"]
        : type === "note"
          ? ["level", "parentId", "description"]
          : ["category", "mechanism", "description"];

  return (
    <div className="admin-grid">
      <div className="card" style={{ maxHeight: 640, overflow: "auto" }}>
        {items.map((item) => (
          <button
            key={String(item.id)}
            className="btn btn-ghost"
            style={{ width: "100%", justifyContent: "flex-start" }}
            onClick={() =>
              setForm({
                id: String(item.id ?? ""),
                name: String(item.name ?? ""),
                category: String(item.category ?? ""),
                subcategory: String(item.subcategory ?? ""),
                flavorProfile: String(item.flavorProfile ?? ""),
                description: String(item.description ?? ""),
                chemicalClass: String(item.chemicalClass ?? ""),
                casNumber: String(item.casNumber ?? ""),
                formula: String(item.formula ?? ""),
                pubchemCid: item.pubchemCid == null ? "" : String(item.pubchemCid),
                sensoryDescriptors: Array.isArray(item.sensoryDescriptors) ? item.sensoryDescriptors.join(", ") : "",
                level: String(item.level ?? "2"),
                parentId: String(item.parentId ?? ""),
                mechanism: String(item.mechanism ?? ""),
                source_name: String((item.source as { name?: string } | undefined)?.name ?? ""),
                source_url: String((item.source as { url?: string } | undefined)?.url ?? ""),
              })
            }
          >
            {String(item.name)}
          </button>
        ))}
      </div>
      <form className="card form-grid" onSubmit={save}>
        <label className="field">id<input className="field" value={form.id ?? ""} onChange={(e) => setForm({ ...form, id: e.target.value })} /></label>
        <label className="field">name<input className="field" value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        {extra.map((key) => (
          <label className="field" key={key} style={{ gridColumn: key === "description" || key === "mechanism" ? "1 / -1" : undefined }}>
            {key}
            {key === "description" || key === "mechanism" ? (
              <textarea className="field" value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            ) : (
              <input className="field" value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            )}
          </label>
        ))}
        <label className="field">source name<input className="field" value={form.source_name ?? ""} onChange={(e) => setForm({ ...form, source_name: e.target.value })} /></label>
        <label className="field">source url<input className="field" value={form.source_url ?? ""} onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></label>
        <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
          <button className="btn btn-primary" type="submit">Save</button>
          {form.id ? (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={async () => {
                await fetch(`/api/admin/entities?type=${type}&id=${form.id}`, { method: "DELETE" });
                setForm({ id: "", name: "" });
                load();
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
        {message ? <p style={{ gridColumn: "1 / -1" }}>{message}</p> : null}
      </form>
    </div>
  );
}

function RelationshipEditor() {
  const [kind, setKind] = useState("foodCompound");
  const [form, setForm] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  return (
    <form
      className="card form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await fetch("/api/admin/relationships", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind,
            relationship: { ...form, source: { name: form.source_name ?? "", url: form.source_url ?? "" } },
          }),
        });
        const data = await res.json();
        setMessage(res.ok ? "Relationship saved" : data.error);
      }}
    >
      <label className="field">
        Kind
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="foodCompound">Food ↔ compound</option>
          <option value="compoundFlavorNote">Compound ↔ note</option>
          <option value="foodTechnique">Food ↔ technique</option>
          <option value="foodPairing">Food pairing</option>
        </select>
      </label>
      {kind === "foodCompound" ? (
        <>
          <label className="field">foodId<input className="field" onChange={(e) => setForm({ ...form, foodId: e.target.value })} /></label>
          <label className="field">compoundId<input className="field" onChange={(e) => setForm({ ...form, compoundId: e.target.value })} /></label>
          <label className="field">prominence<input className="field" placeholder="primary" onChange={(e) => setForm({ ...form, prominence: e.target.value })} /></label>
          <label className="field">note<input className="field" onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        </>
      ) : null}
      {kind === "compoundFlavorNote" ? (
        <>
          <label className="field">compoundId<input className="field" onChange={(e) => setForm({ ...form, compoundId: e.target.value })} /></label>
          <label className="field">flavorNoteId<input className="field" onChange={(e) => setForm({ ...form, flavorNoteId: e.target.value })} /></label>
          <label className="field">intensity<input className="field" onChange={(e) => setForm({ ...form, intensity: e.target.value })} /></label>
        </>
      ) : null}
      {kind === "foodTechnique" ? (
        <>
          <label className="field">foodId<input className="field" onChange={(e) => setForm({ ...form, foodId: e.target.value })} /></label>
          <label className="field">techniqueId<input className="field" onChange={(e) => setForm({ ...form, techniqueId: e.target.value })} /></label>
          <label className="field">effect<input className="field" onChange={(e) => setForm({ ...form, effect: e.target.value })} /></label>
        </>
      ) : null}
      {kind === "foodPairing" ? (
        <>
          <label className="field">foodAId<input className="field" onChange={(e) => setForm({ ...form, foodAId: e.target.value })} /></label>
          <label className="field">foodBId<input className="field" onChange={(e) => setForm({ ...form, foodBId: e.target.value })} /></label>
          <label className="field">pairingType<input className="field" placeholder="harmonic" onChange={(e) => setForm({ ...form, pairingType: e.target.value })} /></label>
          <label className="field">sharedCompoundIds<input className="field" onChange={(e) => setForm({ ...form, sharedCompoundIds: e.target.value })} /></label>
          <label className="field" style={{ gridColumn: "1 / -1" }}>rationale<textarea className="field" onChange={(e) => setForm({ ...form, rationale: e.target.value })} /></label>
        </>
      ) : null}
      <label className="field">source name<input className="field" onChange={(e) => setForm({ ...form, source_name: e.target.value })} /></label>
      <label className="field">source url<input className="field" onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></label>
      <button className="btn btn-primary" type="submit">Save relationship</button>
      {message ? <p>{message}</p> : null}
    </form>
  );
}

function FieldsEditor() {
  const [defs, setDefs] = useState<CustomFieldDef[]>([]);
  const [form, setForm] = useState({ entityType: "food", entityId: "", key: "", label: "", fieldType: "text" });
  const [valueForm, setValueForm] = useState({ fieldId: "", entityType: "food", entityId: "", value: "" });
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/fields");
    const data = await res.json();
    setDefs(data.defs ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="grid-2">
      <form
        className="card form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          await fetch("/api/admin/fields", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
          load();
        }}
      >
        <h3 style={{ gridColumn: "1 / -1" }}>Define a custom field</h3>
        <label className="field">entity type
          <select className="field" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
            <option>food</option><option>compound</option><option>note</option><option>technique</option><option>all</option>
          </select>
        </label>
        <label className="field">entity id (optional)<input className="field" value={form.entityId} onChange={(e) => setForm({ ...form, entityId: e.target.value })} /></label>
        <label className="field">key<input className="field" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></label>
        <label className="field">label<input className="field" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
        <label className="field">type
          <select className="field" value={form.fieldType} onChange={(e) => setForm({ ...form, fieldType: e.target.value })}>
            <option>text</option><option>tags</option><option>number</option><option>rating</option><option>link</option><option>note</option>
          </select>
        </label>
        <button className="btn btn-primary" type="submit">Create field</button>
      </form>
      <div className="card">
        <h3>Existing fields</h3>
        {defs.map((d) => (
          <p key={d.id}>
            {d.label} · {d.fieldType} · {d.entityType}{d.entityId ? `/${d.entityId}` : ""}
            <button className="btn btn-ghost" onClick={async () => { await fetch(`/api/admin/fields?id=${d.id}`, { method: "DELETE" }); load(); }}>Delete</button>
          </p>
        ))}
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const def = defs.find((d) => d.id === valueForm.fieldId);
            let value: unknown = valueForm.value;
            if (def?.fieldType === "tags") value = valueForm.value.split(",").map((s) => s.trim()).filter(Boolean);
            if (def?.fieldType === "number" || def?.fieldType === "rating") value = Number(valueForm.value);
            await fetch("/api/admin/fields", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "value", ...valueForm, value }),
            });
          }}
        >
          <h3 style={{ gridColumn: "1 / -1" }}>Attach a value</h3>
          <select className="field" value={valueForm.fieldId} onChange={(e) => setValueForm({ ...valueForm, fieldId: e.target.value })}>
            <option value="">Field</option>
            {defs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <select className="field" value={valueForm.entityType} onChange={(e) => setValueForm({ ...valueForm, entityType: e.target.value })}>
            <option>food</option><option>compound</option><option>note</option><option>technique</option>
          </select>
          <input className="field" placeholder="entity id" value={valueForm.entityId} onChange={(e) => setValueForm({ ...valueForm, entityId: e.target.value })} />
          <input className="field" placeholder="value" value={valueForm.value} onChange={(e) => setValueForm({ ...valueForm, value: e.target.value })} />
          <button className="btn btn-primary" type="submit">Save value</button>
        </form>
      </div>
    </div>
  );
}

function ImportEditor() {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<{
    id: string;
    rows: Record<string, unknown>[];
    errors: { row: number; message: string }[];
    warnings: { row: number; message: string }[];
    counts: { parsed: number; valid: number; neu: number; updated: number };
  } | null>(null);
  const [message, setMessage] = useState("");
  return (
    <div className="card">
      <h3>CSV / JSON bulk import</h3>
      <p>Validate first. Nothing is written until you commit a clean preview.</p>
      <input
        type="file"
        accept=".csv,.json,text/csv,application/json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) setText(await file.text());
        }}
      />
      <textarea className="field" style={{ width: "100%", minHeight: 180, marginTop: 12 }} value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button
          className="btn btn-secondary"
          onClick={async () => {
            const res = await fetch("/api/admin/import/preview", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text }),
            });
            const data = await res.json();
            if (!res.ok) setMessage(data.error);
            else {
              setPreview(data);
              setMessage("");
            }
          }}
        >
          Validate preview
        </button>
        <button
          className="btn btn-primary"
          disabled={!preview || preview.errors.length > 0}
          onClick={async () => {
            const res = await fetch("/api/admin/import/commit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ previewId: preview?.id }),
            });
            const data = await res.json();
            setMessage(res.ok ? `Imported. New ${data.counts.neu}, updated ${data.counts.updated}.` : data.error);
          }}
        >
          Commit import
        </button>
      </div>
      {message ? <p>{message}</p> : null}
      {preview ? (
        <div style={{ marginTop: 16 }}>
          <p>
            Parsed {preview.counts.parsed} · valid {preview.counts.valid} · new {preview.counts.neu} · updated {preview.counts.updated}
          </p>
          {preview.errors.map((e, i) => <p key={i} style={{ color: "var(--accent)" }}>Row {e.row}: {e.message}</p>)}
          {preview.warnings.map((e, i) => <p key={i} style={{ color: "var(--ink-3)" }}>Row {e.row}: {e.message}</p>)}
          <pre style={{ overflow: "auto", maxHeight: 240, background: "var(--paper-sunk)", padding: 12 }}>
            {JSON.stringify(preview.rows.slice(0, 12), null, 2)}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
