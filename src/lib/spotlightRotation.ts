// Daily "Featured flavor spotlight" rotation.
// Every pairing here has an existing individual illustration for both foods in public/art/foods/.
// Order was chosen so that no food appears twice within any two consecutive days
// (a cyclic window of 6 entries = 2 days x 3 pairings), including the wrap-around.
// Each day shows 3 consecutive entries: day k uses entries 3k, 3k+1, 3k+2 (one 19-day cycle).
export const SPOTLIGHT_ROTATION: ReadonlyArray<readonly [string, string]> = [
  ["strawberry", "sweet-basil"],
  ["dark-chocolate", "roasted-coffee"],
  ["yuzu", "salmon"],
  ["bourbon", "lemon"],
  ["cabernet-sauvignon", "roasted-beef"],
  ["dry-irish-stout", "oyster"],
  ["tomato", "parmigiano-reggiano"],
  ["ceremonial-matcha", "dark-chocolate"],
  ["london-dry-gin", "yuzu"],
  ["vanilla-bean", "roasted-coffee"],
  ["salmon", "lemon"],
  ["dry-irish-stout", "roasted-beef"],
  ["cabernet-sauvignon", "parmigiano-reggiano"],
  ["dark-chocolate", "bourbon"],
  ["yuzu", "chili-pepper"],
  ["cinnamon", "roasted-coffee"],
  ["oyster", "lemon"],
  ["roasted-beef", "blue-cheese"],
  ["london-dry-gin", "salmon"],
  ["cabernet-sauvignon", "dark-chocolate"],
  ["yuzu", "soy-sauce"],
  ["dry-irish-stout", "roasted-coffee"],
  ["green-tea", "lemon"],
  ["ceremonial-matcha", "strawberry"],
  ["brut-champagne", "oyster"],
  ["dark-chocolate", "chili-pepper"],
  ["vanilla-bean", "bourbon"],
  ["roasted-beef", "roasted-coffee"],
  ["green-tea", "yuzu"],
  ["london-dry-gin", "lemon"],
  ["shiitake-mushroom", "soy-sauce"],
  ["dry-irish-stout", "dark-chocolate"],
  ["tomato", "sweet-basil"],
  ["hazelnut", "roasted-coffee"],
  ["yuzu", "oyster"],
  ["saffron", "lemon"],
  ["cabernet-sauvignon", "rosemary"],
  ["strawberry", "dark-chocolate"],
  ["brut-champagne", "parmigiano-reggiano"],
  ["cinnamon", "vanilla-bean"],
  ["ceremonial-matcha", "yuzu"],
  ["salmon", "miso"],
  ["tomato", "garlic"],
  ["dark-chocolate", "hazelnut"],
  ["blue-cheese", "honey"],
  ["west-coast-ipa", "chili-pepper"],
  ["bourbon", "peach"],
  ["green-tea", "ginger"],
  ["shiitake-mushroom", "garlic"],
  ["dark-chocolate", "mint"],
  ["saffron", "honey"],
  ["west-coast-ipa", "rosemary"],
  ["apple", "cinnamon"],
  ["black-pepper", "parmigiano-reggiano"],
  ["shiitake-mushroom", "ginger"],
  ["soy-sauce", "kimchi"],
  ["almond", "honey"],
];

export const SPOTLIGHT_PER_DAY = 3;
export const SPOTLIGHT_TIME_ZONE = "Europe/Stockholm";
// Calendar date (Europe/Stockholm) that shows day set 0 (Strawberry & Sweet Basil as the main feature).
export const SPOTLIGHT_ANCHOR_DATE = "2026-12-20";

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export const SPOTLIGHT_ANCHOR_DAY = dayNumber(SPOTLIGHT_ANCHOR_DATE);

/** Day-set index for a YYYY-MM-DD calendar date. */
export function spotlightSetForDate(isoDate: string, sets: number): number {
  const diff = dayNumber(isoDate) - SPOTLIGHT_ANCHOR_DAY;
  return ((diff % sets) + sets) % sets;
}

/** Today's date in Europe/Stockholm, or a valid ?spotlightDate=YYYY-MM-DD test override from the URL. */
export function spotlightDateFor(search: string, now: Date = new Date()): string {
  const q = new URLSearchParams(search).get("spotlightDate");
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q) && !Number.isNaN(Date.parse(q))) return q;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SPOTLIGHT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Inline script run before the spotlight is painted, so the first paint already shows today's set. */
export function spotlightInlineScript(sets: number): string {
  return `(function(){try{var s=location.search,q=new URLSearchParams(s).get("spotlightDate"),d;if(q&&/^\\d{4}-\\d{2}-\\d{2}$/.test(q)&&!isNaN(Date.parse(q)))d=q;else d=new Intl.DateTimeFormat("en-CA",{timeZone:"${SPOTLIGHT_TIME_ZONE}",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());var p=d.split("-"),n=Math.floor(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5)-${SPOTLIGHT_ANCHOR_DAY},k=((n%${sets})+${sets})%${sets};document.documentElement.setAttribute("data-spotlight",String(k));}catch(e){}})();`;
}
