// Keys match seed-data.json flavorNotes[level=1].id; labels match .name exactly.
// Single source of truth for all 15 root flavor families (design-system.md v1.1).

export const FAMILIES = {
  citrus: {
    id: "citrus",
    name: "Citrus",
    primary: "#E0B12E",
    tint: "#FBF1D3",
    deep: "#6B5000",
    shape: "circle",
  },
  "sweet-caramel": {
    id: "sweet-caramel",
    name: "Sweet & Caramel",
    primary: "#DB8A4E",
    tint: "#F9E8DA",
    deep: "#7A3F12",
    shape: "pentagon",
  },
  "creamy-dairy": {
    id: "creamy-dairy",
    name: "Creamy & Dairy",
    primary: "#9DB4CC",
    tint: "#E8EEF5",
    deep: "#2E4A66",
    shape: "drop",
  },
  nutty: {
    id: "nutty",
    name: "Nutty",
    primary: "#C2A06B",
    tint: "#F5EDDF",
    deep: "#634A1E",
    shape: "ring",
  },
  "roasted-toasty": {
    id: "roasted-toasty",
    name: "Roasted & Toasty",
    primary: "#A0643A",
    tint: "#F2E4D8",
    deep: "#5C3417",
    shape: "square",
  },
  "woody-resinous": {
    id: "woody-resinous",
    name: "Woody & Resinous",
    primary: "#6B4E3D",
    tint: "#ECE3DC",
    deep: "#3F2A1E",
    shape: "cross",
  },
  "smoky-phenolic": {
    id: "smoky-phenolic",
    name: "Smoky & Phenolic",
    primary: "#6F6A73",
    tint: "#E8E6EA",
    deep: "#3A363E",
    shape: "hexagon",
  },
  "sulfurous-allium": {
    id: "sulfurous-allium",
    name: "Sulfurous & Allium",
    primary: "#5C5FA8",
    tint: "#E5E5F4",
    deep: "#2C2E6B",
    shape: "octagon",
  },
  "savory-umami": {
    id: "savory-umami",
    name: "Savory & Umami",
    primary: "#4F7F7A",
    tint: "#DFECEA",
    deep: "#24504B",
    shape: "square-dot",
  },
  "green-vegetal": {
    id: "green-vegetal",
    name: "Green & Vegetal",
    primary: "#A3B83C",
    tint: "#F0F3D6",
    deep: "#45540C",
    shape: "leaf",
  },
  "earthy-musty": {
    id: "earthy-musty",
    name: "Earthy & Musty",
    primary: "#8A7752",
    tint: "#EEE8DC",
    deep: "#4A3E25",
    shape: "circle-dot",
  },
  herbal: {
    id: "herbal",
    name: "Herbal",
    primary: "#6E9A5B",
    tint: "#E6EFDF",
    deep: "#2F5222",
    shape: "triangle",
  },
  floral: {
    id: "floral",
    name: "Floral",
    primary: "#C97A9E",
    tint: "#F7E6EE",
    deep: "#7A2E52",
    shape: "diamond",
  },
  fruity: {
    id: "fruity",
    name: "Fruity",
    primary: "#8E4A8C",
    tint: "#F0E3EF",
    deep: "#5A2458",
    shape: "inv-triangle",
  },
  spicy: {
    id: "spicy",
    name: "Spicy",
    primary: "#C2452D",
    tint: "#F7E0DA",
    deep: "#8A2A18",
    shape: "star",
  },
} as const;

export type FamilyId = keyof typeof FAMILIES;
export type FamilyShape = (typeof FAMILIES)[FamilyId]["shape"];

export const WHEEL_ORDER: FamilyId[] = [
  "citrus",
  "sweet-caramel",
  "creamy-dairy",
  "nutty",
  "roasted-toasty",
  "woody-resinous",
  "smoky-phenolic",
  "sulfurous-allium",
  "savory-umami",
  "green-vegetal",
  "earthy-musty",
  "herbal",
  "floral",
  "fruity",
  "spicy",
];

export const AFFINITY_RAMP = [
  "#F4EFE6",
  "#F3DDB0",
  "#E8B86A",
  "#D98E45",
  "#B5532F",
  "#7E3420",
  "#3D211A",
] as const;

export const RAMP_TEXT = [
  "#2A211C",
  "#2A211C",
  "#2A211C",
  "#2A211C",
  "#FFFFFF",
  "#FFFFFF",
  "#FFFFFF",
] as const;

export const SERIES = {
  a: "#B5532F",
  b: "#24504B",
  c: "#8E4A8C",
  d: "#D99A2B",
} as const;

export const SERIES_DASH = ["", "6 3", "2 3", "8 3 2 3"] as const;

export function isFamilyId(id: string | null | undefined): id is FamilyId {
  return !!id && id in FAMILIES;
}

export function familyOf(id: string | null | undefined) {
  return isFamilyId(id) ? FAMILIES[id] : null;
}

export function rampStep(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  const t = Math.min(1, value / max);
  return Math.min(6, Math.max(0, Math.round(t * 6)));
}
