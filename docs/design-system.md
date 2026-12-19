# Flavor Thesaurus — Design System v1.1 (Editorial Culinary)

Owner: Art · Phase 1 · Implementable directly by Coder.

## 1. Art Direction & Editorial Principles
- **Magazine first, app second.** Kinfolk restraint, Bon Appétit warmth, NYT Cooking clarity, plus data storytelling.
- **Warm & tactile:** linen canvas, paper cards, watercolor-and-ink botanicals, optional paper grain overlay.
- **Generous whitespace:** sections breathe (96–128px vertical rhythm on desktop). One idea per region.
- **Hairline-first:** structure from 1px warm rules, not shadows. Shadows only for floating layers (dropdown, popover, drawer).
- **Data legibility over decoration:** flavor-family color is semantic only. Neutrals carry the UI; color carries meaning.
- **Typographic contrast:** serif for voice (headlines, ingredient names, pull quotes), sans for UI/data, mono for chemistry.
- **Accessibility:** text ≥ 4.5:1 (AA); targets ≥ 40px; never encode with color alone (shape + label).

## 2. Warm Neutral Base Palette
| Token | Hex | Role |
|---|---|---|
| `--canvas` | `#FAF7F2` | Page background (warm linen) |
| `--paper` | `#FFFDF9` | Cards, drawers, popovers |
| `--paper-sunk` | `#F4EFE6` | Insets, table zebra, search field rest |
| `--tint` | `#EFE8DC` | Hover fills, selected rows, chip rest |
| `--hairline` | `#E4DCCF` | 1px dividers, card borders |
| `--rule` | `#CFC4B3` | Strong rules, axes, input focus-off border |
| `--ink` | `#2A211C` | Primary text (espresso) |
| `--ink-2` | `#5A4E45` | Secondary text, deks |
| `--ink-3` | `#6F6458` | Captions, meta, placeholders (≥4.5:1 on canvas) |
| `--ink-inverse` | `#FAF7F2` | Text on espresso/accent |
| `--accent` | `#B5532F` | Terracotta editorial accent: links, active, CTA |
| `--accent-hover` | `#96421F` | Hover/pressed accent |
| `--accent-tint` | `#F5E3DA` | Accent wash, focus halo |
| `--saffron` | `#D99A2B` | Secondary highlight, kickers, stars (non-text) |
| `--espresso` | `#2A211C` | Inverse surfaces, footer |

Contrast on canvas #FAF7F2: ink 14.7:1 · ink-2 7.5:1 · ink-3 5.4:1 · accent 4.6:1 (AA for links/body) · saffron 2.3:1 (**non-text only**, or text on espresso).
Dark mode (optional, later): canvas #1E1814, paper #26201B, hairline #3A322B, ink #F3ECE2, ink-2 #CBBFB1, accent #E07A52.

## 3. Flavor-Family Palette (15 root families)
Aligned 1:1 with `seed-data.json` → `flavorNotes` where `level === 1`. Key tokens by the note `id` (slug); display the `name` string exactly: `citrus` = "Citrus", `sweet-caramel` = "Sweet & Caramel", `creamy-dairy` = "Creamy & Dairy", `nutty` = "Nutty", `roasted-toasty` = "Roasted & Toasty", `woody-resinous` = "Woody & Resinous", `smoky-phenolic` = "Smoky & Phenolic", `sulfurous-allium` = "Sulfurous & Allium", `savory-umami` = "Savory & Umami", `green-vegetal` = "Green & Vegetal", `earthy-musty` = "Earthy & Musty", `herbal` = "Herbal", `floral` = "Floral", `fruity` = "Fruity", `spicy` = "Spicy".

- **Primary**: graph nodes, wheel wedges, radar strokes, chart marks, family color bars.
- **Tint**: badge/chip backgrounds, light fills, wheel middle ring, hover washes.
- **Deep**: text on tint, node strokes, labels on canvas, selected states.

