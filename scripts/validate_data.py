#!/usr/bin/env python3
"""Validate the Flavor Thesaurus dataset.

Usage:
  python3 /workspace/flavor-thesaurus/scripts/validate_data.py [path/to/seed-data.json]
      [--locales] [--locale sv,uk] [--strict-locales] [--locales-dir PATH]

Locale overlays (v1.5) under locales/ are always checked for structure, unknown
ids, forbidden scientific fields, srcHash format/staleness and empty text.
Missing Wave 1 translations are reported only with --locales and fail only
with --strict-locales (release gate).

Exit code 0 means no errors. Warnings don't fail the check.
"""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path("/workspace/flavor-thesaurus")
ap = argparse.ArgumentParser(description="Validate the Aroma Concordance dataset and locale overlays.")
ap.add_argument("path", nargs="?", default=str(ROOT / "data" / "seed-data.json"))
ap.add_argument("--locales", action="store_true", help="print per-locale UI + Wave 1 + Wave 2 coverage report")
ap.add_argument("--locale", default="sv,uk", help="comma-separated locales to check (default sv,uk)")
ap.add_argument("--strict-locales", action="store_true", help="fail if any UI, Wave 1 or Wave 2 key is missing/stale/invalid")
ap.add_argument("--v15-baseline", action="store_true", help="guard v1.5 baseline sv/uk keys against regressions while allowing new v2.0 English entries to fall back cleanly")
ap.add_argument("--baseline-file", default=str(ROOT / "locales" / "schema" / "v15-baseline-keys.json"), help="path to v1.5 baseline keys manifest")
ap.add_argument("--locales-dir", default=str(ROOT / "locales"))
args = ap.parse_args()
path = Path(args.path)
app_copy = ROOT / "app" / "data" / "seed-data.json"

EU14 = {
    "gluten", "crustaceans", "eggs", "fish", "peanuts", "soybeans", "milk",
    "nuts", "celery", "mustard", "sesame", "sulphites", "lupin", "molluscs",
}

errors, warnings = [], []

try:
    raw = path.read_bytes()
    data = json.loads(raw)
except Exception as exc:
    print(f"ERROR: cannot read {path}: {exc}")
    sys.exit(1)

if len(raw) < 10_000:
    errors.append(f"{path} is only {len(raw)} bytes; it may be empty or truncated")

def ids(items, label):
    seen, out = set(), set()
    for item in items:
        i = item.get("id")
        if not i:
            errors.append(f"{label}: entry without id: {item.get('name')}")
            continue
        if i in seen:
            errors.append(f"{label}: duplicate id {i}")
        seen.add(i)
        out.add(i)
    return out

foods = data.get("foods", [])
compounds = data.get("compounds", [])
notes = data.get("flavorNotes", [])
techniques = data.get("techniques", [])
rel = data.get("relationships", {})
avoid = data.get("avoidPairings", [])

food_ids = ids(foods, "foods")
compound_ids = ids(compounds, "compounds")
note_ids = ids(notes, "flavorNotes")
technique_ids = ids(techniques, "techniques")

fc = rel.get("foodCompounds", [])
cfn = rel.get("compoundFlavorNotes", [])
ft = rel.get("foodTechniques", [])
fp = rel.get("foodPairings", [])

for r in fc:
    if r.get("foodId") not in food_ids:
        errors.append(f"foodCompounds: unknown foodId {r.get('foodId')}")
    if r.get("compoundId") not in compound_ids:
        errors.append(f"foodCompounds: unknown compoundId {r.get('compoundId')}")
for r in cfn:
    if r.get("compoundId") not in compound_ids:
        errors.append(f"compoundFlavorNotes: unknown compoundId {r.get('compoundId')}")
    if r.get("flavorNoteId") not in note_ids:
        errors.append(f"compoundFlavorNotes: unknown flavorNoteId {r.get('flavorNoteId')}")
