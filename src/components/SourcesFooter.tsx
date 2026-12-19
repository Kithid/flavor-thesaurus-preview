import { collectUniqueSources } from "@/lib/searchUtils";
import type { Source } from "@/lib/types";

export function SourcesFooter({ sources }: { sources: Array<Source | null | undefined> }) {
  const unique = collectUniqueSources(sources);
  if (unique.length === 0) return null;
  return (
    <details className="sources-footer">
      <summary>
        <span>Sources &amp; References</span>
        <span className="tnum" style={{ fontSize: 12.5, color: "var(--ink-3)", fontWeight: 400 }}>
          {unique.length} {unique.length === 1 ? "source" : "sources"}
        </span>
      </summary>
      <ol className="sources-footer-list">
        {unique.map((s, idx) => (
          <li key={idx}>
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.name || s.url}
              </a>
            ) : (
              <span>{s.name}</span>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
