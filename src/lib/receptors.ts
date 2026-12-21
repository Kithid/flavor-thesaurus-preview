import type {
  Compound,
  CompoundReceptorTarget,
  Food,
  FoodCompound,
  OralRegion,
  ReceptorId,
  ReceptorPathway,
} from "./types";

export type ReceptorMeta = {
  id: ReceptorId;
  symbol: string;
  shortSymbol: string;
  sensation: string;
  pathway: ReceptorPathway;
  color: string;
  tint: string;
  defaultRegions: OralRegion[];
  mechanism: string;
};

export type OralRegionMeta = {
  id: OralRegion;
  label: string;
  shortLabel: string;
  innervation: string;
  description: string;
};

export const ORAL_REGION_META: Record<OralRegion, OralRegionMeta> = {
  fungiform: {
    id: "fungiform",
    label: "Fungiform papillae",
    shortLabel: "Fungiform",
    innervation: "CN VII (chorda tympani)",
    description:
      "Mushroom-shaped papillae across the anterior two-thirds and tip containing taste buds responsive to all five basic tastes.",
  },
  foliate: {
    id: "foliate",
    label: "Foliate papillae",
    shortLabel: "Foliate",
    innervation: "CN VII & CN IX",
    description:
      "Parallel lateral mucosal folds densely packed with taste buds for all five basic tastes, prominently bathed during chewing.",
  },
  circumvallate: {
    id: "circumvallate",
    label: "Circumvallate papillae",
    shortLabel: "Circumvallate",
    innervation: "CN IX (glossopharyngeal)",
    description:
      "Posterior V-shaped row of large dome papillae with the highest taste-bud density, especially rich in TAS2R bitter and umami expression.",
  },
  "trigeminal-mucosa": {
    id: "trigeminal-mucosa",
    label: "Trigeminal mucosa & filiform surface",
    shortLabel: "Trigeminal mucosa",
    innervation: "CN V (trigeminal nerve)",
    description:
      "Filiform papillae lack taste buds and provide texture, while free trigeminal nerve endings mediate heat, cooling, sharp pungency, and tannic friction.",
  },
  "soft-palate": {
    id: "soft-palate",
    label: "Soft palate & retronasal arch",
    shortLabel: "Soft palate · OR",
    innervation: "CN VII (greater petrosal) & CN I (olfactory)",
    description:
      "Bears taste buds for all five basic tastes and forms the nasopharyngeal gateway where volatile aromas ascend to olfactory receptors (OR).",
  },
};

