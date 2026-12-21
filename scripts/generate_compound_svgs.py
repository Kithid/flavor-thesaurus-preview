#!/usr/bin/env python3
"""Generate PubChem 2D skeletal SVGs for Aroma Concordance compounds and register them in manifest.json.

Matches the exact editorial skeletal SVG specification from design/v14-build/mol.py:
  - 240x180 viewBox, transparent background
  - #2A211C carbon-framework ink, --ff-<family>-deep heteroatom accent
  - stroke-width="1.6", round caps/joins, DM Sans 500 heteroatom labels

Usage:
  # Dry-run: list compounds missing SVG or manifest registration (writes nothing)
  python3 /workspace/flavor-thesaurus/scripts/generate_compound_svgs.py --dry-run

  # Generate & register all missing compounds in seed-data.json
  python3 /workspace/flavor-thesaurus/scripts/generate_compound_svgs.py

  # Generate & register specific compound IDs
  python3 /workspace/flavor-thesaurus/scripts/generate_compound_svgs.py --ids 2-acetylpyrazine,furfural

  # Verify renderer output against existing SVGs via live PubChem 2D SDF (writes nothing)
  python3 /workspace/flavor-thesaurus/scripts/generate_compound_svgs.py --verify-sample vanillin,d-limonene,eugenol
"""
import argparse
import json
import math
import re
import sys
import time
import urllib.error
import urllib.request
from collections import deque
from pathlib import Path

ROOT = Path("/workspace/flavor-thesaurus")
DEFAULT_SEED = ROOT / "data" / "seed-data.json"
DEFAULT_DESIGN_SYSTEM = ROOT / "design" / "design-system.md"
DEFAULT_OUT_DIR = ROOT / "app" / "public" / "art" / "compounds"
DEFAULT_MANIFEST = ROOT / "app" / "public" / "art" / "manifest.json"
PUBCHEM_SDF_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/SDF?record_type=2d"
INK = "#2A211C"

FALLBACK_FAMILY_COLORS = {
    "citrus": "#6B5000",
    "sweet-caramel": "#7A3F12",
    "creamy-dairy": "#2E4A66",
    "nutty": "#634A1E",
    "roasted-toasty": "#5C3417",
    "woody-resinous": "#3F2A1E",
    "smoky-phenolic": "#3A363E",
    "sulfurous-allium": "#2C2E6B",
    "savory-umami": "#24504B",
    "green-vegetal": "#45540C",
    "earthy-musty": "#4A3E25",
    "herbal": "#2F5222",
    "floral": "#7A2E52",
    "fruity": "#5A2458",
    "spicy": "#8A2A18",
}


def load_family_colors(design_system_path: Path) -> dict[str, str]:
    colors = dict(FALLBACK_FAMILY_COLORS)
    if design_system_path.exists():
        text = design_system_path.read_text("utf-8")
        for fam, hx in re.findall(r"--ff-([a-z-]+?)-deep:s*(#[0-9A-Fa-f]{6})", text):
            colors[fam] = hx.upper()
    return colors


def resolve_compound_families(seed: dict) -> dict[str, str]:
    notes = {n["id"]: n for n in seed.get("flavorNotes", [])}

    def root(nid: str) -> str:
        cur = nid
        seen = set()
        while cur in notes and notes[cur].get("parentId") and cur not in seen:
            seen.add(cur)
            cur = notes[cur]["parentId"]
        return cur

    rank = {"primary": 0, "secondary": 1}
    fam: dict[str, str] = {}
    cfn = seed.get("relationships", {}).get("compoundFlavorNotes", [])
    for r in sorted(cfn, key=lambda r: rank.get(r.get("intensity"), 2)):
        cid = r.get("compoundId")
        nid = r.get("flavorNoteId")
        if cid and nid:
            fam.setdefault(cid, root(nid))
    return fam


