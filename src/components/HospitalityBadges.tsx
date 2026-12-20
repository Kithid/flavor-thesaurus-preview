import { allergenLabel, filterDisplayDietaryTags, normalizeAllergenList, EU_ALLERGEN_SOURCE } from "@/lib/allergens";
import type { BeverageStructure, CulinaryStructure, HospitalityMeta } from "@/lib/types";

function fmtVal(v: unknown, suffix = ""): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (Array.isArray(v)) {
    const clean = v.map((x) => String(x).trim()).filter(Boolean);
    return clean.length ? clean.join(" · ") : null;
  }
  const s = String(v).trim();
  if (!s) return null;
  return suffix && !s.endsWith(suffix) ? `${s}${suffix}` : s;
}

function prettyTag(s: string): string {
  return s
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function HospitalityBadges({
  beverageStructure,
  culinaryStructure,
  hospitalityMeta,
  category,
  subcategory,
  name,
  compact = false,
}: {
  beverageStructure?: BeverageStructure;
  culinaryStructure?: CulinaryStructure;
  hospitalityMeta?: HospitalityMeta;
  category?: string;
  subcategory?: string;
  name?: string;
  compact?: boolean;
}) {
  const bevItems: { label: string; value: string }[] = [];
  if (beverageStructure) {
    const rawAbv = beverageStructure.abvPct ?? beverageStructure.abv;
    const abv = rawAbv !== undefined && rawAbv !== null ? fmtVal(rawAbv, typeof rawAbv === "number" ? "%" : "") : null;
    if (abv) bevItems.push({ label: "ABV", value: abv });
    const acidity = fmtVal(beverageStructure.acidity);
    if (acidity) bevItems.push({ label: "Acidity", value: prettyTag(acidity) });
    const tannin = fmtVal(beverageStructure.tannin);
    if (tannin && tannin !== "none") bevItems.push({ label: "Tannin", value: prettyTag(tannin) });
    const body = fmtVal(beverageStructure.body);
    if (body) bevItems.push({ label: "Body", value: prettyTag(body) });
    const rs = fmtVal(beverageStructure.sweetnessRS ?? beverageStructure.residualSugar ?? beverageStructure.rs);
    if (rs) bevItems.push({ label: "RS", value: prettyTag(rs) });
    const oak = fmtVal(beverageStructure.oak);
    if (oak && oak !== "none") bevItems.push({ label: "Oak", value: prettyTag(oak) });
    const carb = fmtVal(beverageStructure.effervescence ?? beverageStructure.carbonation);
    if (carb && carb !== "still") bevItems.push({ label: "Bubbles", value: prettyTag(carb) });
    const temp = fmtVal(
      beverageStructure.servingTempC ?? beverageStructure.servingTemp,
      typeof beverageStructure.servingTempC === "number" ? " °C" : "",
    );
    if (temp) bevItems.push({ label: "Serve", value: temp });
    const role = fmtVal(beverageStructure.cocktailRole);
    if (role) bevItems.push({ label: "Bar role", value: prettyTag(role) });
  }

  const culItems: { label: string; value: string }[] = [];
  if (culinaryStructure) {
    const fat = fmtVal(culinaryStructure.fat);
    if (fat) culItems.push({ label: "Fat", value: prettyTag(fat) });
    const texture = fmtVal(culinaryStructure.texture);
    if (texture) culItems.push({ label: "Texture", value: texture });
    const season = fmtVal(culinaryStructure.seasonality);
    if (season) culItems.push({ label: "Season", value: prettyTag(season) });
    const salt = fmtVal(culinaryStructure.saltLevel);
    if (salt) culItems.push({ label: "Salt", value: prettyTag(salt) });
    const heat = fmtVal(culinaryStructure.heatTolerance);
    if (heat) culItems.push({ label: "Heat", value: prettyTag(heat) });
  }

  const allergens = normalizeAllergenList(hospitalityMeta?.allergens);
  const rawDietary = ((hospitalityMeta?.dietaryTags as string[] | undefined) ?? hospitalityMeta?.dietary ?? []).filter(Boolean);
  const dietary = filterDisplayDietaryTags(rawDietary, {
    category,
    subcategory,
    name,
    hasBeverageStructure: Boolean(beverageStructure),
  });
  // Department / service tags (Kitchen, Pastry, Bar) are intentionally not displayed.

  if (!bevItems.length && !culItems.length && !allergens.length && !dietary.length) {
    return null;
  }

  return (
    <section className={`hospitality-strip card ${compact ? "hospitality-strip--compact" : ""}`} aria-label="Structure and hospitality profile">
      {bevItems.length > 0 ? (
        <div className="hospitality-row">
          <span className="hospitality-row-label">Beverage structure</span>
          <div className="hospitality-pills">
            {bevItems.map((item) => (
              <span key={item.label} className="struct-badge">
                <span className="struct-badge-k">{item.label}</span>
                <span className="struct-badge-v">{item.value}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {culItems.length > 0 ? (
        <div className="hospitality-row">
          <span className="hospitality-row-label">Culinary structure</span>
          <div className="hospitality-pills">
            {culItems.map((item) => (
              <span key={item.label} className="struct-badge">
                <span className="struct-badge-k">{item.label}</span>
                <span className="struct-badge-v">{item.value}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {allergens.length > 0 ? (
        <div className="hospitality-row">
          <span className="hospitality-row-label" title={EU_ALLERGEN_SOURCE}>Allergens (EU 14)</span>
          <div className="hospitality-pills">
            {allergens.map((a) => (
              <span key={`all-${a}`} className="hosp-tag hosp-tag--allergen" title={"Allergen: " + EU_ALLERGEN_SOURCE}>
                <span aria-hidden="true">!</span> {allergenLabel(a)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {dietary.length > 0 ? (
        <div className="hospitality-row">
          <span className="hospitality-row-label">Dietary</span>
          <div className="hospitality-pills">
            {dietary.map((d) => (
              <span key={`diet-${d}`} className="hosp-tag hosp-tag--dietary">
                {prettyTag(d)}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
