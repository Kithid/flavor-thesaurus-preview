import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !specifier.endsWith(".ts") && !specifier.endsWith(".json") && !specifier.endsWith(".mjs")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, specifier + ".ts");
      if (fs.existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      const raw = fs.readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: `export default ${raw};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { sha1Hex, resolveOverlay, t } = await import("../src/lib/localeOverlay.ts");
const { tokenize, foldLatinDiacritics, matchesWordQuery, rankSearchHit } = await import("../src/lib/searchUtils.ts");
const { apiSearch, apiGraph, apiProfile, apiMatrix, apiCompare, apiCatalog } = await import("../src/lib/staticQueries.ts");
const { localePath, stripLocalePrefix } = await import("../src/lib/i18n.ts");

console.log("Running v1.5 Phase 1 i18n, SHA-1, overlay fallback, and Unicode search tests...");

// 1. SHA-1 parity with Node crypto
const shaSamples = [
  "",
  "Strawberry",
  "Foods",
  "Jordgubbe",
  "Åäö · Äpple · Ört",
  "Полуниця · Їжа · Ґудзик · Імбир",
  "Dosage & mixing guidance — 10–15 ml",
];
for (const sample of shaSamples) {
  const expected = crypto.createHash("sha1").update(sample, "utf8").digest("hex");
  const actual = sha1Hex(sample);
  assert.equal(actual, expected, `SHA-1 mismatch for ${JSON.stringify(sample)}`);
}
console.log("✓ SHA-1 parity passed (" + shaSamples.length + " samples incl. sv & uk)");

// 2. Overlay fallback contract
const enSrc = "Strawberry";
const goodHash = sha1Hex(enSrc);
assert.equal(resolveOverlay({ text: "Jordgubbe", srcHash: goodHash }, enSrc), "Jordgubbe");
assert.equal(resolveOverlay({ text: "Полуниця", srcHash: goodHash, status: "draft" }, enSrc), "Полуниця");
assert.equal(resolveOverlay({ text: "Stale", srcHash: "0".repeat(40) }, enSrc), "Strawberry");
assert.equal(resolveOverlay({ text: "   ", srcHash: goodHash }, enSrc), "Strawberry");
assert.equal(resolveOverlay(undefined, enSrc), "Strawberry");
assert.equal(t("en", "brand.name"), "Aroma Concordance");
assert.equal(t("sv", "brand.kicker"), "A flavor thesaurus of culinary aroma");
assert.equal(t("uk", "brand.subtitle"), "FOODS · AROMA COMPOUNDS · SENSORY NOTES · TECHNIQUES");
assert.equal(t("sv", "nav.search"), "Sök");
assert.equal(t("uk", "nav.search"), "Пошук");
console.log("✓ Overlay fallback & brand lock passed");

// 3. Locale path helpers
assert.equal(localePath("sv", "/foods/strawberry"), "/sv/foods/strawberry");
assert.equal(localePath("uk", "/en/foods/strawberry?x=1#pairings"), "/uk/foods/strawberry?x=1#pairings");
assert.equal(localePath("en", "/"), "/en");
assert.equal(localePath("sv", "https://pubchem.ncbi.nlm.nih.gov/"), "https://pubchem.ncbi.nlm.nih.gov/");
assert.deepEqual(stripLocalePrefix("/sv/foods/strawberry/"), { locale: "sv", pathWithoutLocale: "/foods/strawberry/" });
console.log("✓ Locale path helpers passed");

// 4. Unicode tokenization & Latin diacritic folding (preserving Cyrillic)
assert.deepEqual(tokenize("Äpple & Ört-Ål"), ["apple", "ort", "al"]);
assert.deepEqual(tokenize("Albariño Crème"), ["albarino", "creme"]);
assert.deepEqual(tokenize("Полуниця, Імбир та Їжа — Ґудзик"), ["полуниця", "імбир", "та", "їжа", "ґудзик"]);
assert.equal(foldLatinDiacritics("Їжа"), "їжа");
assert.ok(matchesWordQuery("Äpple", "apple"));
assert.ok(matchesWordQuery("Apple", "äpple"));
assert.ok(matchesWordQuery("Jordgubbar", "jordgubbar"));
assert.ok(matchesWordQuery("Полуниця свіжа", "полуниця"));
assert.ok(matchesWordQuery("Імбирний чай", "імбир"));
assert.ok(!matchesWordQuery("aging origin", "gin"));
console.log("✓ Unicode tokenization, Swedish å/ä/ö folding, and Ukrainian Cyrillic passed");

// 5. Real catalog search checks (B3 ranking + B4 allergen/dietary + English fallback on /sv/ and /uk/)
for (const locale of ["en", "sv", "uk"]) {
  const ginHits = apiSearch({ q: "gin", locale }).hits;
  assert.ok(ginHits.length > 0, `gin hits empty for ${locale}`);
  assert.equal(ginHits[0].id, "london-dry-gin", `Expected london-dry-gin first for "gin" on ${locale}, got ${ginHits[0].id}`);
  assert.ok(ginHits[0].href.startsWith(`/${locale}/`), `Expected /${locale}/ href, got ${ginHits[0].href}`);

  const whiskeyHits = apiSearch({ q: "whiskey", locale }).hits;
  assert.ok(whiskeyHits.length > 0, `whiskey hits empty for ${locale}`);
  assert.ok(
    ["rye-whiskey", "bourbon", "peated-scotch", "japanese-whisky"].includes(whiskeyHits[0].id),
    `Unexpected #1 for whiskey on ${locale}: ${whiskeyHits[0].id}`,
  );

  const lemonHits = apiSearch({ q: "lemon", locale }).hits;
  assert.ok(lemonHits.length > 0, `lemon hits empty for ${locale}`);
  assert.ok(lemonHits[0].id.includes("lemon"), `Unexpected #1 for lemon on ${locale}: ${lemonHits[0].id}`);

  const glutenHits = apiSearch({ q: "gluten", locale }).hits;
  assert.ok(glutenHits.length >= 3, `Expected gluten hits on ${locale}, got ${glutenHits.length}`);

  const veganHits = apiSearch({ q: "vegan", locale }).hits;
  assert.ok(veganHits.length >= 20, `Expected vegan hits on ${locale}, got ${veganHits.length}`);

  const albHits = apiSearch({ q: "albarino", locale }).hits;
  assert.ok(albHits.some((h) => h.id === "albarino"), `Expected albarino hit on ${locale}`);
  const albAccented = apiSearch({ q: "albariño", locale }).hits;
  assert.ok(albAccented.some((h) => h.id === "albarino"), `Expected albariño hit on ${locale}`);
}
console.log("✓ Catalog search ranking (gin, whiskey, lemon, gluten, vegan, albariño) passed on en, sv, uk");

