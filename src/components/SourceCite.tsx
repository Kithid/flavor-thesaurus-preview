import type { Source } from "@/lib/types";

export function SourceCite({ source }: { source: Source }) {
  if (!source?.name && !source?.url) return null;
  return (
    <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "8px 0 0" }}>
      Source:{" "}
      {source.url ? (
        <a href={source.url} target="_blank" rel="noreferrer">
          {source.name || source.url}
        </a>
      ) : (
        source.name
      )}
    </p>
  );
}
