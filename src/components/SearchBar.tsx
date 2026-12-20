"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchHit } from "@/lib/types";
import { apiSearch, IS_STATIC_EXPORT } from "@/lib/staticQueries";
import { FamilyGlyph } from "./FamilyGlyph";
import { Formula } from "./Formula";

const GROUPS: { type: SearchHit["type"]; label: string }[] = [
  { type: "food", label: "Ingredients" },
  { type: "compound", label: "Aroma compounds" },
  { type: "note", label: "Flavor families" },
  { type: "technique", label: "Culinary techniques" },
];

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Pick the hit whose name clearly matches what was typed: an exact name match,
 * or (if unique) the name minus a parenthetical, a name containing the query as
 * a whole word, or a name that starts with the query. Returns undefined when there is no clear match.
 */
export function bestMatch(hits: SearchHit[], query: string): SearchHit | undefined {
  const q = norm(query);
  if (!q) return undefined;
  const exact = hits.filter((h) => norm(h.name) === q);
  if (exact.length) return exact[0];
  const base = hits.filter((h) => norm(h.name.replace(/\(.*?\)/g, "")) === q);
  if (base.length === 1) return base[0];
  const word = hits.filter((h) => (" " + norm(h.name) + " ").includes(" " + q + " "));
  if (word.length === 1 && q.length >= 3) return word[0];
  if (word.length > 1) return undefined;
  const prefix = hits.filter((h) => norm(h.name).startsWith(q));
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
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  // True once the user moves the keyboard highlight; Enter then opens that row.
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
    const t = setTimeout(() => {
      if (IS_STATIC_EXPORT) {
        setHits(apiSearch({ q: q.trim() }).hits);
        return;
      }
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => r.json())
        .then((d) => setHits(d.hits ?? []))
        .catch(() => setHits([]));
    }, 100);
    return () => clearTimeout(t);
  }, [q]);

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
      router.push(`/search/?q=${encodeURIComponent(q.trim())}`);
      setOpen(false);
      return;
    }
    if (compare && (hit.type === "food" || hit.type === "compound")) {
      router.push(
        hit.type === "food"
          ? `/explore/compare?foods=${hit.id}`
          : `/explore/compare?kind=compound&ids=${hit.id}`,
      );
    } else {
      router.push(hit.href);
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
        placeholder={compact ? "Search foods, compounds…" : "Search foods, drinks, notes…"}
        aria-label="Search the Flavor Thesaurus"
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
              No matches for “{q.trim()}”. Try Linalool, Saffron, Ginger, or Maillard.
            </div>
          ) : (
            GROUPS.map((group) => {
              const rows = flat.filter((h) => h.type === group.type);
              if (!rows.length) return null;
              return (
                <div className="drop-group" key={group.type}>
                  <h4 className="kicker">{group.label}</h4>
                  {rows.map((hit) => {
                    const idx = flat.indexOf(hit);
                    return (
                      <a
                        key={`${hit.type}-${hit.id}`}
                        href={hit.href}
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
            ↑↓ navigate · ↵ open · Shift+↵ compare ·{" "}
            <a
              href={`/search/?q=${encodeURIComponent(q.trim())}`}
              onClick={(e) => {
                e.preventDefault();
                go(undefined);
              }}
            >
              See all results
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
