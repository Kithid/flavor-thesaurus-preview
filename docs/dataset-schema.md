# Flavor Thesaurus — Seed Dataset & Schema Documentation

**Directory:** /workspace/flavor-thesaurus/data/  
**Schema Version:** 1.0.0  
**Last Updated:** December 19, 2026  

---

## Files in This Directory

| File | Description |
| :--- | :--- |
| **dataset-audit.md** | Audit of 8 open & proprietary flavor/food datasets (PubChem, USDA FoodData Central, FlavorDB2, FooDB, Flavornet, Phenol-Explorer, FEMA GRAS Library, The Good Scents Company) with verified live URLs, licensing terms, and sourcing recommendations. |
| **seed-data.json** | Verified, fact-checked Phase 1 starter dataset containing 4 first-class entity collections and 4 typed relationship tables. |
| **README.md** | This schema, methodology, counts, and caveats guide. |

---

## Dataset Counts

### First-Class Entities (263 total)
| Collection | Count | Notes |
| :--- | ---: | :--- |
| **foods** | 110 | 12 culinary categories (Fruits, Vegetables, Herbs, Spices, Dairy & Eggs, Meats & Seafood, Nuts & Seeds, Grains & Legumes, Fermented & Condiments, Sweets & Chocolates, Beverages & Aromatics, Oils & Fats). |
| **compounds** | 70 | 70/70 programmatically verified against NCBI PubChem PUG REST API for CID, molecular formula, and check-digit-validated CAS number. |
| **flavorNotes** | 61 | Hierarchical sensory taxonomy: 15 level-1 root families + 46 level-2 leaf sub-notes. |
| **techniques** | 22 | Culinary thermal, enzymatic, fermentation, extraction, and aging processes that create or transform flavor compounds. |

### Relationships (876 total)
| Relationship Table | Count | Connectivity Highlights |
| :--- | ---: | :--- |
| **foodCompounds** | 373 | Average 3.39 compounds/food; every food has >= 2 compounds; 60/70 compounds linked to >= 2 foods (10 single-food character-impact molecules). |
| **compoundFlavorNotes** | 183 | Every compound linked to 2–3 leaf flavor notes; every leaf flavor note linked to >= 1 compound. |
| **foodTechniques** | 188 | Every food linked to >= 1 technique; every technique linked to >= 2 foods. |
| **foodPairings** | 132 | Every food appears in >= 1 pairing; 44/44 harmonic pairings carry verified sharedCompoundIds present on both foods (50 pairings total with shared compounds, plus contrasting and bridge pairings). |

---

## JSON Schema Overview (seed-data.json)

Top-level keys:
- **meta**: schemaVersion, generatedAt (ISO-8601 UTC), description, licenseNote, verification, counts.
- **foods[]**:
  - id (string, slug, unique)
  - name (string)
  - category (string — one of 12 culinary categories)
  - subcategory (string)
  - flavorProfile (string — concise sensory summary)
  - description (string — original editorial culinary note)
  - source ({ name, url })
