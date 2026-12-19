import type { CustomFieldValue } from "@/lib/types";

function renderValue(field: CustomFieldValue) {
  const v = field.value;
  if (field.def.fieldType === "tags" && Array.isArray(v)) {
    return (
      <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {v.map((tag) => (
          <span key={String(tag)} className="chip chip-mono">
            {String(tag)}
          </span>
        ))}
      </span>
    );
  }
  if (field.def.fieldType === "link" && typeof v === "string") {
    return (
      <a href={v} target="_blank" rel="noreferrer">
        {v}
      </a>
    );
  }
  if (field.def.fieldType === "rating") {
    const n = Math.max(0, Math.min(5, Number(v) || 0));
    return <span aria-label={`${n} of 5`}>{"★".repeat(n)}{"☆".repeat(5 - n)}</span>;
  }
  if (field.def.fieldType === "note") {
    return <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{String(v ?? "")}</p>;
  }
  return <span>{String(v ?? "")}</span>;
}

export function CustomFields({ fields }: { fields: CustomFieldValue[] }) {
  if (!fields.length) return null;
  return (
    <section className="card" style={{ marginTop: 24 }}>
      <p className="kicker">Custom elements</p>
      <h2 style={{ fontSize: 24, margin: "8px 0 16px" }}>Attached notes & fields</h2>
      <dl style={{ display: "grid", gap: 12, margin: 0 }}>
        {fields.map((field) => (
          <div key={field.fieldId}>
            <dt style={{ fontSize: 12.5, color: "var(--ink-3)", fontWeight: 600 }}>{field.def.label}</dt>
            <dd style={{ margin: "4px 0 0" }}>{renderValue(field)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
