"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchHit } from "@/lib/types";
import { apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import { normalizeSearchText } from "@/lib/searchUtils";
import { useLocale, useLocaleHref, useT } from "./LocaleContext";
import { FamilyGlyph } from "./FamilyGlyph";
import { Formula } from "./Formula";

const GROUP_KEYS: { type: SearchHit["type"]; key: string }[] = [
  { type: "food", key: "search.groupFoods" },
  { type: "compound", key: "search.groupCompounds" },
  { type: "note", key: "search.groupNotes" },
  { type: "technique", key: "search.groupTechniques" },
];

/**
 * Pick the hit whose name clearly matches what was typed: an exact name match,
 * or (if unique) the name minus a parenthetical, a name containing the query as
 * a whole word, or a name that starts with the query.
 */
export function bestMatch(hits: SearchHit[], query: string): SearchHit | undefined {
  const q = normalizeSearchText(query);
  if (!q) return undefined;
  const exact = hits.filter((h) => normalizeSearchText(h.name) === q);
  if (exact.length) return exact[0];
  const base = hits.filter((h) => normalizeSearchText(h.name.replace(/\(.*?\)/g, "")) === q);
  if (base.length === 1) return base[0];
  const word = hits.filter((h) => (" " + normalizeSearchText(h.name) + " ").includes(" " + q + " "));
  if (word.length === 1 && q.length >= 3) return word[0];
  if (word.length > 1) return undefined;
  const prefix = hits.filter((h) => normalizeSearchText(h.name).startsWith(q));
  if (prefix.length === 1 && q.length >= 3) return prefix[0];
  return undefined;
}

function highlight(text: string, q: string) {
  if (!q.trim()) return text;
  const i = text.toLowerCase().indexOf(q.trim().toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <span className="mark">{text.slice(i, i + q.trim().length)}</span>
      {text.slice(i + q.trim().length)}
    </>
  );
}

export function SearchBar({
  compact = false,
  autoFocus = false,
  initial = "",
}: {
  compact?: boolean;
  autoFocus?: boolean;
  initial?: string;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = useT();
  const lhref = useLocaleHref();
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [navigated, setNavigated] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!q.trim()) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      if (IS_STATIC_EXPORT) {
        setHits(apiSearch({ q: q.trim(), locale }).hits);
        return;
      }
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}&locale=${encodeURIComponent(locale)}`)
        .then((r) => r.json())
        .then((d) => setHits(d.hits ?? []))
        .catch(() => setHits([]));
    }, 100);
    return () => clearTimeout(timer);
  }, [q, locale]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const flat = useMemo(() => hits.slice(0, 24), [hits]);

  function go(hit?: SearchHit, compare = false) {
    if (!hit) {
      router.push(lhref(`/search/?q=${encodeURIComponent(q.trim())}`));
      setOpen(false);
      return;
    }
    if (compare && (hit.type === "food" || hit.type === "compound")) {
      router.push(
        lhref(
          hit.type === "food"
            ? `/explore/compare?foods=${hit.id}`
            : `/explore/compare?kind=compound&ids=${hit.id}`,
        ),
      );
    } else {
      router.push(lhref(hit.href));
    }
    setOpen(false);
  }

  return (
    <div className={`search ${compact ? "compact" : ""}`} ref={box}>
      <span className="mag" aria-hidden>
        {compact ? (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.4" />
            <line x1="10.8" y1="10.8" x2="14.5" y2="14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        ) : (
          "⌕"
        )}
      </span>
      <input
        ref={input}
        value={q}
        autoFocus={autoFocus}
        placeholder={compact ? t("search.placeholderCompact") : t("search.placeholderFull")}
        aria-label={t("search.ariaLabel")}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
          setNavigated(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((n) => (navigated ? Math.min(flat.length - 1, n + 1) : 0));
            setNavigated(true);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((n) => Math.max(0, n - 1));
            setNavigated(true);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (!q.trim()) return;
            if (navigated && flat[active]) go(flat[active], e.shiftKey);
            else go(bestMatch(flat, q), e.shiftKey);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {!compact ? <span className="kbd">⌘K</span> : null}
      {open && q.trim() ? (
        <div className="dropdown" role="listbox">
          {flat.length === 0 ? (
            <div style={{ padding: "14px 16px", fontSize: 13.5, color: "var(--ink-3)" }}>
              {t("search.noDropdownMatches", { q: q.trim() })}
            </div>
          ) : (
            GROUP_KEYS.map((group) => {
              const rows = flat.filter((h) => h.type === group.type);
              if (!rows.length) return null;
              return (
                <div className="drop-group" key={group.type}>
                  <h4 className="kicker">{t(group.key)}</h4>
                  {rows.map((hit) => {
                    const idx = flat.indexOf(hit);
                    const href = lhref(hit.href);
                    return (
                      <a
                        key={`${hit.type}-${hit.id}`}
                        href={href}
                        className={`drop-row ${navigated && idx === active ? "active" : ""}`}
                        onClick={(e) => {
                          e.preventDefault();
                          go(hit, e.shiftKey);
                        }}
                      >
                        <span>
                          {hit.type === "food" ? (
                            <strong style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 500 }}>
                              {highlight(hit.name, q)}
                            </strong>
                          ) : (
                            <span>{highlight(hit.name, q)}</span>
                          )}
                          <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                            {hit.type === "compound" && hit.sensoryTags?.length
                              ? hit.sensoryTags.slice(0, 3).join(" · ")
                              : hit.subtitle}
                          </div>
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {hit.familyId ? <FamilyGlyph familyId={hit.familyId} /> : null}
                          {hit.formula ? (
                            <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>
                              <Formula value={hit.formula} />
                            </span>
                          ) : null}
                        </span>
                      </a>
                    );
                  })}
                </div>
              );
            })
          )}
          <div style={{ padding: "10px 16px", fontSize: 12.5, color: "var(--ink-3)", borderTop: "1px solid var(--hairline)" }}>
            {t("search.dropdownHint")}{" "}
            <a
              href={lhref(`/search/?q=${encodeURIComponent(q.trim())}`)}
              onClick={(e) => {
                e.preventDefault();
                go(undefined);
              }}
            >
              {t("search.seeAllResults")}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
