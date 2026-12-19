// EU 14 allergens — Regulation (EU) No 1169/2011, Annex II.
export const EU_ALLERGENS = [
  { id: "gluten", label: "Cereals containing gluten" },
  { id: "crustaceans", label: "Crustaceans" },
  { id: "eggs", label: "Eggs" },
  { id: "fish", label: "Fish" },
  { id: "peanuts", label: "Peanuts" },
  { id: "soybeans", label: "Soybeans" },
  { id: "milk", label: "Milk" },
  { id: "nuts", label: "Tree nuts" },
  { id: "celery", label: "Celery" },
  { id: "mustard", label: "Mustard" },
  { id: "sesame", label: "Sesame" },
  { id: "sulphites", label: "Sulphites" },
  { id: "lupin", label: "Lupin" },
  { id: "molluscs", label: "Molluscs" },
] as const;

export type EuAllergenId = (typeof EU_ALLERGENS)[number]["id"];

export const EU_ALLERGEN_SOURCE = "EU 14 allergens (Reg. (EU) No 1169/2011, Annex II)";

const LABELS: Record<string, string> = Object.fromEntries(EU_ALLERGENS.map((a) => [a.id, a.label]));

/** Map any legacy or variant allergen string to an EU 14 id (or the cleaned string if unknown). */
export function normalizeAllergen(raw: string): string {
  const low = String(raw).toLowerCase().trim().replace(/[_\s]+/g, "-");
  if (!low) return low;
  if (LABELS[low]) return low;
  if (/peanut|groundnut/.test(low)) return "peanuts";
  if (/crustacean|shrimp|prawn|crab|lobster|langoustine|crayfish/.test(low)) return "crustaceans";
  if (/mollus|oyster|scallop|mussel|clam|squid|octopus|cuttlefish|snail|whelk/.test(low)) return "molluscs";
  if (/shellfish/.test(low)) return "crustaceans"; // legacy US "shellfish" meant crustacean shellfish
  if (/gluten|wheat|rye|barley|oat|spelt|kamut|khorasan|cereal/.test(low)) return "gluten";
  if (/dairy|milk|lactose/.test(low)) return "milk";
  if (/egg/.test(low)) return "eggs";
  if (/fish/.test(low)) return "fish";
  if (/soy/.test(low)) return "soybeans";
  if (/sesame/.test(low)) return "sesame";
  if (/sulph|sulfi|sulfur|so2/.test(low)) return "sulphites";
  if (/lupin/.test(low)) return "lupin";
  if (/celer/.test(low)) return "celery";
  if (/mustard/.test(low)) return "mustard";
  if (/tree|nut|almond|hazel|walnut|cashew|pecan|pistachio|macadamia/.test(low)) return "nuts";
  return low;
}

export function allergenLabel(raw: string): string {
  const id = normalizeAllergen(raw);
  return LABELS[id] ?? id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Normalize + dedupe, ordered as in Annex II. */
export function normalizeAllergenList(list: string[] | undefined | null): string[] {
  const set = new Set((list ?? []).filter(Boolean).map(normalizeAllergen));
  const order: string[] = EU_ALLERGENS.map((a) => a.id);
  const rank = (x: string) => (order.includes(x) ? order.indexOf(x) : 99);
  return [...set].sort((a, b) => rank(a) - rank(b));
}