- **compounds[]**:
  - id (string, slug, unique)
  - name (string)
  - chemicalClass (string)
  - casNumber (string — check-digit verified via PubChem synonyms)
  - formula (string — verified via PubChem PUG REST)
  - pubchemCid (integer — verified via PubChem PUG REST)
  - sensoryDescriptors (string[])
  - source ({ name, url } pointing directly to https://pubchem.ncbi.nlm.nih.gov/compound/<CID>)
- **flavorNotes[]**:
  - id (string, slug, unique)
  - name (string)
  - level (1 | 2)
  - parentId (string | null — null for level 1, root id for level 2)
  - description (string)
  - source ({ name, url })
- **techniques[]**:
  - id (string, slug, unique)
  - name (string)
  - category (string — e.g., Thermal, Fermentation, Extraction, Aging)
  - mechanism (string — chemical/physical transformation)
  - description (string — culinary impact)
  - source ({ name, url })
- **relationships**:
  - **foodCompounds[]**: { foodId, compoundId, prominence ("primary" | "secondary" | "trace"), note, source }
  - **compoundFlavorNotes[]**: { compoundId, flavorNoteId, intensity ("primary" | "secondary"), source }
  - **foodTechniques[]**: { foodId, techniqueId, effect, source }
  - **foodPairings[]**: { foodAId, foodBId, pairingType ("harmonic" | "contrasting" | "bridge"), sharedCompoundIds (string[]), rationale, source }

---

## Verification & Sourcing Methodology

1. **Programmatic Chemical Verification:** All 70 compounds were queried live against the public-domain **NCBI PubChem PUG REST API** (https://pubchem.ncbi.nlm.nih.gov/rest/pug/). Molecular formulas, PubChem CIDs, and CAS Registry Numbers (validated using the official CAS check-digit algorithm) were written directly from API responses—zero manual transcription or guessing.
2. **Automated Referential & Quality Validation:** A Python validation suite verified:
   - Valid UTF-8 JSON with zero duplicate IDs in any collection.
   - Zero dangling foreign keys across all 4 relationship arrays and flavorNotes.parentId.
   - 100% coverage: every food has >= 2 compounds, >= 1 technique, and >= 1 pairing; every compound has >= 1 food and >= 2 flavor notes; every leaf flavor note has >= 1 compound; every technique has >= 2 foods.
   - Strict shared-compound integrity: every ID in foodPairings[].sharedCompoundIds is verified to exist in foodCompounds for **both** foodAId and foodBId.
   - 100% provenance: every entity and relationship carries a non-empty source object with name and verified URL.
3. **Primary Literature Foundations:**
   - Belitz, H.-D., Grosch, W., & Schieberle, P., *Food Chemistry* (4th ed., Springer)
   - McGee, H., *On Food and Cooking: The Science and Lore of the Kitchen* (Scribner, 2004)
   - Arn, H., & Acree, T. E., *Flavornet* (Cornell University GCO odorant database, https://www.flavornet.org/index.html)
   - Dunkel, A. et al., *Nature's Chemical Signatures in Human Olfaction*, Angew. Chem. Int. Ed. (2014)
   - USDA FoodData Central (CC0 1.0 Public Domain, https://fdc.nal.usda.gov/)

---

## Scientific & Data Caveats

1. **Nuance Around the Flavor Pairing Hypothesis:** Sharing volatile compounds (*harmonic* pairings) is a compelling lens for culinary discovery (e.g., strawberry + basil, black pepper + Syrah, coffee + seared beef), but it is **not** a universal law. Research (e.g., Ahn et al., *Scientific Reports* 2011) shows Western cuisines often favor shared-compound pairings while East Asian cuisines frequently favor *contrasting* pairings (fat vs. acid, sweet vs. fiery, earthy vs. bright). Accordingly, seed-data.json explicitly models three pairing modes: harmonic, contrasting, and bridge.
2. **Concentration & Odor Activity Values (OAV):** The presence of a molecule in a food does not guarantee human perception—it must exceed its odor/taste threshold in that food matrix. Our prominence field (primary, secondary, trace) is a qualitative culinary-chemistry signal rather than a quantitative ppm measurement.
3. **Cultivar, Terroir, and Processing Variation:** Aroma profiles shift dramatically by variety (e.g., Genovese vs. Thai basil; fresh vs. dried shiitake; raw vs. roasted garlic). Several links note compounds formed specifically during cooking or fermentation (e.g., Maillard pyrazines, caramel furaneol, enzymatic allicin).
4. **Licensing Boundaries for Future Expansion:** Do **not** bulk-import dumps from FlavorDB2 (CC BY-NC-SA 3.0), FooDB (CC BY-NC 4.0), Phenol-Explorer (non-commercial), FEMA GRAS Library (personal use only), or The Good Scents Company (all rights reserved) into this public web app without explicit commercial licensing. Use PubChem and USDA FoodData Central for open programmatic enrichment.
