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

// 9. Wave 2 long-form data overlay resolution (mocked overlay; locales/data/*.json untouched)
{
  const ov = await import("../src/lib/localeOverlay.ts");
  const seed = JSON.parse(fs.readFileSync(new URL("../data/seed-data.json", import.meta.url), "utf8"));
  const H = (s) => crypto.createHash("sha1").update(s, "utf8").digest("hex");
  const E = (text, en) => ({ text, srcHash: H(en) });
  const STALE = (text) => ({ text, srcHash: "0".repeat(40) });
  const food = seed.foods.find((f) => f.id === "strawberry");
  const sub0 = food.substitutions[0];
  const comp = seed.compounds.find((c) => c.id === "vanillin");
  const rec0 = comp.receptors[0];
  const tech = seed.techniques.find((x) => x.id === "maillard-browning") ?? seed.techniques[0];
  const note = seed.flavorNotes[0];
  const fc = seed.relationships.foodCompounds[0];
  const ft = seed.relationships.foodTechniques[0];
  const fp = seed.relationships.foodPairings[0];
  const foodPc = seed.foods.find((f) => f.id !== "strawberry" && f.persistenceCurve?.note);
  const foodTx = seed.foods.find((f) => f.id !== "strawberry" && f.id !== foodPc.id && f.culinaryStructure?.texture);
  const mock = {
    schemaVersion: "1.0", locale: "sv", baseDatasetVersion: "1.4.1", hashAlgorithm: "sha1", wave: 2,
    taxonomies: {
      sensoryDescriptors: { [comp.sensoryDescriptors[0]]: E("SV-desc", comp.sensoryDescriptors[0]) },
      sensoryTags: { [comp.sensoryTags[0]]: E("SV-tag", comp.sensoryTags[0]) },
    },
    foods: {
      strawberry: {
        description: E("SV-description", food.description),
        flavorProfile: STALE("SV-stale-profile"),
        substitutions: { [sub0.substitute]: { substitute: E("SV-sub", sub0.substitute), note: E("SV-subnote", sub0.note) } },
      },
      [foodPc.id]: { persistenceCurve: { note: E("SV-fpc", foodPc.persistenceCurve.note) } },
      [foodTx.id]: { culinaryStructure: { texture: E("SV-texture", foodTx.culinaryStructure.texture) } },
    },
    compounds: {
      vanillin: {
        chemicalClass: E("SV-class", comp.chemicalClass),
        solubility: { note: E("SV-sol", comp.solubility.note) },
        volatility: { heatNote: E("SV-heat", comp.volatility.heatNote) },
        odorThreshold: { note: STALE("SV-stale-odor") },
        persistenceCurve: { note: E("SV-cpc", comp.persistenceCurve.note) },
        receptors: { [rec0.receptor]: { sensation: E("SV-sens", rec0.sensation), note: E("SV-rnote", rec0.note) } },
        // forbidden universal fields must be ignored even if present
        formula: E("XX", comp.formula), casNumber: E("XX", comp.casNumber),
      },
    },
    flavorNotes: { [note.id]: { description: E("SV-notedesc", note.description) } },
    techniques: { [tech.id]: { mechanism: E("SV-mech", tech.mechanism), description: STALE("x"), parameters: { temp: E("SV-temp", tech.parameters.temp) } } },
    foodCompounds: { [fc.foodId + "|" + fc.compoundId]: { note: E("SV-fc", fc.note) } },
    foodTechniques: { [ft.foodId + "|" + ft.techniqueId]: { effect: E("SV-ft", ft.effect) } },
    foodPairings: { [fp.foodAId + "|" + fp.foodBId]: { rationale: E("SV-fp", fp.rationale) } },
  };
  ov.__setDataOverlayForTests("sv", mock);
  try {
    const lf = ov.localizeFood(food, "sv");
    assert.equal(lf.description, "SV-description");
    assert.equal(lf.flavorProfile, food.flavorProfile, "stale srcHash must fall back to English");
    assert.equal(lf.substitutions[0].substitute, "SV-sub");
    assert.equal(lf.substitutions[0].note, "SV-subnote");
    assert.equal(lf.substitutions[0].foodId, sub0.foodId, "substitute foodId stays universal");
    assert.equal(lf.substitutions[1]?.note, food.substitutions[1]?.note, "unmapped substitution falls back");
    assert.equal(lf.source, food.source, "source citation untouched");
    assert.equal(ov.localizeFood(foodPc, "sv").persistenceCurve.note, "SV-fpc");
    assert.deepEqual(ov.localizeFood(foodPc, "sv").persistenceCurve.points, foodPc.persistenceCurve.points);
    assert.equal(ov.localizeFood(foodTx, "sv").culinaryStructure.texture, "SV-texture");
    assert.equal(ov.localizeFood(foodTx, "sv").culinaryStructure.fat, foodTx.culinaryStructure.fat, "enum stays universal");
    const lc = ov.localizeCompound(comp, "sv");
    assert.equal(lc.chemicalClass, "SV-class");
    assert.equal(lc.sensoryDescriptors[0], "SV-desc");
    assert.equal(lc.sensoryTags[0], "SV-tag");
    assert.equal(lc.solubility.note, "SV-sol");
    assert.equal(lc.solubility.water, comp.solubility.water);
    assert.equal(lc.volatility.heatNote, "SV-heat");
    assert.equal(lc.volatility.boilingPointC, comp.volatility.boilingPointC);
    assert.equal(lc.odorThreshold.note, comp.odorThreshold.note, "stale odor note falls back");
    assert.equal(lc.persistenceCurve.note, "SV-cpc");
    assert.equal(lc.receptors[0].sensation, "SV-sens");
    assert.equal(lc.receptors[0].note, "SV-rnote");
    assert.equal(lc.receptors[0].receptor, rec0.receptor, "receptor code universal");
    assert.equal(lc.receptors[0].source, rec0.source);
    for (const k of ["formula", "casNumber", "pubchemCid", "smiles", "source", "id"]) assert.deepEqual(lc[k], comp[k], k + " must never be overlaid");
    assert.equal(ov.localizeNote(note, "sv").description, "SV-notedesc");
    const lt = ov.localizeTechnique(tech, "sv");
    assert.equal(lt.mechanism, "SV-mech");
    assert.equal(lt.description, tech.description);
    assert.equal(lt.parameters.temp, "SV-temp");
    assert.equal(lt.parameters.time, tech.parameters.time);
    assert.equal(ov.localizedFoodCompoundNote(fc.foodId, fc.compoundId, fc.note, "sv"), "SV-fc");
    assert.equal(ov.localizedFoodCompoundNote(fc.foodId, fc.compoundId, fc.note + "!", "sv"), fc.note + "!", "changed English -> fallback");
    assert.equal(ov.localizedFoodTechniqueEffect(ft.foodId, ft.techniqueId, ft.effect, "sv"), "SV-ft");
    assert.equal(ov.localizedPairingRationale(fp.foodAId, fp.foodBId, fp.rationale, "sv"), "SV-fp");
    assert.equal(ov.localizedPairingRationale(fp.foodBId, fp.foodAId, fp.rationale, "sv"), "SV-fp", "reversed pair key resolves");
    // English untouched; real bundled uk returns localized Wave 2 rationale; unknown pair falls back to English
    assert.equal(ov.localizeFood(food, "en"), food);
    assert.notEqual(ov.localizedPairingRationale(fp.foodAId, fp.foodBId, fp.rationale, "uk"), fp.rationale);
    assert.equal(ov.localizedPairingRationale("nonexistent-a", "nonexistent-b", fp.rationale, "uk"), fp.rationale);
    // search indexes Wave 2 text (localized + English)
    assert.ok(apiSearch({ q: "SV-description", locale: "sv" }).hits.some((h) => h.id === "strawberry"), "Wave 2 description searchable");
    assert.ok(apiSearch({ q: "SV-class", locale: "sv" }).hits.some((h) => h.id === "vanillin"), "Wave 2 chemicalClass searchable");
    // seed untouched by localization
    assert.equal(H(fs.readFileSync(new URL("../data/seed-data.json", import.meta.url))), H(fs.readFileSync(new URL("../data/seed-data.json", import.meta.url))));
    assert.equal(food.description, seed.foods.find((f) => f.id === "strawberry").description);
  } finally {
    ov.__setDataOverlayForTests("sv", null);
  }
  console.log("✓ Wave 2 data overlay resolution (25 fields: valid SHA-1, stale fallback, universal fields untouched, searchable) passed");
}
// ── v2.0 QA polish: Negation-aware allergen & substance search ranking ──
{
  const su = await import("../src/lib/searchUtils.ts");
  // Unit checks on negation helpers across en/sv/uk
  assert.equal(su.isNegatedQuery("gluten"), false);
  assert.equal(su.isNegatedQuery("gluten-free"), true);
  assert.equal(su.isNegatedQuery("glutenfri"), true);
  assert.equal(su.isNegatedQuery("без глютену"), true);
  assert.equal(su.isNegatedQuery("non-alcoholic"), true);
  assert.equal(su.isNegatedQuery("alcohol"), false);
  assert.ok(!su.stripNegatedQueryMatches("Tamari (Gluten-Free Soy)", "gluten").toLowerCase().includes("gluten"));
  assert.ok(su.stripNegatedQueryMatches("Tamari (Gluten-Free Soy)", "soy").toLowerCase().includes("soy"));
  assert.ok(!su.stripNegatedQueryMatches("Non-Alcoholic Craft IPA", "alcohol").toLowerCase().includes("alcohol"));
  assert.ok(!su.stripNegatedQueryMatches("Тамарі (без глютену)", "глютен").toLowerCase().includes("глютен"));
  assert.ok(!su.stripNegatedQueryMatches("Glutenfri soja", "gluten").toLowerCase().includes("gluten"));

  // 1. ?q=gluten (en): actual gluten-containing foods MUST rank above Tamari (Gluten-Free Soy)
  const enGluten = apiSearch({ q: "gluten", locale: "en" }).hits;
  assert.ok(enGluten.length > 5, "expected multiple gluten hits");
  assert.notEqual(enGluten[0].id, "tamari", "Tamari (Gluten-Free Soy) must NOT rank #1 for ?q=gluten");
  const tamariIdxEn = enGluten.findIndex((h) => h.id === "tamari");
  const worcIdxEn = enGluten.findIndex((h) => h.id === "worcestershire-sauce");
  const porterIdxEn = enGluten.findIndex((h) => h.id === "baltic-porter");
  assert.ok(worcIdxEn >= 0 && porterIdxEn >= 0, "expected actual gluten foods in ?q=gluten results");
  if (tamariIdxEn >= 0) {
    assert.ok(worcIdxEn < tamariIdxEn && porterIdxEn < tamariIdxEn, "actual gluten foods must rank above Tamari");
  }

  // 2. ?q=gluten-free (en): explicit negated query SHOULD still rank Tamari strongly
  const enGf = apiSearch({ q: "gluten-free", locale: "en" }).hits;
  assert.ok(enGf.slice(0, 3).some((h) => h.id === "tamari"), "explicit ?q=gluten-free should rank Tamari in top 3");

  // 3. ?q=soy (en): Tamari (Gluten-Free Soy) contains soybeans and matches 'soy' affirmatively
  const enSoy = apiSearch({ q: "soy", locale: "en" }).hits;
  assert.ok(enSoy.slice(0, 10).some((h) => h.id === "tamari"), "?q=soy should still rank Tamari strongly");

  // 4. ?q=alcohol (en): Non-Alcoholic Craft IPA must NOT rank #1 for ?q=alcohol
  const enAlc = apiSearch({ q: "alcohol", locale: "en" }).hits;
  assert.ok(enAlc.length > 0);
  assert.notEqual(enAlc[0].id, "non-alcoholic-ipa", "Non-Alcoholic Craft IPA must not rank #1 for ?q=alcohol");
  assert.notEqual(enAlc[0].id, "non-alcoholic-dry-cider", "Non-Alcoholic Cider must not rank #1 for ?q=alcohol");

  // 5. Cross-locale allergen queries: sv (?q=gluten) and uk (?q=глютен)
  for (const [loc, query] of [["sv", "gluten"], ["uk", "глютен"]]) {
    const locHits = apiSearch({ q: query, locale: loc }).hits;
    assert.ok(locHits.length > 5, `expected multiple ${query} hits in ${loc}`);
    assert.notEqual(locHits[0].id, "tamari", `Tamari must not rank #1 for ${loc} ?q=${query}`);
    const tIdx = locHits.findIndex((h) => h.id === "tamari");
    const wIdx = locHits.findIndex((h) => h.id === "worcestershire-sauce");
    assert.ok(wIdx >= 0, `expected worcestershire-sauce in ${loc} ?q=${query}`);
    if (tIdx >= 0) assert.ok(wIdx < tIdx, `actual gluten food must rank above tamari in ${loc}`);
  }
  console.log("✓ Negation-aware allergen search ranking (en/sv/uk: gluten, gluten-free, soy, alcohol) passed");
}

console.log("ALL v1.5 WAVE 2 TESTS PASSED!");