def fetch_pubchem_sdf(cid: int, retries: int = 3, delay: float = 0.25) -> str:
    url = PUBCHEM_SDF_URL.format(cid=cid)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "AromaConcordance-SVG-Generator/2.0"},
    )
    last_err = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            if delay > 0:
                time.sleep(delay)
            return raw
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as exc:
            last_err = exc
            time.sleep(0.8 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch PubChem 2D SDF for CID {cid}: {last_err}")


def parse_sdf(sdf_text: str):
    lines = sdf_text.splitlines()
    if len(lines) < 5:
        raise ValueError("Invalid/truncated SDF payload")
    counts = lines[3]
    na, nb = int(counts[:3]), int(counts[3:6])
    atoms = [
        (
            float(line[:10]),
            float(line[10:20]),
            line[31:34].strip(),
            int((line[36:39].strip()) or 0),
        )
        for line in lines[4 : 4 + na]
    ]
    bonds = [
        (
            int(line[:3]) - 1,
            int(line[3:6]) - 1,
            int(line[6:9]),
            int((line[9:12].strip()) or 0),
        )
        for line in lines[4 + na : 4 + na + nb]
    ]
    chg: dict[int, int] = {}
    for line in lines[4 + na + nb :]:
        if line.startswith("M  CHG"):
            parts = line.split()[3:]
            for i in range(0, len(parts), 2):
                chg[int(parts[i]) - 1] = int(parts[i + 1])
    return atoms, bonds, chg


def _fmt(v: float) -> str:
    return ("%.1f" % v).rstrip("0").rstrip(".")


def render_skeletal_svg(sdf_text: str, accent: str) -> str:
    A, B, chg = parse_sdf(sdf_text)
    heavy = [i for i, a in enumerate(A) if a[2] != "H"]
    if not heavy:
        raise ValueError("SDF has no heavy atoms")
    hc = {i: 0 for i in heavy}
    nb: dict[int, list[int]] = {i: [] for i in heavy}
    bonds = []
    for a, b, o, s in B:
        if A[a][2] == "H" or A[b][2] == "H":
            h = b if A[a][2] == "H" else a
            if h in hc:
                hc[h] += 1
            continue
        bonds.append((a, b, o, s))
        nb[a].append(b)
        nb[b].append(a)

    xs = [A[i][0] for i in heavy]
    ys = [A[i][1] for i in heavy]
    W, H, P = 240, 180, 22
    bl = min(math.dist(A[a][:2], A[b][:2]) for a, b, _, _ in bonds) if bonds else 1.0
    if bl <= 0:
        bl = 1.0
    sc = min(
        30 / bl,
        (W - 2 * P) / max(max(xs) - min(xs), 0.01),
        (H - 2 * P) / max(max(ys) - min(ys), 0.01),
    )
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    pos = {i: (W / 2 + (A[i][0] - cx) * sc, H / 2 - (A[i][1] - cy) * sc) for i in heavy}

    lab: dict[int, str] = {}
    for i in heavy:
        el = A[i][2]
        if el == "C" and len(nb[i]) != 0:
            continue
        if el == "C":
            lab[i] = "CH4"
            continue
        h = hc[i]
        s = el + ("H" if h == 1 else f"H{h}" if h > 1 else "")
        c = chg.get(i, 0)
        if c:
            s += "+" if c > 0 else "\u2212"
        lab[i] = s

    fs = max(9, min(13, sc * 0.42))

    def ringcenter(a: int, b: int):
        q = deque([(a, [a])])
        seen = {a}
        while q:
            n, p = q.popleft()
            if len(p) > 7:
                break
            for m in nb[n]:
                if n == a and m == b:
                    continue
                if m == b and len(p) > 1:
                    pts = [pos[k] for k in p + [b]]
                    return (
                        sum(x for x, _ in pts) / len(pts),
                        sum(y for _, y in pts) / len(pts),
                    )
                if m not in seen:
                    seen.add(m)
                    q.append((m, p + [m]))
        return None

    ink: list[str] = []
    acc: list[str] = []
    polys: list[str] = []

    def sh(i: int, j: int):
        (x1, y1), (x2, y2) = pos[i], pos[j]
        L_ = math.dist((x1, y1), (x2, y2)) or 1.0
        ux, uy = (x2 - x1) / L_, (y2 - y1) / L_
        r1 = fs * 0.72 * (1 if i in lab else 0)
        r2 = fs * 0.72 * (1 if j in lab else 0)
        return x1 + ux * r1, y1 + uy * r1, x2 - ux * r2, y2 - uy * r2, ux, uy

    for a, b, o, s in bonds:
        x1, y1, x2, y2, ux, uy = sh(a, b)
        tgt = acc if (a in lab or b in lab) else ink
        nx, ny = -uy, ux
        if o == 1 and s in (1, 6):
            w = 3.2
            if s == 1:
                polys.append(
                    "M%s %sL%s %sL%s %sZ"
                    % tuple(map(_fmt, (x1, y1, x2 + nx * w, y2 + ny * w, x2 - nx * w, y2 - ny * w)))
                )
                continue
            for k in range(1, 6):
                t = k / 6
                ww = w * t
                px, py = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
                tgt.append(
                    "M%s %sL%s %s"
                    % tuple(map(_fmt, (px + nx * ww, py + ny * ww, px - nx * ww, py - ny * ww)))
                )
            continue
        tgt.append("M%s %sL%s %s" % tuple(map(_fmt, (x1, y1, x2, y2))))
        if o == 2:
            rc = ringcenter(a, b)
            off = 4
            if rc:
                mx, my = (x1 + x2) / 2, (y1 + y2) / 2
                sgn = 1 if (rc[0] - mx) * nx + (rc[1] - my) * ny > 0 else -1
                sx, sy = nx * off * sgn, ny * off * sgn
                tr = 0.15 * math.dist((x1, y1), (x2, y2))
                tgt.append(
                    "M%s %sL%s %s"
                    % tuple(map(_fmt, (x1 + sx + ux * tr, y1 + sy + uy * tr, x2 + sx - ux * tr, y2 + sy - uy * tr)))
                )
            else:
                tgt[-1] = "M%s %sL%s %sM%s %sL%s %s" % tuple(
                    map(_fmt, (x1 + nx * 2, y1 + ny * 2, x2 + nx * 2, y2 + ny * 2, x1 - nx * 2, y1 - ny * 2, x2 - nx * 2, y2 - ny * 2))
                )
        if o == 3:
            tgt.append(
                "M%s %sL%s %sM%s %sL%s %s"
                % tuple(
                    map(
                        _fmt,
                        (x1 + nx * 3.2, y1 + ny * 3.2, x2 + nx * 3.2, y2 + ny * 3.2, x1 - nx * 3.2, y1 - ny * 3.2, x2 - nx * 3.2, y2 - ny * 3.2),
                    )
                )
            )

    tl: list[str] = []
    for i, s in lab.items():
        x, y = pos[i]
        el = A[i][2]
        rest = s[len(el) :]
        dx = sum(pos[j][0] - x for j in nb[i])
        if not rest:
            tl.append('<text x="%s" y="%s">%s</text>' % (_fmt(x), _fmt(y + fs * 0.36), s))
        elif dx > 0.1 and rest[0] == "H":
            tl.append(
                '<text x="%s" y="%s" text-anchor="end">%s%s</text>'
                % (_fmt(x + fs * 0.36 * len(el)), _fmt(y + fs * 0.36), rest, el)
            )
        else:
            tl.append(
                '<text x="%s" y="%s" text-anchor="start">%s</text>'
                % (_fmt(x - fs * 0.36 * len(el)), _fmt(y + fs * 0.36), s)
            )
    txt = "".join(tl)
    out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'
    if ink:
        out += '<path stroke="%s" d="%s"/>' % (INK, "".join(ink))
    if acc:
        out += '<path stroke="%s" d="%s"/>' % (accent, "".join(acc))
    if polys:
        out += '<path fill="%s" d="%s"/>' % (INK, "".join(polys))
    if txt:
        out += (
            '<g fill="%s" font-family="DM Sans,sans-serif" font-size="%s" font-weight="500" text-anchor="middle">%s</g>'
            % (accent, _fmt(fs), txt)
        )
    return out + "</svg>"


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate PubChem 2D skeletal SVGs and register in art manifest.json.")
    ap.add_argument("--seed", default=str(DEFAULT_SEED), help="Path to seed-data.json")
    ap.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help="Directory for compound SVG files")
    ap.add_argument("--manifest", default=str(DEFAULT_MANIFEST), help="Path to app/public/art/manifest.json")
    ap.add_argument("--design-system", default=str(DEFAULT_DESIGN_SYSTEM), help="Path to design-system.md")
    ap.add_argument("--ids", default="", help="Comma-separated compound IDs to generate (default: auto-detect missing)")
    ap.add_argument("--dry-run", action="store_true", help="Report missing compounds without writing files")
    ap.add_argument("--verify-sample", default="", help="Comma-separated existing compound IDs to fetch & diff against disk (writes nothing)")
    args = ap.parse_args()

    seed_path = Path(args.seed)
    out_dir = Path(args.out_dir)
    manifest_path = Path(args.manifest)

    seed = json.loads(seed_path.read_text("utf-8"))
    manifest = json.loads(manifest_path.read_text("utf-8"))
    colors = load_family_colors(Path(args.design_system))
    families = resolve_compound_families(seed)
    compounds_by_id = {c["id"]: c for c in seed.get("compounds", [])}

    if args.verify_sample:
        sample_ids = [x.strip() for x in args.verify_sample.split(",") if x.strip()]
        mismatches = 0
        for cid_slug in sample_ids:
            c = compounds_by_id.get(cid_slug)
            if not c:
                print(f"ERROR: unknown compound id {cid_slug}")
                return 1
            pcid = c.get("pubchemCid")
            fam = families.get(cid_slug, "spicy")
            accent = colors.get(fam, colors["spicy"])
            sdf = fetch_pubchem_sdf(int(pcid))
            rendered = render_skeletal_svg(sdf, accent)
            disk_path = out_dir / f"{cid_slug}.svg"
            disk = disk_path.read_text("utf-8").strip() if disk_path.exists() else ""
            exact = rendered == disk
            print(f"VERIFY {cid_slug} (CID {pcid}, {fam} {accent}): {'EXACT MATCH' if exact else 'DIFF'} ({len(rendered.encode())} B vs {len(disk.encode())} B)")
            if not exact:
                mismatches += 1
        return 0 if mismatches == 0 else 1

    manifest_compounds = manifest.setdefault("compounds", {})
    if args.ids:
        target_ids = [x.strip() for x in args.ids.split(",") if x.strip()]
        unknown = [x for x in target_ids if x not in compounds_by_id]
        if unknown:
            print(f"ERROR: unknown compound id(s) in {seed_path}: {unknown}")
            return 1
    else:
        target_ids = [
            c["id"]
            for c in seed.get("compounds", [])
            if not (out_dir / f"{c['id']}.svg").exists() or c["id"] not in manifest_compounds
        ]

    print(f"Compounds in seed: {len(compounds_by_id)}, registered in manifest: {len(manifest_compounds)}, targets: {len(target_ids)}")
    if not target_ids:
        print("All compounds already have SVGs and manifest entries. Nothing to do.")
        return 0

    if args.dry_run:
        for cid_slug in target_ids:
            c = compounds_by_id[cid_slug]
            fam = families.get(cid_slug, "spicy")
            has_svg = (out_dir / f"{cid_slug}.svg").exists()
            has_man = cid_slug in manifest_compounds
            print(f"  [dry-run] {cid_slug}: CID={c.get('pubchemCid')} family={fam} ({colors.get(fam, colors['spicy'])}) svg={'yes' if has_svg else 'MISSING'} manifest={'yes' if has_man else 'MISSING'}")
        return 0

    out_dir.mkdir(parents=True, exist_ok=True)
    generated = 0
    for cid_slug in target_ids:
        c = compounds_by_id[cid_slug]
        pcid = c.get("pubchemCid")
        if not pcid:
            print(f"ERROR: {cid_slug} has no pubchemCid")
            return 1
        fam = families.get(cid_slug, "spicy")
        accent = colors.get(fam, colors["spicy"])
        sdf = fetch_pubchem_sdf(int(pcid))
        svg = render_skeletal_svg(sdf, accent)
        svg_path = out_dir / f"{cid_slug}.svg"
        svg_path.write_text(svg, "utf-8")
        nbytes = len(svg.encode("utf-8"))
        manifest_compounds[cid_slug] = {
            "path": f"compounds/{cid_slug}.svg",
            "bytes": nbytes,
            "pubchemCid": int(pcid),
            "accentFamily": fam,
        }
        generated += 1
        print(f"  [ok] {cid_slug} (CID {pcid}, {fam} {accent}): {nbytes} B -> {svg_path.name}")

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(f"Done: generated & registered {generated} compound SVG(s). Total in manifest: {len(manifest_compounds)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