| Family | Slug | Primary | Tint | Deep | Deep on Tint | Primary vs canvas | Shape (CB-safe) |
|---|---|---|---|---|---|---|---|
| Citrus | `citrus` | `#E0B12E` | `#FBF1D3` | `#6B5000` | 6.72:1 | 1.9:1 | circle |
| Sweet & Caramel | `sweet-caramel` | `#DB8A4E` | `#F9E8DA` | `#7A3F12` | 6.90:1 | 2.5:1 | pentagon |
| Creamy & Dairy | `creamy-dairy` | `#9DB4CC` | `#E8EEF5` | `#2E4A66` | 7.86:1 | 2.0:1 | drop |
| Nutty | `nutty` | `#C2A06B` | `#F5EDDF` | `#634A1E` | 7.14:1 | 2.3:1 | ring |
| Roasted & Toasty | `roasted-toasty` | `#A0643A` | `#F2E4D8` | `#5C3417` | 8.61:1 | 4.5:1 | square |
| Woody & Resinous | `woody-resinous` | `#6B4E3D` | `#ECE3DC` | `#3F2A1E` | 10.62:1 | 7.1:1 | cross |
| Smoky & Phenolic | `smoky-phenolic` | `#6F6A73` | `#E8E6EA` | `#3A363E` | 9.53:1 | 4.9:1 | hexagon |
| Sulfurous & Allium | `sulfurous-allium` | `#5C5FA8` | `#E5E5F4` | `#2C2E6B` | 9.85:1 | 5.4:1 | octagon |
| Savory & Umami | `savory-umami` | `#4F7F7A` | `#DFECEA` | `#24504B` | 7.45:1 | 4.2:1 | square-dot |
| Green & Vegetal | `green-vegetal` | `#A3B83C` | `#F0F3D6` | `#45540C` | 7.32:1 | 2.1:1 | leaf |
| Earthy & Musty | `earthy-musty` | `#8A7752` | `#EEE8DC` | `#4A3E25` | 8.58:1 | 4.1:1 | circle-dot |
| Herbal | `herbal` | `#6E9A5B` | `#E6EFDF` | `#2F5222` | 7.56:1 | 3.1:1 | triangle |
| Floral | `floral` | `#C97A9E` | `#F7E6EE` | `#7A2E52` | 7.48:1 | 2.9:1 | diamond |
| Fruity | `fruity` | `#8E4A8C` | `#F0E3EF` | `#5A2458` | 9.27:1 | 5.6:1 | inv-triangle |
| Spicy | `spicy` | `#C2452D` | `#F7E0DA` | `#8A2A18` | 6.86:1 | 4.7:1 | star |

All Deep-on-Tint pairs verified programmatically (WCAG 2.x relative luminance) at ≥ 6.7:1 (min 6.72:1); Deep on canvas ≥ 7:1. Primaries are mark colors (non-text); low-contrast ones (Citrus, Sweet & Caramel, Creamy & Dairy, Nutty, Green & Vegetal, Floral, Herbal) always get a 1.5px Deep stroke on canvas.

**Wheel order (15 wedges, 24° each, hue-continuous):** Citrus → Sweet & Caramel → Creamy & Dairy → Nutty → Roasted & Toasty → Woody & Resinous → Smoky & Phenolic → Sulfurous & Allium → Savory & Umami → Green & Vegetal → Earthy & Musty → Herbal → Floral → Fruity → Spicy. Earthy & Musty deliberately sits between Green & Vegetal and Herbal so the two greens never touch; Creamy & Dairy (powder blue) separates Sweet & Caramel from Nutty.

**Collision notes for the 3 new families:** Green & Vegetal is a bright yellow-green pea/chartreuse (vs. Herbal's muted sage — differs in hue, chroma and lightness, plus leaf vs. triangle glyph). Creamy & Dairy is a cool porcelain/powder blue, the only cool pastel, so it cannot be confused with Citrus/Nutty/Sweet ambers. Sulfurous & Allium is a blue-indigo (vs. Fruity's red-plum and Floral's pink; far from Earthy's khaki), octagon glyph.

**Colorblind-safe differentiation**
- Every family has a distinct **shape glyph** (15 shapes, table) used in legends, graph nodes ≥ 14px, and chips.
- Always provide a text label or tooltip; legend items are toggleable filters.
- Risky pairs under deuteranopia: Herbal/Earthy & Musty, Green & Vegetal/Citrus, Spicy/Roasted & Toasty, Floral/Fruity, Creamy & Dairy/Sulfurous & Allium (both blue, separated by lightness 2.0 vs 5.4:1) — always differ by glyph and Deep label. With 15 families, when > 6 are visible, non-focused families desaturate to --rule on hover/filter.
- Validate with Chrome DevTools "Emulate vision deficiencies".