export const RECEPTOR_META: Record<ReceptorId, ReceptorMeta> = {
  "T1R2/T1R3": {
    id: "T1R2/T1R3",
    symbol: "TAS1R2/TAS1R3",
    shortSymbol: "T1R2/T1R3",
    sensation: "Sweet",
    pathway: "gustatory",
    color: "#DB8A4E",
    tint: "#F9E8DA",
    defaultRegions: ["fungiform", "foliate", "circumvallate", "soft-palate"],
    mechanism:
      "Heterodimeric GPCR on Type II taste cells detecting sugars, sweet amino acids, and sweet-tasting compounds across all taste-bud regions.",
  },
  "T1R1/T1R3": {
    id: "T1R1/T1R3",
    symbol: "TAS1R1/TAS1R3",
    shortSymbol: "T1R1/T1R3",
    sensation: "Umami",
    pathway: "gustatory",
    color: "#4F7F7A",
    tint: "#DFECEA",
    defaultRegions: ["fungiform", "foliate", "circumvallate", "soft-palate"],
    mechanism:
      "Heterodimeric GPCR (with mGluR1/mGluR4) detecting L-glutamate and L-theanine, strongly potentiated by 5'-ribonucleotides (IMP, GMP).",
  },
  OTOP1: {
    id: "OTOP1",
    symbol: "OTOP1",
    shortSymbol: "OTOP1",
    sensation: "Sour",
    pathway: "gustatory",
    color: "#C49516",
    tint: "#FBF1D3",
    defaultRegions: ["foliate", "fungiform", "circumvallate", "soft-palate"],
    mechanism:
      "Proton-selective ion channel on Type III taste receptor cells gated by organic and mineral acids (H+).",
  },
  ENaC: {
    id: "ENaC",
    symbol: "ENaC",
    shortSymbol: "ENaC",
    sensation: "Salty",
    pathway: "gustatory",
    color: "#577894",
    tint: "#E8EEF5",
    defaultRegions: ["fungiform", "foliate", "circumvallate", "soft-palate"],
    mechanism:
      "Epithelial sodium channel mediating low-concentration Na+ salt perception across anterior and lateral taste buds.",
  },
  TAS2R: {
    id: "TAS2R",
    symbol: "TAS2R",
    shortSymbol: "TAS2R",
    sensation: "Bitter",
    pathway: "gustatory",
    color: "#6B4E3D",
    tint: "#ECE3DC",
    defaultRegions: ["circumvallate", "foliate", "fungiform", "soft-palate"],
    mechanism:
      "Family of ~25 human bitter GPCRs on Type II taste cells detecting alkaloids, hop isohumulones, and polyphenols.",
  },
  TRPV1: {
    id: "TRPV1",
    symbol: "TRPV1",
    shortSymbol: "TRPV1",
    sensation: "Pungent heat",
    pathway: "chemesthetic",
    color: "#C2452D",
    tint: "#F7E0DA",
    defaultRegions: ["trigeminal-mucosa"],
    mechanism:
      "Vanilloid cation channel on trigeminal nociceptors activated by capsaicin, piperine, gingerols, and potentiated by ethanol.",
  },
  TRPM8: {
    id: "TRPM8",
    symbol: "TRPM8",
    shortSymbol: "TRPM8",
    sensation: "Cooling",
    pathway: "chemesthetic",
    color: "#3B7A8C",
    tint: "#E2EFF3",
    defaultRegions: ["trigeminal-mucosa"],
    mechanism:
      "Cold- and menthol-sensitive cation channel on trigeminal fibers producing a crisp cooling sensation without lowering temperature.",
  },
  TRPA1: {
    id: "TRPA1",
    symbol: "TRPA1",
    shortSymbol: "TRPA1",
    sensation: "Sharp pungency",
    pathway: "chemesthetic",
    color: "#A67608",
    tint: "#F8EED3",
    defaultRegions: ["trigeminal-mucosa"],
    mechanism:
      "Electrophile-sensitive trigeminal channel activated by mustard oil (allyl isothiocyanate), allicin, cinnamaldehyde, and volatile acids.",
  },
  TRPV3: {
    id: "TRPV3",
    symbol: "TRPV3",
    shortSymbol: "TRPV3",
    sensation: "Warm herbal",
    pathway: "chemesthetic",
    color: "#A0643A",
    tint: "#F2E4D8",
    defaultRegions: ["trigeminal-mucosa"],
    mechanism:
      "Warmth-sensitive TRP channel in oral epithelium activated by oregano carvacrol, thyme thymol, and clove eugenol.",
  },
  "PRP-Astringency": {
    id: "PRP-Astringency",
    symbol: "PRP-Astringency",
    shortSymbol: "PRP Grip",
    sensation: "Astringency",
    pathway: "astringency",
    color: "#7B4B6A",
    tint: "#EFE3EC",
    defaultRegions: ["trigeminal-mucosa"],
    mechanism:
      "Salivary proline-rich protein precipitation and mucin cross-linking by tannins/catechins, sensed tactilely as dry grip rather than a basic taste.",
  },
  OR: {
    id: "OR",
    symbol: "OR",
    shortSymbol: "OR",
    sensation: "Retronasal aroma",
    pathway: "olfactory",
    color: "#5A4E45",
    tint: "#EFE8DC",
    defaultRegions: ["soft-palate"],
    mechanism:
      "~400 human olfactory GPCRs in the nasal olfactory epithelium reached via retronasal airflow through the soft palate during chewing and exhalation.",
  },
};

export type CompoundAttribution = {
  compoundId: string;
  compoundName: string;
  prominence: "primary" | "secondary" | "trace";
  potency: "primary" | "secondary" | "trace";
  subtypes?: string[];
  sensation?: string;
  note?: string;
  source?: string;
};

export type ReceptorActivation = {
  receptor: ReceptorId;
  pathway: ReceptorPathway;
  score: number; // 0-100
  sensation: string;
  primaryRegions: OralRegion[];
  subtypes: string[];
  compounds: CompoundAttribution[];
  implicitNote?: string;
  implicitNoteKey?: string;
  source?: string;
};

