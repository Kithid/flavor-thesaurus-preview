import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";
import { collectUniqueSources } from "@/lib/searchUtils";
import type { Source } from "@/lib/types";

export function SourcesFooter({
  sources,
  locale = DEFAULT_LOCALE,
}: {
  sources: Array<Source | null | undefined>;
  locale?: Locale;
}) {
  const unique = collectUniqueSources(sources);
  if (unique.length === 0) return null;
  return (
    <details className="sources-footer">
      <summary>
        <span>{t(locale, "sources.heading")}</span>
        <span className="tnum" style={{ fontSize: 12.5, color: "var(--ink-3)", fontWeight: 400 }}>
          {unique.length === 1
            ? t(locale, "sources.countOne")
            : t(locale, "sources.countMany", { count: unique.length })}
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