### Sequential affinity ramp (heatmap, gauges)
Warm linen → honey/amber → terracotta → espresso, 7 steps:

| Step | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| Hex | #F4EFE6 | #F3DDB0 | #E8B86A | #D98E45 | #B5532F | #7E3420 | #3D211A |
| Cell text | ink | ink | ink | ink | #FFFFFF | #FFFFFF | #FFFFFF |

Steps 0–3 use --ink text, 4–6 white (all ≥ 4.5:1). No data = #FFFDF9 with 45° hairline hatch (#E4DCCF). Use d3 `scaleQuantize` over the steps (or `interpolateRgbBasis` for continuous). Diverging (clash ↔ pair): #24504B → #F4EFE6 → #B5532F.

## 4. Typography (Google Fonts)
- **Display / headings:** Fraunces (variable, opsz 9–144, SOFT 50) — warm editorial serif. Alt: Newsreader.
- **UI / data:** DM Sans (variable, opsz) — clean, compact, good tabular figures.
- **Mono / chemistry:** JetBrains Mono — formulas (C10H16O), CAS numbers (5989-27-5), SMILES.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,50;1,9..144,300..700,50&family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
```

### Type scale (desktop / mobile)
| Token | Font | Size (px) | Weight | Line-height | Tracking | Use |
|---|---|---|---|---|---|---|
| display-xl | Fraunces | 88 / 48 | 350 | 1.0 | -0.02em | Front-page hero |
| display-l | Fraunces | 64 / 40 | 380 | 1.05 | -0.015em | View titles, ingredient name |
| h1 | Fraunces | 44 / 32 | 420 | 1.1 | -0.01em | Section heads |
| h2 | Fraunces | 32 / 26 | 450 | 1.2 | -0.005em | Card/story titles |
| h3 | Fraunces | 24 / 21 | 500 | 1.25 | 0 | Inspector titles |
| dek | Fraunces italic | 22 / 19 | 350 | 1.45 | 0 | Standfirst, pull quotes |
| body-l | DM Sans | 18 / 17 | 400 | 1.6 | 0 | Editorial body |
| body | DM Sans | 16 | 400 | 1.55 | 0 | UI copy |
| body-s | DM Sans | 14 | 400 | 1.5 | 0.005em | Secondary UI, tooltips |
| caption | DM Sans | 12.5 | 500 | 1.4 | 0.01em | Captions, axis labels |
| kicker | DM Sans | 12 | 600 | 1.2 | 0.14em, UPPERCASE | Section kickers (--accent) |
| data-l | DM Sans tnum | 40 / 32 | 500 | 1 | -0.01em | Big stats, affinity score |
| data | DM Sans tnum | 14 | 500 | 1.3 | 0 | Table/heatmap numbers |
| mono | JetBrains Mono | 13 | 400 | 1.45 | 0 | Formulas, CAS |
| mono-s | JetBrains Mono | 11.5 | 500 | 1.3 | 0.02em | Inline chips |

**Numeric rules:** all data, tables, gauges, ticks use `font-variant-numeric: tabular-nums lining-nums;`. Prose in Fraunces uses `oldstyle-nums proportional-nums`. Formula subscripts via `<sub>` at 0.75em. Reading measure 60–72ch.

## 5. Layout, Grid, Spacing & Elevation
- **Containers:** 1280px app shell, 1120px editorial, 680px reading (~66ch); full-bleed for graph/heatmap. Gutters 24px (≥1024), 20px tablet, 16px mobile.
- **Grid:** 12 cols desktop, 8 tablet, 4 mobile; 24px gap. Breakpoints sm 640, md 768, lg 1024, xl 1280, 2xl 1536.
- **Spacing (4px base):** 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- **Radii:** 2px (heatmap cells, small tags), 6px (inputs, buttons), 10px (cards), 16px (drawers, hero media), 999px (pills).
- **Borders:** 1px --hairline default; 1px --rule emphasis; focus = 2px --accent + 3px --accent-tint halo.
- **Elevation (hairline-first):** e0 none + hairline · e1 `0 1px 0 rgba(42,33,28,.04)` (card hover) · e2 `0 8px 24px -12px rgba(42,33,28,.18), 0 2px 6px rgba(42,33,28,.06)` (dropdowns, popovers) · e3 `0 24px 48px -20px rgba(42,33,28,.28)` (drawers, modals).
- **Motion:** 160ms `cubic-bezier(.2,.7,.2,1)` UI; 400–600ms data transitions; honor prefers-reduced-motion.

## 6. Components & Views

### 6.1 Editorial Front Page
- **Masthead (72px):** wordmark "Flavor *Thesaurus*" Fraunces 26px/500 with italic second word; nav DM Sans 14px (Explore · Network · Wheel · Matrix · Compare); compact search right; bottom hairline; issue-style meta in caption ink-3 ("Vol. 1 · 2,400 ingredients").
- **Hero:** cols 1–6: kicker ("A field guide to flavor"), display-xl headline ("What tastes good *together*, and why."), dek, large search bar. `hero-botanical-culinary.png` fills the section as background anchored right — its subjects sit right and its open cream left half sits under the text. Mobile: image on top cropped 4:3.
- **Featured pairings / stories:** lead card (2 cols) + two cards. Paper, hairline, 10px radius, 3px top color bar (gradient of both ingredients' family Primaries), kicker, h2 title "Strawberry & Basil", dek, shared-compound count (data), mono chip of key molecule (linalool C10H18O).
- **Flavor-family browse strip:** horizontal scroll of 15 tiles (160×120): Tint bg, glyph in Primary, name Fraunces h3 in Deep, count caption. Hover: Primary border + e1.
- **Science block:** `spot-aroma-botanicals.png` (5 cols) + text (6 cols), pull quote in dek style with 2px accent left rule.
- **Footer:** espresso bg, inverse ink, rules rgba(250,247,242,.12).

### 6.2 Unified Cross-Search Bar
- **Field:** 64px hero / 40px header; paper bg, 1px --rule, 999px radius (hero) or 6px (header). Magnifier ink-3; placeholder "Search ingredients, aroma compounds, or flavors…". Right: kbd hint `⌘K` / `/` in mono-s on --paper-sunk, hairline, 4px radius.
- **Focus:** border --accent, 3px --accent-tint ring.
- **Dropdown:** paper, e2, 10px radius, max-h 480, grouped with kicker headers: **Ingredients** (Fraunces 17px + family dots + category caption) · **Aroma compounds** (DM Sans name + mono formula + CAS in ink-3, e.g. "Limonene  C10H16O  5989-27-5") · **Flavor families** (glyph + name on Tint). Match highlight: weight 600 + 2px --saffron underline. Active row: --tint bg + 2px accent left bar. Keys: ↑↓ move, ↵ open, Tab next group, Esc close, ⇧↵ add to comparison (shown in footer row).
- **Filter chips:** 32px pills; rest --paper-sunk + hairline + ink-2; selected family chip = Tint bg + Deep text + glyph + ×. Type chips: Ingredient / Compound / Family.

### 6.3 View 1 — Network Graph
- Bg --canvas (no texture behind canvas). d3-force or sigma.js.
- **Nodes:** r = 6 + 14·√(degree/maxDegree) (6–20px). Fill family Primary, 1.5px Deep stroke, plus 3px **canvas halo** (#FAF7F2 outer stroke) separating nodes from edges. Multi-family: pie-split fill or Primary + small secondary dot.
- **Labels:** DM Sans 12/500 ink with 3px #FAF7F2 paint-order stroke; show top 15% by degree + hovered neighborhood; focused node label Fraunces 16px.
- **Edges:** quadratic curves (curvature 0.15); width 0.5–4px by affinity; --rule at 35–70% opacity by weight; strongest edges ramp-4 (#B5532F) at 60%.
- **Hover focus isolation:** node + 1-hop neighbors 100%; others 12%, other edges 6%; 200ms. Click pins.
- **Inspector drawer:** right, 400px, paper, e3, 16px left radii: family kicker, display-l name, dek note, family chips, "Top pairings" with ramp affinity bars, "Key aroma compounds" mono list, actions "Compare" / "Open in matrix".
- **Controls:** floating pill toolbar bottom-left (zoom, fit, layout); legend top-right with toggleable family chips.

### 6.4 View 2 — Flavor Wheel / Radar
- **Wheel:** 3 rings — inner 15 root families (24° wedges, Primary, 1px canvas gaps); middle sub-notes (Tint fill, Deep labels); outer descriptors/compounds (hairline outline, labels only). Center paper disc with ingredient name in Fraunces.
- Radial hairlines separate wedges; labels follow arcs and flip upright on the left half; min 11px; truncate with tooltip.
- **Radar:** 15 axes in wheel order (or the ingredient's top 8 families when space is tight); dashed hairline grid (2 3) at 25/50/75/100%; axis labels with glyph. Up to 4 overlays: A #B5532F, B #24504B, C #8E4A8C, D #D99A2B; fill 14%, stroke 2px, distinct dashes (solid, 6 3, 2 3, 8 3 2 3).
- **Tooltip:** paper, e2, 6px: family name serif, intensity (tnum), top 3 compounds mono.

### 6.5 View 3 — Pairing Matrix / Heatmap
- Cells 28–36px, 2px radius, 1px canvas gap; ramp fill; values shown when cell ≥ 32px with ramp text rule.
- **Sticky headers:** top row + left column, paper bg, hairline edge; 4px family Primary bar next to the grid + name (DM Sans 13px; top labels rotated -55°). Sort: family / affinity / A–Z.
- **Crosshair hover:** row + column --tint bands (multiply 60%); headers bold ink; cell 2px ink outline.
- **Shared-molecule popover:** paper, e2, 10px radius, 320px: "Basil × Strawberry" Fraunces h3, affinity data-l, shared compounds (name · formula · CAS in mono) with mini bars, "Compare side by side →".
- **Legend:** 7-step ramp labeled "Rare · Some · Strong · Classic".

### 6.6 View 4 — Side-by-Side Comparison
- 2–3 **dossier columns** (paper, hairline, 10px): top family bar, category kicker, display-l name, italic tasting-note dek, family intensity bars, origin/season caption.
- **Synchronized radar overlay** above/center (as 6.4); hovering an axis highlights that family row in every column.
- **Compounds:** *Shared* (centered, --accent-tint bg, weight 600) vs *Unique to A / B*; every entry in mono, e.g. `linalool  C10H18O  78-70-6`.
- **Affinity gauge:** 180° arc; track --paper-sunk; value arc in ramp; ink needle; score data-l (0–100 tnum) + Fraunces italic verdict ("A classic pairing").
- Mobile: columns stack; sticky A vs B chip header.

### 6.7 Base components
- **Buttons:** primary --accent bg / --ink-inverse, 6px, 40px, DM Sans 15/600, hover --accent-hover; secondary paper + --rule + ink; ghost ink-2, hover --tint.
- **Links:** --accent, 1px underline offset 3px; 2px on hover.
- **Chips:** 24px pills, family Tint + Deep + glyph; mono chips --paper-sunk + ink-2.
- **Tooltips:** paper, e2, hairline, 6px, body-s, max 280px.
- **Tables:** hairline row rules, kicker-style headers, right-aligned tnum numbers.

## 7. Implementation Tokens
```css
:root {
  /* Neutrals */
  --canvas: #FAF7F2;
  --paper: #FFFDF9;
  --paper-sunk: #F4EFE6;
  --tint: #EFE8DC;
  --hairline: #E4DCCF;
  --rule: #CFC4B3;
  --ink: #2A211C;
  --ink-2: #5A4E45;
  --ink-3: #6F6458;
  --ink-inverse: #FAF7F2;
  --accent: #B5532F;
  --accent-hover: #96421F;
  --accent-tint: #F5E3DA;
  --saffron: #D99A2B;
  --espresso: #2A211C;
  /* Flavor families (keys = seed-data flavorNotes id) */
  --ff-citrus: #E0B12E;
  --ff-citrus-tint: #FBF1D3;
  --ff-citrus-deep: #6B5000;
  --ff-sweet-caramel: #DB8A4E;
  --ff-sweet-caramel-tint: #F9E8DA;
  --ff-sweet-caramel-deep: #7A3F12;
  --ff-creamy-dairy: #9DB4CC;
  --ff-creamy-dairy-tint: #E8EEF5;
  --ff-creamy-dairy-deep: #2E4A66;
  --ff-nutty: #C2A06B;
  --ff-nutty-tint: #F5EDDF;
  --ff-nutty-deep: #634A1E;
  --ff-roasted-toasty: #A0643A;
  --ff-roasted-toasty-tint: #F2E4D8;
  --ff-roasted-toasty-deep: #5C3417;
  --ff-woody-resinous: #6B4E3D;
  --ff-woody-resinous-tint: #ECE3DC;
  --ff-woody-resinous-deep: #3F2A1E;
  --ff-smoky-phenolic: #6F6A73;
  --ff-smoky-phenolic-tint: #E8E6EA;
  --ff-smoky-phenolic-deep: #3A363E;
  --ff-sulfurous-allium: #5C5FA8;
  --ff-sulfurous-allium-tint: #E5E5F4;
  --ff-sulfurous-allium-deep: #2C2E6B;
  --ff-savory-umami: #4F7F7A;
  --ff-savory-umami-tint: #DFECEA;
  --ff-savory-umami-deep: #24504B;
  --ff-green-vegetal: #A3B83C;
  --ff-green-vegetal-tint: #F0F3D6;
  --ff-green-vegetal-deep: #45540C;
  --ff-earthy-musty: #8A7752;
  --ff-earthy-musty-tint: #EEE8DC;
  --ff-earthy-musty-deep: #4A3E25;
  --ff-herbal: #6E9A5B;
  --ff-herbal-tint: #E6EFDF;
  --ff-herbal-deep: #2F5222;
  --ff-floral: #C97A9E;
  --ff-floral-tint: #F7E6EE;
  --ff-floral-deep: #7A2E52;
  --ff-fruity: #8E4A8C;
  --ff-fruity-tint: #F0E3EF;
  --ff-fruity-deep: #5A2458;
  --ff-spicy: #C2452D;
  --ff-spicy-tint: #F7E0DA;
  --ff-spicy-deep: #8A2A18;
  /* Affinity ramp */
  --ramp-0: #F4EFE6; --ramp-1: #F3DDB0; --ramp-2: #E8B86A; --ramp-3: #D98E45;
  --ramp-4: #B5532F; --ramp-5: #7E3420; --ramp-6: #3D211A;
  /* Comparison series */
  --series-a: #B5532F; --series-b: #24504B; --series-c: #8E4A8C; --series-d: #D99A2B;
  /* Type */
  --font-display: 'Fraunces', 'Iowan Old Style', Georgia, serif;
  --font-sans: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  /* Radii, spacing, elevation, motion */
  --radius-xs: 2px; --radius-sm: 6px; --radius-md: 10px; --radius-lg: 16px; --radius-pill: 999px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px;
  --space-6: 32px; --space-7: 48px; --space-8: 64px; --space-9: 96px; --space-10: 128px;
  --shadow-1: 0 1px 0 rgba(42,33,28,.04);
  --shadow-2: 0 8px 24px -12px rgba(42,33,28,.18), 0 2px 6px rgba(42,33,28,.06);
  --shadow-3: 0 24px 48px -20px rgba(42,33,28,.28);
  --ease: cubic-bezier(.2,.7,.2,1);
}
body { background: var(--canvas); color: var(--ink); font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
h1, h2, h3, .display { font-family: var(--font-display); font-variation-settings: 'SOFT' 50; }
.tnum, table, .data { font-variant-numeric: tabular-nums lining-nums; }
code, .mono, .formula, .cas { font-family: var(--font-mono); }
```

### Tailwind theme extension (tailwind.config.ts)
```ts
export default {
  theme: {
    extend: {
      colors: {
        canvas: '#FAF7F2', paper: { DEFAULT: '#FFFDF9', sunk: '#F4EFE6' }, tint: '#EFE8DC',
        hairline: '#E4DCCF', rule: '#CFC4B3',
        ink: { DEFAULT: '#2A211C', 2: '#5A4E45', 3: '#6F6458', inverse: '#FAF7F2' },
        accent: { DEFAULT: '#B5532F', hover: '#96421F', tint: '#F5E3DA' },
        saffron: '#D99A2B', espresso: '#2A211C',
        ramp: { 0: '#F4EFE6', 1: '#F3DDB0', 2: '#E8B86A', 3: '#D98E45', 4: '#B5532F', 5: '#7E3420', 6: '#3D211A' },
        ff: {
          'citrus': { DEFAULT: '#E0B12E', tint: '#FBF1D3', deep: '#6B5000' },
          'sweet-caramel': { DEFAULT: '#DB8A4E', tint: '#F9E8DA', deep: '#7A3F12' },
          'creamy-dairy': { DEFAULT: '#9DB4CC', tint: '#E8EEF5', deep: '#2E4A66' },
          'nutty': { DEFAULT: '#C2A06B', tint: '#F5EDDF', deep: '#634A1E' },
          'roasted-toasty': { DEFAULT: '#A0643A', tint: '#F2E4D8', deep: '#5C3417' },
          'woody-resinous': { DEFAULT: '#6B4E3D', tint: '#ECE3DC', deep: '#3F2A1E' },
          'smoky-phenolic': { DEFAULT: '#6F6A73', tint: '#E8E6EA', deep: '#3A363E' },
          'sulfurous-allium': { DEFAULT: '#5C5FA8', tint: '#E5E5F4', deep: '#2C2E6B' },
          'savory-umami': { DEFAULT: '#4F7F7A', tint: '#DFECEA', deep: '#24504B' },
          'green-vegetal': { DEFAULT: '#A3B83C', tint: '#F0F3D6', deep: '#45540C' },
          'earthy-musty': { DEFAULT: '#8A7752', tint: '#EEE8DC', deep: '#4A3E25' },
          'herbal': { DEFAULT: '#6E9A5B', tint: '#E6EFDF', deep: '#2F5222' },
          'floral': { DEFAULT: '#C97A9E', tint: '#F7E6EE', deep: '#7A2E52' },
          'fruity': { DEFAULT: '#8E4A8C', tint: '#F0E3EF', deep: '#5A2458' },
          'spicy': { DEFAULT: '#C2452D', tint: '#F7E0DA', deep: '#8A2A18' },
        },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { xs: '2px', sm: '6px', md: '10px', lg: '16px' },
      boxShadow: {
        e1: '0 1px 0 rgba(42,33,28,.04)',
        e2: '0 8px 24px -12px rgba(42,33,28,.18), 0 2px 6px rgba(42,33,28,.06)',
        e3: '0 24px 48px -20px rgba(42,33,28,.28)',
      },
      maxWidth: { reading: '680px', editorial: '1120px', shell: '1280px' },
    },
  },
};
```

### Family constants (for d3)
```ts
// Keys match seed-data.json flavorNotes[level=1].id; labels match .name exactly.
export const FAMILIES = {
  "citrus": {
    "id": "citrus",
    "name": "Citrus",
    "primary": "#E0B12E",
    "tint": "#FBF1D3",
    "deep": "#6B5000",
    "shape": "circle"
  },
  "sweet-caramel": {
    "id": "sweet-caramel",
    "name": "Sweet & Caramel",
    "primary": "#DB8A4E",
    "tint": "#F9E8DA",
    "deep": "#7A3F12",
    "shape": "pentagon"
  },
  "creamy-dairy": {
    "id": "creamy-dairy",
    "name": "Creamy & Dairy",
    "primary": "#9DB4CC",
    "tint": "#E8EEF5",
    "deep": "#2E4A66",
    "shape": "drop"
  },
  "nutty": {
    "id": "nutty",
    "name": "Nutty",
    "primary": "#C2A06B",
    "tint": "#F5EDDF",
    "deep": "#634A1E",
    "shape": "ring"
  },
  "roasted-toasty": {
    "id": "roasted-toasty",
    "name": "Roasted & Toasty",
    "primary": "#A0643A",
    "tint": "#F2E4D8",
    "deep": "#5C3417",
    "shape": "square"
  },
  "woody-resinous": {
    "id": "woody-resinous",
    "name": "Woody & Resinous",
    "primary": "#6B4E3D",
    "tint": "#ECE3DC",
    "deep": "#3F2A1E",
    "shape": "cross"
  },
  "smoky-phenolic": {
    "id": "smoky-phenolic",
    "name": "Smoky & Phenolic",
    "primary": "#6F6A73",
    "tint": "#E8E6EA",
    "deep": "#3A363E",
    "shape": "hexagon"
  },
  "sulfurous-allium": {
    "id": "sulfurous-allium",
    "name": "Sulfurous & Allium",
    "primary": "#5C5FA8",
    "tint": "#E5E5F4",
    "deep": "#2C2E6B",
    "shape": "octagon"
  },
  "savory-umami": {
    "id": "savory-umami",
    "name": "Savory & Umami",
    "primary": "#4F7F7A",
    "tint": "#DFECEA",
    "deep": "#24504B",
    "shape": "square-dot"
  },
  "green-vegetal": {
    "id": "green-vegetal",
    "name": "Green & Vegetal",
    "primary": "#A3B83C",
    "tint": "#F0F3D6",
    "deep": "#45540C",
    "shape": "leaf"
  },
  "earthy-musty": {
    "id": "earthy-musty",
    "name": "Earthy & Musty",
    "primary": "#8A7752",
    "tint": "#EEE8DC",
    "deep": "#4A3E25",
    "shape": "circle-dot"
  },
  "herbal": {
    "id": "herbal",
    "name": "Herbal",
    "primary": "#6E9A5B",
    "tint": "#E6EFDF",
    "deep": "#2F5222",
    "shape": "triangle"
  },
  "floral": {
    "id": "floral",
    "name": "Floral",
    "primary": "#C97A9E",
    "tint": "#F7E6EE",
    "deep": "#7A2E52",
    "shape": "diamond"
  },
  "fruity": {
    "id": "fruity",
    "name": "Fruity",
    "primary": "#8E4A8C",
    "tint": "#F0E3EF",
    "deep": "#5A2458",
    "shape": "inv-triangle"
  },
  "spicy": {
    "id": "spicy",
    "name": "Spicy",
    "primary": "#C2452D",
    "tint": "#F7E0DA",
    "deep": "#8A2A18",
    "shape": "star"
  }
} as const;
export type FamilyId = keyof typeof FAMILIES;
export const WHEEL_ORDER: FamilyId[] = ["citrus","sweet-caramel","creamy-dairy","nutty","roasted-toasty","woody-resinous","smoky-phenolic","sulfurous-allium","savory-umami","green-vegetal","earthy-musty","herbal","floral","fruity","spicy"];
// Resolve any note to its root: walk parentId until level === 1, then FAMILIES[rootId].
export const AFFINITY_RAMP = ['#F4EFE6','#F3DDB0','#E8B86A','#D98E45','#B5532F','#7E3420','#3D211A'];
```

## 8. Visual Assets Guide
All in `/workspace/flavor-thesaurus/design/assets/` (copy to `public/assets/`). Convert to WebP/AVIF at build (~82 quality) and serve with `srcset`.

| File | Size | Content | Use |
|---|---|---|---|
| `hero-botanical-culinary.png` | 16:9, 1024×576 | Watercolor + fine ink still life: halved Meyer lemon, rosemary, star anise, vanilla pod, figs, saffron, cardamom; subjects right, open cream space left | Front-page hero |
| `spot-aroma-botanicals.png` | 1:1, 1024×1024 | Orange blossom, basil, cinnamon quills, peppercorns vignette | Science block, empty states, 404 |
| `texture-warm-paper.png` | 1:1, 1024×1024 | Very subtle cotton-paper grain, #FAF7F2/#F4EFE6 | Tiled background overlay |

```css
.hero { position: relative; min-height: clamp(520px, 70vh, 760px);
  background: var(--canvas) url('/assets/hero-botanical-culinary.png') right center / auto 100% no-repeat; }
@media (max-width: 767px) {
  .hero { background: var(--canvas); }
  .hero__img { display: block; width: 100%; aspect-ratio: 4/3; object-fit: cover; object-position: 75% 50%; }
}
/* Illustrations sit on cream; multiply blends them seamlessly onto paper/tint surfaces */
.illo { mix-blend-mode: multiply; }
/* Paper grain overlay (disable behind graph/heatmap canvases) */
body::before { content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 0;
  background: url('/assets/texture-warm-paper.png') repeat; background-size: 512px;
  opacity: .5; mix-blend-mode: multiply; }
```

Alt text — hero: "Watercolor still life of lemon, rosemary, star anise, vanilla, figs, saffron and cardamom"; spot: "Orange blossom, basil, cinnamon and peppercorns". Texture is decorative (CSS only). No image contains text.