export type RetronasalCompoundSummary = {
  id: string;
  name: string;
  prominence: "primary" | "secondary" | "trace";
};

export type TrigeminalReceptorId = "TRPV1" | "TRPM8" | "TRPA1" | "TRPV3" | "PRP-Astringency";

export type ReceptorActivationProfile = {
  entityName: string;
  mode: "entry" | "compound";
  isPureOlfactory: boolean;
  activations: ReceptorActivation[];
  regions: Record<OralRegion, number>;
  dominantTrigeminal: TrigeminalReceptorId | null;
  retronasalCompounds: RetronasalCompoundSummary[];
  totalLinkedCompounds: number;
  olfactoryNote?: string;
  olfactoryNoteKey?: string;
  olfactorySource?: string;
};

const RECEPTOR_ALIASES: Record<string, ReceptorId> = {
  "T1R2/T1R3": "T1R2/T1R3",
  "TAS1R2/TAS1R3": "T1R2/T1R3",
  "T1R1/T1R3": "T1R1/T1R3",
  "TAS1R1/TAS1R3": "T1R1/T1R3",
  OTOP1: "OTOP1",
  ENaC: "ENaC",
  TAS2R: "TAS2R",
  TRPV1: "TRPV1",
  TRPM8: "TRPM8",
  TRPA1: "TRPA1",
  TRPV3: "TRPV3",
  "PRP-Astringency": "PRP-Astringency",
  OR: "OR",
};

export function normalizeReceptorId(raw: string): ReceptorId | null {
  return RECEPTOR_ALIASES[raw] ?? null;
}

const PROMINENCE_WEIGHT: Record<"primary" | "secondary" | "trace", number> = {
  primary: 1.0,
  secondary: 0.55,
  trace: 0.25,
};

const POTENCY_WEIGHT: Record<"primary" | "secondary" | "trace", number> = {
  primary: 1.0,
  secondary: 0.6,
  trace: 0.3,
};

const COMPOUND_POTENCY_SCORE: Record<"primary" | "secondary" | "trace", number> = {
  primary: 92,
  secondary: 62,
  trace: 34,
};

const GUSTATORY_IDS: ReceptorId[] = ["T1R2/T1R3", "OTOP1", "ENaC", "TAS2R", "T1R1/T1R3"];
const TRIGEMINAL_IDS: TrigeminalReceptorId[] = ["TRPV1", "TRPM8", "TRPA1", "TRPV3", "PRP-Astringency"];
const HOT_SHARP_IDS: TrigeminalReceptorId[] = ["TRPV1", "TRPA1", "TRPV3"];

function clampScore(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, Math.round(v)));
}

function isAlcoholicBeverage(food: Food): boolean {
  const cat = (food.category || "").toLowerCase();
  const sub = (food.subcategory || "").toLowerCase();
  if (cat === "wine" || cat === "beer" || cat === "spirits & liqueurs") return true;
  if (
    sub === "spirits" ||
    sub === "wines" ||
    sub === "beers" ||
    sub === "bitters & extracts" ||
    sub.includes("wine") ||
    sub.includes("beer") ||
    sub.includes("spirit") ||
    sub.includes("liqueur") ||
    sub.includes("ale") ||
    sub.includes("lager")
  ) {
    return true;
  }
  return false;
}

function sanitizeTargets(targets?: CompoundReceptorTarget[]): CompoundReceptorTarget[] {
  if (!Array.isArray(targets)) return [];
  const out: CompoundReceptorTarget[] = [];
  for (const t of targets) {
    if (!t || typeof t !== "object") continue;
    const norm = normalizeReceptorId(String(t.receptor));
    if (!norm) continue;
    out.push({
      ...t,
      receptor: norm,
      pathway: t.pathway || RECEPTOR_META[norm].pathway,
      primaryRegions: Array.isArray(t.primaryRegions) ? t.primaryRegions : RECEPTOR_META[norm].defaultRegions,
    });
  }
  return out;
}

export type LinkedFoodCompound = FoodCompound & { compound?: Compound | null };

