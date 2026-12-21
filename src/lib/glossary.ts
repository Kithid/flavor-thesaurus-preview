/**
 * Lightweight novice chemistry & sensory glossary matcher for compound and technique pages.
 * Matches English, Swedish, and Ukrainian forms using Unicode word boundaries and highlights
 * only the first occurrence of each term per prose block.
 */

export type GlossaryKey =
  | "alkylamide"
  | "lipophilic"
  | "retronasal"
  | "chemosensory"
  | "nonVolatile"
  | "volatile"
  | "tastant"
  | "trigeminal"
  | "odorThreshold"
  | "terpene"
  | "ester"
  | "aldehyde"
  | "lactone"
  | "phenol"
  | "pyrazine"
  | "thiol"
  | "maillard"
  | "maceration";

type GlossaryRule = {
  key: GlossaryKey;
  pattern: string;
};

// Ordered so compound/multi-word terms (e.g. non-volatile, odor threshold) match before shorter terms.
export const GLOSSARY_RULES: readonly GlossaryRule[] = [
  { key: "odorThreshold", pattern: "odou?r\\s+thresholds?|lukttrösk(?:el|eln|lar|larna)|поріг\\s+запаху|порогу\\s+запаху" },
  { key: "nonVolatile", pattern: "non[-\\s]?volatiles?|icke-flyktig(?:a|t|het)?|нелетк(?:ий|а|е|і|ої|ого|их)" },
  { key: "alkylamide", pattern: "alkylamides?|алкіламід(?:и|ів|у|ом)?" },
  { key: "lipophilic", pattern: "lipophilic(?:ity)?|lipofil(?:a|t|itet)?|ліпофільн(?:ий|а|е|і|ість|ості|ої|ого|их)" },
  { key: "retronasal", pattern: "retronasal(?:ly)?|ретроназальн(?:ий|а|е|і|о|ої|ого)" },
  { key: "chemosensory", pattern: "chemosensory|chemesthe(?:sis|tic)|kemosensorisk(?:a|t)?|хемосенсорн(?:ий|а|е|і|ої|ого)|хеместез(?:ія|ії|ією)" },
  { key: "volatile", pattern: "volatiles?|volatility|flyktig(?:a|t|het)?|летк(?:ий|а|е|і|ість|ості|ої|ого|их)" },
  { key: "tastant", pattern: "tastants?|smakämne(?:n|t|na)?" },
  { key: "trigeminal", pattern: "trigeminal(?:ly)?|trigeminus(?:nerv(?:en)?)?|трійчаст(?:ий|ого|ому|им)" },
  { key: "terpene", pattern: "(?:mono|sesqui)?terpenes?|(?:mono|seskvi)?terpen(?:er|en|erna)?|(?:моно|сескві)?терпен(?:и|ів|у|ом)?" },
  { key: "ester", pattern: "esters?|estrar(?:na)?|естер(?:и|ів|у|ом)?" },
  { key: "aldehyde", pattern: "aldehydes?|aldehyd(?:er|en|erna)?|альдегід(?:и|ів|у|ом)?" },
  { key: "lactone", pattern: "lactones?|lakton(?:er|en|erna)?|лактон(?:и|ів|у|ом)?" },
  { key: "phenol", pattern: "(?:poly)?phenols?|(?:poly)?fenol(?:er|en|erna)?|(?:полі)?фенол(?:и|ів|у|ом)?" },
  { key: "pyrazine", pattern: "pyrazines?|pyrazin(?:er|en|erna)?|піразин(?:и|ів|у|ом)?" },
  { key: "thiol", pattern: "thiols?|tiol(?:er|en|erna)?|тіол(?:и|ів|у|ом)?" },
  { key: "maillard", pattern: "maillard|майяр(?:а|ом)?" },
  { key: "maceration", pattern: "maceration|macerering(?:en)?|мацерац(?:ія|ії|ією|ію)" },
];

const COMBINED_RE = new RegExp(
  `(?<![\\p{L}\\p{N}-])(${GLOSSARY_RULES.map((r) => `(?<${r.key}>${r.pattern})`).join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);

export type GlossarySegment =
  | { kind: "text"; text: string }
  | { kind: "term"; key: GlossaryKey; text: string };

/**
 * Split a prose string into plain text and first-occurrence glossary term segments.
 * Pure & deterministic so SSR and client hydration always match identically.
 */
export function segmentGlossaryText(text: string): GlossarySegment[] {
  if (!text) return [];
  const seen = new Set<GlossaryKey>();
  const segments: GlossarySegment[] = [];
  let cursor = 0;

  COMBINED_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COMBINED_RE.exec(text)) !== null) {
    const groups = match.groups as Record<string, string | undefined> | undefined;
    let matchedKey: GlossaryKey | null = null;
    if (groups) {
      for (const rule of GLOSSARY_RULES) {
        if (groups[rule.key] !== undefined) {
          matchedKey = rule.key;
          break;
        }
      }
    }
    if (!matchedKey || seen.has(matchedKey)) continue;
    seen.add(matchedKey);

    if (match.index > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, match.index) });
    }
    segments.push({ kind: "term", key: matchedKey, text: match[0] });
    cursor = match.index + match[0].length;
  }

  if (segments.length === 0) {
    return [{ kind: "text", text }];
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", text: text.slice(cursor) });
  }
  return segments;
}
