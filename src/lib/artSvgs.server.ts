import "server-only";
import fs from "node:fs";
import path from "node:path";
import { ART_MANIFEST } from "./artManifest";

const svgCache = new Map<string, string | null>();

function readArtSvg(relPath: string): string | null {
  if (svgCache.has(relPath)) return svgCache.get(relPath) ?? null;
  const full = path.join(process.cwd(), "public", "art", relPath);
  try {
    const raw = fs.readFileSync(full, "utf8").trim();
    svgCache.set(relPath, raw);
    return raw;
  } catch {
    svgCache.set(relPath, null);
    return null;
  }
}

export function getCompoundInlineSvg(compoundId: string): string | null {
  const entry = ART_MANIFEST.compounds?.[compoundId];
  return entry ? readArtSvg(entry.path) : null;
}
