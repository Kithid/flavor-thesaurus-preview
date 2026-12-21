import { filterDisplayDietaryTags, normalizeAllergenList, EU_ALLERGEN_SOURCE } from "@/lib/allergens";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { localizedAllergenLabel, localizedDietaryLabel, localizedServingTemp, localizedStructureValue, t } from "@/lib/localeOverlay";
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

function prettyTag(s: string, locale: Locale): string {
  const parts = s.split(" · ").map((part) => {
    const loc = localizedStructureValue(part, locale);
    if (loc !== part) return loc;
    return part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  });
  return parts.join(" · ");
}

export function HospitalityBadges({
  beverageStructure,
  culinaryStructure,
  hospitalityMeta,
  category,
  subcategory,
  name,
  compact = false,
  locale = DEFAULT_LOCALE,
}: {
  beverageStructure?: BeverageStructure;
  culinaryStructure?: CulinaryStructure;
  hospitalityMeta?: HospitalityMeta;
  category?: string;
  subcategory?: string;
  name?: string;
  compact?: boolean;
  locale?: Locale;
}) {
  const bevItems: { label: string; value: string }[] = [];
  if (beverageStructure) {
    const rawAbv = beverageStructure.abvPct ?? beverageStructure.abv;
    const abv = rawAbv !== undefined && rawAbv !== null ? fmtVal(rawAbv, typeof rawAbv === "number" ? "%" : "") : null;
    if (abv) bevItems.push({ label: t(locale, "badges.abv"), value: abv });
    const acidity = fmtVal(beverageStructure.acidity);
    if (acidity) bevItems.push({ label: t(locale, "badges.acidity"), value: prettyTag(acidity, locale) });
    const tannin = fmtVal(beverageStructure.tannin);
    if (tannin && tannin !== "none") bevItems.push({ label: t(locale, "badges.tannin"), value: prettyTag(tannin, locale) });
    const body = fmtVal(beverageStructure.body);
    if (body) bevItems.push({ label: t(locale, "badges.body"), value: prettyTag(body, locale) });
    const rs = fmtVal(beverageStructure.sweetnessRS ?? beverageStructure.residualSugar ?? beverageStructure.rs);
    if (rs) bevItems.push({ label: t(locale, "badges.rs"), value: prettyTag(rs, locale) });
    const oak = fmtVal(beverageStructure.oak);
    if (oak && oak !== "none") bevItems.push({ label: t(locale, "badges.oak"), value: prettyTag(oak, locale) });
    const carb = fmtVal(beverageStructure.effervescence ?? beverageStructure.carbonation);
    if (carb && carb !== "still") bevItems.push({ label: t(locale, "badges.bubbles"), value: prettyTag(carb, locale) });
    const temp = fmtVal(
      beverageStructure.servingTempC ?? beverageStructure.servingTemp,
      typeof beverageStructure.servingTempC === "number" ? " °C" : "",
    );
    if (temp) bevItems.push({ label: t(locale, "badges.serve"), value: localizedServingTemp(temp, locale) });
    const role = fmtVal(beverageStructure.cocktailRole);
    if (role) bevItems.push({ label: t(locale, "badges.barRole"), value: prettyTag(role, locale) });
  }

  const culItems: { label: string; value: string }[] = [];
  if (culinaryStructure) {
    const fat = fmtVal(culinaryStructure.fat);
    if (fat) culItems.push({ label: t(locale, "badges.fat"), value: prettyTag(fat, locale) });
    const texture = fmtVal(culinaryStructure.texture);
    if (texture) culItems.push({ label: t(locale, "badges.texture"), value: texture });
    const season = fmtVal(culinaryStructure.seasonality);
    if (season) culItems.push({ label: t(locale, "badges.season"), value: prettyTag(season, locale) });
    const salt = fmtVal(culinaryStructure.saltLevel);
    if (salt) culItems.push({ label: t(locale, "badges.salt"), value: prettyTag(salt, locale) });
    const heat = fmtVal(culinaryStructure.heatTolerance);
    if (heat) culItems.push({ label: t(locale, "badges.heat"), value: prettyTag(heat, locale) });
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
          <span className="hospitality-row-label">{t(locale, "badges.beverageStructure")}</span>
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
          <span className="hospitality-row-label">{t(locale, "badges.culinaryStructure")}</span>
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
          <span className="hospitality-row-label" title={EU_ALLERGEN_SOURCE}>{t(locale, "badges.allergensEu14")}</span>
          <div className="hospitality-pills">
            {allergens.map((a) => (
              <span key={`all-${a}`} className="hosp-tag hosp-tag--allergen" title={"Allergen: " + EU_ALLERGEN_SOURCE}>
                <span aria-hidden="true">!</span> {localizedAllergenLabel(a, locale)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {dietary.length > 0 ? (
        <div className="hospitality-row">
          <span className="hospitality-row-label">{t(locale, "badges.dietary")}</span>
          <div className="hospitality-pills">
            {dietary.map((d) => (
              <span key={`diet-${d}`} className="hosp-tag hosp-tag--dietary">
                {localizedDietaryLabel(d, locale)}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