export function computeFoodReceptorProfile(
  food: Food,
  linkedCompounds: LinkedFoodCompound[],
): ReceptorActivationProfile {
  const bt = food.basicTastes ?? { sweet: 0, sour: 0, salty: 0, bitter: 0, umami: 0, pungent: 0 };

  const scores: Record<ReceptorId, number> = {
    "T1R2/T1R3": clampScore(bt.sweet ?? 0),
    OTOP1: clampScore(bt.sour ?? 0),
    ENaC: clampScore(bt.salty ?? 0),
    TAS2R: clampScore(bt.bitter ?? 0),
    "T1R1/T1R3": clampScore(bt.umami ?? 0),
    TRPV1: 0,
    TRPM8: 0,
    TRPA1: 0,
    TRPV3: 0,
    "PRP-Astringency": 0,
    OR: 0,
  };

  const attributions: Record<ReceptorId, CompoundAttribution[]> = {
    "T1R2/T1R3": [],
    OTOP1: [],
    ENaC: [],
    TAS2R: [],
    "T1R1/T1R3": [],
    TRPV1: [],
    TRPM8: [],
    TRPA1: [],
    TRPV3: [],
    "PRP-Astringency": [],
    OR: [],
  };

  const subtypesMap: Record<ReceptorId, Set<string>> = {
    "T1R2/T1R3": new Set(),
    OTOP1: new Set(),
    ENaC: new Set(),
    TAS2R: new Set(),
    "T1R1/T1R3": new Set(),
    TRPV1: new Set(),
    TRPM8: new Set(),
    TRPA1: new Set(),
    TRPV3: new Set(),
    "PRP-Astringency": new Set(),
    OR: new Set(),
  };

  const implicitNotes: Partial<Record<ReceptorId, string>> = {};
  const implicitNoteKeys: Partial<Record<ReceptorId, string>> = {};
  const implicitSources: Partial<Record<ReceptorId, string>> = {};

  const retronasalCompounds: RetronasalCompoundSummary[] = [];

  for (const link of linkedCompounds) {
    const c = link.compound;
    if (!c) continue;
    const targets = sanitizeTargets(c.receptors);
    const directTargets = targets.filter((t) => t.pathway !== "olfactory" && t.receptor !== "OR");

    if (directTargets.length === 0) {
      retronasalCompounds.push({
        id: c.id,
        name: c.name,
        prominence: link.prominence,
      });
      continue;
    }

    const promW = PROMINENCE_WEIGHT[link.prominence] ?? 0.55;
    for (const target of directTargets) {
      const potW = POTENCY_WEIGHT[target.potency] ?? 0.6;
      const contrib = Math.round(promW * potW * 85);
      const r = target.receptor;

      if (GUSTATORY_IDS.includes(r)) {
        scores[r] = Math.min(100, Math.max(scores[r], Math.round(contrib * 0.7)));
      } else {
        scores[r] = Math.min(100, Math.max(scores[r], contrib));
      }

      attributions[r].push({
        compoundId: c.id,
        compoundName: c.name,
        prominence: link.prominence,
        potency: target.potency,
        subtypes: target.subtypes,
        sensation: target.sensation,
        note: target.note,
        source: target.source,
      });

      if (Array.isArray(target.subtypes)) {
        for (const st of target.subtypes) subtypesMap[r].add(st);
      }
    }
  }

  // Step 3: Disambiguate basicTastes.pungent into chemesthetic channels
  const pungent = clampScore(bt.pungent ?? 0);
  if (scores.TRPM8 > 0) {
    // Cooling protection: TRPM8 is never reduced by low basicTastes.pungent
    scores.TRPM8 = Math.max(scores.TRPM8, Math.round(pungent * 0.6));
  }

  const matchedHotSharp = HOT_SHARP_IDS.filter((id) => scores[id] > 0);
  if (matchedHotSharp.length > 0 && pungent > 0) {
    for (const id of matchedHotSharp) {
      scores[id] = Math.min(100, Math.round(0.55 * pungent + 0.45 * scores[id]));
    }
  } else if (pungent > 0 && scores.TRPM8 === 0) {
    if (isAlcoholicBeverage(food)) {
      scores.TRPV1 = clampScore(pungent * 0.85);
      implicitNotes.TRPV1 = "Ethanol matrix sensitizes and activates TRPV1 (Trevisani et al., 2002).";
      implicitNoteKeys.TRPV1 = "receptor.implicit.trpv1Alcohol";
      implicitSources.TRPV1 = "Trevisani et al. (2002), Nat Neurosci 5(6):546–551 (PMID: 11992116)";
    } else {
      scores.TRPA1 = clampScore(pungent * 0.7);
      implicitNotes.TRPA1 = "Trigeminal pungency and sharp mucosal bite from volatile irritants.";
      implicitNoteKeys.TRPA1 = "receptor.implicit.trpa1Pungent";
    }
  }

  // Step 4: Optional curated receptorOverrides
  if (food.receptorOverrides && typeof food.receptorOverrides === "object") {
    for (const [rawKey, val] of Object.entries(food.receptorOverrides)) {
      const norm = normalizeReceptorId(rawKey);
      if (norm && typeof val === "number" && Number.isFinite(val)) {
        scores[norm] = clampScore(val);
      }
    }
  }

  // Step 5: Build sorted activations list (non-zero direct oral receptors)
  const directOrder: ReceptorId[] = [
    "T1R2/T1R3",
    "OTOP1",
    "ENaC",
    "TAS2R",
    "T1R1/T1R3",
    "TRPV1",
    "TRPM8",
    "TRPA1",
    "TRPV3",
    "PRP-Astringency",
  ];

  const activations: ReceptorActivation[] = directOrder
    .filter((id) => scores[id] > 0)
    .map((id) => {
      const meta = RECEPTOR_META[id];
      const comps = attributions[id].sort((a, b) => {
        const pw = (PROMINENCE_WEIGHT[b.prominence] ?? 0) - (PROMINENCE_WEIGHT[a.prominence] ?? 0);
        if (pw !== 0) return pw;
        return (POTENCY_WEIGHT[b.potency] ?? 0) - (POTENCY_WEIGHT[a.potency] ?? 0);
      });
      return {
        receptor: id,
        pathway: meta.pathway,
        score: scores[id],
        sensation: meta.sensation,
        primaryRegions: meta.defaultRegions,
        subtypes: Array.from(subtypesMap[id]),
        compounds: comps,
        implicitNote: comps.length === 0 ? implicitNotes[id] : undefined,
        implicitNoteKey: comps.length === 0 ? implicitNoteKeys[id] : undefined,
        source: comps.find((c) => c.source)?.source ?? implicitSources[id],
      };
    })
    .sort((a, b) => b.score - a.score);

  // Step 6: Compute honest anatomical region intensities (0-100)
  const gScores = [scores["T1R2/T1R3"], scores.OTOP1, scores.ENaC, scores.TAS2R, scores["T1R1/T1R3"]];
  const maxG = Math.max(...gScores, 0);
  const meanG = gScores.reduce((acc, v) => acc + v, 0) / gScores.length;

  const fungiform = clampScore(maxG * 0.85 + meanG * 0.15);
  const foliate = clampScore(
    Math.max(maxG * 0.75 + meanG * 0.15, Math.max(scores.OTOP1, scores["T1R1/T1R3"]) * 0.9 + meanG * 0.1),
  );
  const circumvallate = clampScore(
    Math.max(maxG * 0.72 + meanG * 0.15, Math.max(scores.TAS2R, scores["T1R1/T1R3"]) * 0.92 + meanG * 0.08),
  );

  let dominantTrigeminal: TrigeminalReceptorId | null = null;
  let trigeminalScore = 0;
  for (const tid of TRIGEMINAL_IDS) {
    if (scores[tid] > trigeminalScore) {
      trigeminalScore = scores[tid];
      dominantTrigeminal = tid;
    }
  }

  const totalLinked = linkedCompounds.filter((l) => Boolean(l.compound)).length;
  const retroFrac = totalLinked > 0 ? retronasalCompounds.length / totalLinked : 0;
  const softPalateFromRetro = retronasalCompounds.length > 0 ? Math.round(35 + retroFrac * 55) : 0;
  const softPalate = clampScore(Math.max(softPalateFromRetro, Math.round(maxG * 0.45)));

  return {
    entityName: food.name,
    mode: "entry",
    isPureOlfactory: activations.length === 0 && retronasalCompounds.length > 0,
    activations,
    regions: {
      fungiform,
      foliate,
      circumvallate,
      "trigeminal-mucosa": clampScore(trigeminalScore),
      "soft-palate": softPalate,
    },
    dominantTrigeminal: trigeminalScore > 15 ? dominantTrigeminal : null,
    retronasalCompounds,
    totalLinkedCompounds: totalLinked,
  };
}

