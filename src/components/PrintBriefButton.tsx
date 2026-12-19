"use client";

export function PrintBriefButton({ label = "Print Staff Brief", className = "btn btn-secondary" }: { label?: string; className?: string }) {
  return (
    <button
      type="button"
      className={`${className} no-print`}
      onClick={() => window.print()}
      title="Print a clean 1-page pre-shift staff brief"
      style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
        <path d="M4 5V2h8v3M4 12H2.5A1.5 1.5 0 0 1 1 10.5v-3A1.5 1.5 0 0 1 2.5 6h11A1.5 1.5 0 0 1 15 7.5v3a1.5 1.5 0 0 1-1.5 1.5H12" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="4" y="9.5" width="8" height="4.5" rx="0.75" stroke="currentColor" strokeWidth="1.35" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