for r in ft:
    if r.get("foodId") not in food_ids:
        errors.append(f"foodTechniques: unknown foodId {r.get('foodId')}")
    if r.get("techniqueId") not in technique_ids:
        errors.append(f"foodTechniques: unknown techniqueId {r.get('techniqueId')}")

food_compounds = {}
for r in fc:
    food_compounds.setdefault(r.get("foodId"), set()).add(r.get("compoundId"))

pair_keys = Counter()
for p in fp:
    a, b = p.get("foodAId"), p.get("foodBId")
    if a not in food_ids or b not in food_ids:
        errors.append(f"foodPairings: unknown food in {a} x {b}")
        continue
    if a == b:
        errors.append(f"foodPairings: {a} paired with itself")
    pair_keys[tuple(sorted((a, b)))] += 1
    for cid in p.get("sharedCompoundIds") or []:
        if cid not in compound_ids:
            errors.append(f"foodPairings {a} x {b}: unknown shared compound {cid}")
        elif cid not in food_compounds.get(a, set()) or cid not in food_compounds.get(b, set()):
            errors.append(f"foodPairings {a} x {b}: shared compound {cid} is not linked to both")
for key, n in pair_keys.items():
    if n > 1:
        errors.append(f"foodPairings: duplicate pair {key[0]} x {key[1]} ({n} times)")

avoid_keys = set()
for p in avoid:
    a, b = p.get("foodAId"), p.get("foodBId")
    if a not in food_ids or b not in food_ids:
        errors.append(f"avoidPairings: unknown food in {a} x {b}")
        continue
    key = tuple(sorted((a, b)))
    if key in avoid_keys:
        errors.append(f"avoidPairings: duplicate clash {a} x {b}")
    avoid_keys.add(key)
    if key in pair_keys:
        errors.append(f"{a} x {b} is both a pairing and a clash")
    if p.get("severity") not in {"strong-clash", "caution"}:
        errors.append(f"avoidPairings {a} x {b}: unexpected severity {p.get('severity')}")

for n in notes:
    parent = n.get("parentId")
    if parent and parent not in note_ids:
        errors.append(f"flavorNotes: {n.get('id')} has unknown parentId {parent}")
for t in techniques:
    for cid in t.get("relatedCompoundIds") or []:
        if cid not in compound_ids:
            errors.append(f"techniques: {t.get('id')} refers to unknown compound {cid}")

for f in foods:
    for nid in f.get("directFlavorNoteIds") or []:
        if nid not in note_ids:
            errors.append(f"foods: {f.get('id')} refers to unknown flavor note {nid}")
    hm = f.get("hospitalityMeta")
    if hm is None or "allergens" not in hm:
        errors.append(f"foods: {f.get('id')} has no allergen list")
    else:
        for a in hm.get("allergens") or []:
            if a not in EU14:
                errors.append(f"foods: {f.get('id')} has allergen '{a}', which is not one of the EU 14")

curve_counts = Counter()
for group, items in (("foods", foods), ("compounds", compounds)):
    for x in items:
        c = x.get("persistenceCurve")
        if not c:
            continue
        precision = c.get("precision")
        curve_counts[(group, precision)] += 1
        if precision not in {"literature-averaged", "typical-estimate"}:
            errors.append(f"{group}: {x.get('id')} curve has unexpected precision {precision}")
        if precision == "literature-averaged" and not c.get("source"):
            errors.append(f"{group}: {x.get('id')} is literature-averaged but has no source")
        if precision == "typical-estimate" and c.get("source"):
            warnings.append(f"{group}: {x.get('id')} is a typical estimate but still has a source")
        pts = c.get("points") or []
        ts = [pt.get("t") for pt in pts]
        if ts != sorted(ts):
            errors.append(f"{group}: {x.get('id')} curve points are not in time order")