// 6. Dual-language ranking (localized + English fallback)
assert.equal(rankSearchHit({ id: "strawberry", name: "Jordgubbe", type: "food" }, "strawberry", "", "Strawberry"), 0);
assert.equal(rankSearchHit({ id: "strawberry", name: "Jordgubbe", type: "food" }, "jordgubbe", "", "Strawberry"), 0);
assert.equal(rankSearchHit({ id: "strawberry", name: "Полуниця", type: "food" }, "полуниця", "", "Strawberry"), 0);
console.log("✓ Dual-language ranking (localized + English fallback) passed");
// 7. Phase 3B Swedish "öl" diacritic-aware ranking + accent-folded "blamogelost" + Ukrainian Cyrillic
const svOlHits = apiSearch({ q: "öl", locale: "sv" }).hits;
assert.ok(svOlHits.length >= 8, "Expected >= 8 hits for sv öl");
const top8 = svOlHits.slice(0, 8);
for (const h of top8) {
  assert.equal(h.type, "food", `Expected beer food in top 8 for sv "öl", got ${h.type}:${h.id} (${h.name})`);
}
const firstCompoundIdx = svOlHits.findIndex((h) => h.type === "compound");
assert.ok(firstCompoundIdx === -1 || firstCompoundIdx >= 8, `Expected -ol compounds below all 8 beers, got index ${firstCompoundIdx}`);
console.log("✓ Swedish 'öl' top 5:", svOlHits.slice(0, 5).map((h) => `${h.name} [${h.type}]`).join(", "));

const svBlamFolded = apiSearch({ q: "blamogelost", locale: "sv" }).hits;
assert.equal(svBlamFolded[0]?.id, "blue-cheese", "Expected blue-cheese #1 for folded blamogelost");
const svBlamExact = apiSearch({ q: "blåmögelost", locale: "sv" }).hits;
assert.equal(svBlamExact[0]?.id, "blue-cheese", "Expected blue-cheese #1 for exact blåmögelost");
assert.equal(apiSearch({ q: "sardell", locale: "sv" }).hits[0]?.id, "anchovy");
assert.equal(apiSearch({ q: "jordgubbe", locale: "sv" }).hits[0]?.id, "strawberry");
assert.equal(apiSearch({ q: "полуниця", locale: "uk" }).hits[0]?.id, "strawberry");
assert.ok(apiSearch({ q: "кумін", locale: "uk" }).hits.some((h) => h.id === "cumin"));
console.log("✓ Swedish & Ukrainian search assertions (öl, blamogelost, blåmögelost, sardell, jordgubbe, полуниця, кумін) passed");

// 8. Explorer staticQueries locale wiring (sv & uk)
const svGraph = apiGraph({ cluster: "mediterranean", locale: "sv" });
assert.ok(svGraph.nodes.some((n) => n.entityId === "garlic" && n.name === "Vitlök"), "Expected Vitlök in sv graph");
const ukProfile = apiProfile("food", "strawberry", "uk");
assert.equal(ukProfile?.entity.name, "Полуниця");
assert.ok(ukProfile?.profile.some((p) => p.familyId === "fruity" && p.name !== "Fruity"), "Expected localized Ukrainian family name");
const svMatrix = apiMatrix({ preset: "mediterranean", mode: "symmetric", locale: "sv" });
assert.ok(svMatrix.rows.some((r) => r.id === "garlic" && r.name === "Vitlök"), "Expected Vitlök in sv matrix");
const ukCompare = apiCompare("food", ["london-dry-gin", "lemon"], "uk");
assert.ok(ukCompare.items.some((i) => i.id === "london-dry-gin" && i.name === "Лондонський сухий джин"), "Expected Ukrainian gin in compare");
const svCat = apiCatalog("sv");
assert.ok(svCat.foods.some((f) => f.id === "strawberry" && f.name === "Jordgubbe"), "Expected Jordgubbe in sv catalog");
console.log("✓ Explorer staticQueries locale wiring (Graph, Wheel/Profile, Matrix, Compare, Catalog) passed");
console.log("ALL v1.5 PHASE 3B TESTS PASSED!");