export function computeCompoundReceptorProfile(compound: Compound): ReceptorActivationProfile {
  const targets = sanitizeTargets(compound.receptors);
  const directTargets = targets.filter((t) => t.pathway !== "olfactory" && t.receptor !== "OR");
  const olfactoryTarget = targets.find((t) => t.pathway === "olfactory" || t.receptor === "OR");

  if (directTargets.length === 0) {
    const defaultNote =
      olfactoryTarget?.note ||
      "Volatile aroma molecule perceived via retronasal airflow ascending through the soft palate to olfactory receptors (OR), rather than tongue taste buds.";
    const defaultSource =
      olfactoryTarget?.source || "Shepherd (2006), Nature 444(7117):316–321 (PMID: 17108956)";

    return {
      entityName: compound.name,
      mode: "compound",
      isPureOlfactory: true,
      activations: [
        {
          receptor: "OR",
          pathway: "olfactory",
          score: 90,
          sensation: olfactoryTarget?.sensation || "Retronasal aroma",
          primaryRegions: ["soft-palate"],
          subtypes: olfactoryTarget?.subtypes ?? [],
          compounds: [],
          implicitNote: defaultNote,
          implicitNoteKey: olfactoryTarget?.note ? undefined : "receptor.implicit.pureOlfactory",
          source: defaultSource,
        },
      ],
      regions: {
        fungiform: 0,
        foliate: 0,
        circumvallate: 0,
        "trigeminal-mucosa": 0,
        "soft-palate": 92,
      },
      dominantTrigeminal: null,
      retronasalCompounds: [],
      totalLinkedCompounds: 0,
      olfactoryNote: defaultNote,
      olfactoryNoteKey: olfactoryTarget?.note ? undefined : "receptor.implicit.pureOlfactory",
      olfactorySource: defaultSource,
    };
  }

  const regions: Record<OralRegion, number> = {
    fungiform: 0,
    foliate: 0,
    circumvallate: 0,
    "trigeminal-mucosa": 0,
    "soft-palate": 0,
  };

  let dominantTrigeminal: TrigeminalReceptorId | null = null;
  let maxTrigeminal = 0;

  const activations: ReceptorActivation[] = directTargets
    .map((target) => {
      const meta = RECEPTOR_META[target.receptor];
      const score = COMPOUND_POTENCY_SCORE[target.potency] ?? 62;
      const primaryRegions = target.primaryRegions.length > 0 ? target.primaryRegions : meta.defaultRegions;

      if (meta.pathway === "gustatory") {
        // All 5 basic tastes are detected across all taste-bud regions; emphasize primaryRegions gently
        for (const r of ["fungiform", "foliate", "circumvallate", "soft-palate"] as OralRegion[]) {
          const boost = primaryRegions.includes(r) ? score : Math.round(score * 0.65);
          regions[r] = Math.max(regions[r], boost);
        }
      } else {
        for (const r of primaryRegions) {
          regions[r] = Math.max(regions[r], score);
        }
      }

      if (TRIGEMINAL_IDS.includes(target.receptor as TrigeminalReceptorId) && score > maxTrigeminal) {
        maxTrigeminal = score;
        dominantTrigeminal = target.receptor as TrigeminalReceptorId;
      }

      return {
        receptor: target.receptor,
        pathway: meta.pathway,
        score,
        sensation: target.sensation || meta.sensation,
        primaryRegions,
        subtypes: target.subtypes ?? [],
        compounds: [],
        implicitNote: target.note,
        source: target.source,
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    entityName: compound.name,
    mode: "compound",
    isPureOlfactory: false,
    activations,
    regions,
    dominantTrigeminal: maxTrigeminal > 15 ? dominantTrigeminal : null,
    retronasalCompounds: [],
    totalLinkedCompounds: 0,
  };
}