actual = {
    "foods": len(foods), "compounds": len(compounds), "flavorNotes": len(notes),
    "techniques": len(techniques), "foodCompounds": len(fc),
    "compoundFlavorNotes": len(cfn), "foodTechniques": len(ft),
    "foodPairings": len(fp), "avoidPairings": len(avoid),
}
meta = data.get("meta", {})
for k, v in (meta.get("counts") or {}).items():
    if k in actual and actual[k] != v:
        errors.append(f"meta.counts.{k} says {v}, actual is {actual[k]}")
if meta.get("version") != meta.get("schemaVersion"):
    warnings.append(f"meta.version {meta.get('version')} differs from schemaVersion {meta.get('schemaVersion')}")

if path.resolve() == (ROOT / "data" / "seed-data.json").resolve() and app_copy.exists():
    if app_copy.read_bytes() != raw:
        errors.append("app/data/seed-data.json differs from data/seed-data.json")

print(f"Dataset: {path}")
print(f"Version: {meta.get('version')}")
print("Counts: " + ", ".join(f"{k} {v}" for k, v in actual.items()))
print("Falloff curves: " + ", ".join(f"{g} {p} {n}" for (g, p), n in sorted(curve_counts.items())))
# ---- v1.5 locale overlays ----
sys.path.insert(0, str(Path(__file__).resolve().parent))
import locale_checks as lc  # noqa: E402

baseline_data = None
if args.v15_baseline:
    bp = Path(args.baseline_file)
    if not bp.exists():
        errors.append(f"v15-baseline: baseline manifest not found at {bp}")
    else:
        try:
            baseline_data = json.loads(bp.read_text("utf-8"))
        except Exception as exc:
            errors.append(f"v15-baseline: cannot read {bp}: {exc}")

locales_dir = Path(args.locales_dir)
if locales_dir.exists():
    for loc in [x.strip() for x in args.locale.split(",") if x.strip()]:
        lerr, lwarn = [], []
        ui = lc.check_ui(locales_dir, loc, lerr, lwarn)
        ds = lc.check_data(locales_dir, loc, data, lerr)
        errors.extend(lerr)
        warnings.extend(lwarn)
        w1, ok = ds["w1"], ds["ok"]
        missing_w1 = [k for k in w1 if k not in ok]
        missing_ui = ui.get("missing", [])
        w2, ok2 = ds.get("w2", {}), ds.get("ok2", set())
        missing_w2 = [k for k in w2 if k not in ok2]
        if args.locales or args.strict_locales or args.v15_baseline:
            print(f"--- Locale {loc} (UI + Wave 1 + Wave 2 coverage) ---")
            if ui.get("absent") or ds.get("absent"):
                print(f"  files: ui/{loc}.json {'absent' if ui.get('absent') else 'present'}, "
                      f"data/{loc}.json {'absent' if ds.get('absent') else 'present'}")
            if ui.get("hasEn"):
                tot = ui["total"]; done = tot - len(missing_ui)
                print(f"  UI strings: {done}/{tot} ({(100*done/tot if tot else 100):.0f}%)")
            else:
                print("  UI strings: n/a (locales/ui/en.json not present yet)")
            groups = {}
            for k in w1:
                g = lc.coverage_group(k)
                t = groups.setdefault(g, [0, 0]); t[1] += 1
                if k in ok:
                    t[0] += 1
            for g, (d, t) in groups.items():
                print(f"  {g}: {d}/{t} ({100*d/t:.0f}%)")
            print(f"  Wave 1 data total: {len(ok)}/{len(w1)} ({100*len(ok)/len(w1):.1f}%)")
            g2 = {}
            for k in w2:
                t = g2.setdefault(lc.coverage_group(k), [0, 0]); t[1] += 1
                if k in ok2:
                    t[0] += 1
            for g, (d, t) in g2.items():
                print(f"  W2 {g}: {d}/{t} ({100*d/t:.0f}%)")
            print(f"  Wave 2 data total: {len(ok2)}/{len(w2)} ({(100*len(ok2)/len(w2) if w2 else 100):.1f}%)")
            print(f"  stale: {len(ds['stale']) + len(ui['stale'])}, invalid/unknown: {len(lerr) - len(ds['stale']) - len(ui['stale'])}")
            for k in missing_w1[:10]:
                print(f"  missing: {'.'.join(k)}")
            if len(missing_w1) > 10:
                print(f"  ... {len(missing_w1) - 10} more missing Wave 1 data keys")
            for k in missing_ui[:10]:
                print(f"  missing UI: {k}")
        if args.v15_baseline and baseline_data is not None:
            b_ui = set(baseline_data.get("uiKeys", []))
            b_w1 = {tuple(k) for k in baseline_data.get("wave1Keys", [])}
            b_w2 = {tuple(k) for k in baseline_data.get("wave2Keys", [])}
            if ui.get("absent") or ds.get("absent"):
                errors.append(f"v15-baseline: {loc} overlay file(s) missing")
            else:
                missing_ui_set = set(missing_ui)
                reg_ui = sorted(k for k in b_ui if k in missing_ui_set)
                reg_w1 = sorted(k for k in b_w1 if k not in ok)
                reg_w2 = sorted(k for k in b_w2 if k not in ok2)
                pending_ui = [k for k in missing_ui if k not in b_ui]
                pending_w1 = [k for k in missing_w1 if k not in b_w1]
                pending_w2 = [k for k in missing_w2 if k not in b_w2]
                b_ui_ok = len(b_ui) - len(reg_ui)
                b_w1_ok = len(b_w1) - len(reg_w1)
                b_w2_ok = len(b_w2) - len(reg_w2)
                reg_total = len(reg_ui) + len(reg_w1) + len(reg_w2)
                print(
                    f"  v1.5 baseline: UI {b_ui_ok}/{len(b_ui)}, "
                    f"W1 {b_w1_ok}/{len(b_w1)}, W2 {b_w2_ok}/{len(b_w2)} "
                    f"({reg_total} regressions)"
                )
                print(
                    f"  v2.0 pending localization: {len(pending_w1)} Wave 1, "
                    f"{len(pending_w2)} Wave 2, {len(pending_ui)} UI "
                    f"(clean English fallback until v2.0b)"
                )
                if reg_ui:
                    errors.append(
                        f"v15-baseline: {loc} regressed on {len(reg_ui)} baseline UI key(s): "
                        + ", ".join(reg_ui[:5])
                    )
                if reg_w1:
                    errors.append(
                        f"v15-baseline: {loc} regressed on {len(reg_w1)} baseline Wave 1 key(s): "
                        + ", ".join(".".join(k) for k in reg_w1[:5])
                    )
                if reg_w2:
                    errors.append(
                        f"v15-baseline: {loc} regressed on {len(reg_w2)} baseline Wave 2 key(s): "
                        + ", ".join(".".join(k) for k in reg_w2[:5])
                    )
        if args.strict_locales:
            if not ui.get("hasEn"):
                errors.append("strict-locales: locales/ui/en.json missing; UI coverage cannot be verified")
            if ui.get("absent") or ds.get("absent"):
                errors.append(f"strict-locales: {loc} overlay file(s) missing")
            if missing_w1:
                errors.append(f"strict-locales: {loc} missing {len(missing_w1)} Wave 1 data strings")
            if missing_w2:
                errors.append(f"strict-locales: {loc} missing {len(missing_w2)} Wave 2 data strings")
            if missing_ui:
                errors.append(f"strict-locales: {loc} missing {len(missing_ui)} UI strings")
elif args.locales or args.strict_locales:
    msg = f"locales dir {locales_dir} not found"
    (errors if args.strict_locales else warnings).append(msg)

for w in warnings:
    print(f"WARNING: {w}")
for e in errors:
    print(f"ERROR: {e}")
print(f"Result: {'PASS' if not errors else 'FAIL'} ({len(errors)} errors, {len(warnings)} warnings)")
sys.exit(1 if errors else 0)

