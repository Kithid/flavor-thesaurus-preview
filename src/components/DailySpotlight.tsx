import Link from "next/link";
import { Formula } from "@/components/Formula";
import { SpotlightDaySync } from "@/components/SpotlightDaySync";
import { FAMILIES, type FamilyId } from "@/lib/families";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n";
import { localizeCompound, localizeFood, localizedPairingRationale, localizedPairingType, t } from "@/lib/localeOverlay";
import type { featuredStories } from "@/lib/queries";
import { SPOTLIGHT_PER_DAY, spotlightInlineScript } from "@/lib/spotlightRotation";

type Story = ReturnType<typeof featuredStories>[number];

function Illo({ src, name, size, className }: { src: string | null | undefined; name: string; size: number; className: string }) {
  if (!src) return null;
  return <img className={className} src={src} alt={`Botanical illustration of ${name}`} width={size} height={size} loading="lazy" decoding="async" />;
}

export function DailySpotlight({
  stories,
  locale = DEFAULT_LOCALE,
}: {
  stories: Story[];
  locale?: Locale;
}) {
  const sets: Story[][] = [];
  for (let i = 0; i + SPOTLIGHT_PER_DAY <= stories.length; i += SPOTLIGHT_PER_DAY) sets.push(stories.slice(i, i + SPOTLIGHT_PER_DAY));
  if (!sets.length) return null;
  const n = sets.length;
  const css =
    `.spot-day{display:none}html:not([data-spotlight]) .spot-day[data-spot-set="0"]{display:block}` +
    sets.map((_, k) => `html[data-spotlight="${k}"] .spot-day[data-spot-set="${k}"]`).join(",") +
    `{display:block}`;

  return (
    <section className="section">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <script dangerouslySetInnerHTML={{ __html: spotlightInlineScript(n) }} />
      <SpotlightDaySync sets={n} />
      <div className="editorial">
        <p className="kicker">{t(locale, "spotlight.kicker", undefined, "Featured flavor spotlight")}</p>
        {sets.map((set, k) => {
          const [rawLead, ...rawRest] = set;
          const leadA = localizeFood(rawLead.foodA, locale);
          const leadB = localizeFood(rawLead.foodB, locale);
          return (
            <div className="spot-day" data-spot-set={k} key={k}>
              <h2>
                {leadA.name} &amp; {leadB.name}
              </h2>
              <div className="grid-2" style={{ marginTop: 24 }}>
                <article className="card spot-lead-card">
                  <div
                    className="card-bar"
                    style={{
                      background: `linear-gradient(90deg, ${FAMILIES[(rawLead.familyA ?? "fruity") as FamilyId].primary}, ${FAMILIES[(rawLead.familyB ?? "herbal") as FamilyId].primary})`,
                    }}
                  />
                  <div className="spot-illos spot-illos-lead">
                    <Illo className="spot-illo" src={rawLead.artA?.src} name={leadA.name} size={132} />
                    <span className="spot-amp" aria-hidden="true">&amp;</span>
                    <Illo className="spot-illo" src={rawLead.artB?.src} name={leadB.name} size={132} />
                  </div>
                  <p className="kicker">{t(locale, "pairing.typeSuffix", { type: localizedPairingType(rawLead.pairing.pairingType, locale) })}</p>
                  <h3 style={{ fontSize: 32, margin: "8px 0" }}>
                    <Link href={localePath(locale, `/foods/${leadA.id}`)}>{leadA.name}</Link>
                    {" & "}
                    <Link href={localePath(locale, `/foods/${leadB.id}`)}>{leadB.name}</Link>
                  </h3>
                  <p className="dek" style={{ fontSize: 20 }}>
                    {localizedPairingRationale(rawLead.pairing.foodAId, rawLead.pairing.foodBId, rawLead.pairing.rationale, locale)}
                  </p>
                  {rawLead.shared.length > 0 ? (
                    <>
                      <p className="data" style={{ fontSize: 40, margin: "16px 0 8px" }}>
                        {rawLead.shared.length}
                      </p>
                      <p style={{ color: "var(--ink-3)", marginTop: 0 }}>{t(locale, "spotlight.sharedMolecules")}</p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {rawLead.shared.map((rawCompound) => {
                          if (!rawCompound) return null;
                          const compound = localizeCompound(rawCompound, locale);
                          return (
                            <Link key={compound.id} href={localePath(locale, `/compounds/${compound.id}`)} className="chip chip-mono">
                              {compound.name} <Formula value={compound.formula} />
                            </Link>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                  <p className="spot-lead-links">
                    <Link href={localePath(locale, `/foods/${leadA.id}`)}>{t(locale, "spotlight.readEntry", { name: leadA.name })}</Link>
                    {" · "}
                    <Link href={localePath(locale, `/explore/compare?kind=food&ids=${leadA.id},${leadB.id}`)}>{t(locale, "spotlight.compareLink")}</Link>
                    {" · "}
                    <Link href={localePath(locale, `/explore/wheel?kind=food&id=${leadA.id}`)}>{t(locale, "food.flavorWheelBtn")}</Link>
                  </p>
                </article>
                <div style={{ display: "grid", gap: 16 }}>
                  {rawRest.map((story) => {
                    const sA = localizeFood(story.foodA, locale);
                    const sB = localizeFood(story.foodB, locale);
                    return (
                      <article className="card" key={`${sA.id}-${sB.id}`}>
                        <div className="spot-illos spot-illos-side">
                          <Illo className="spot-thumb" src={story.artA?.thumbSrc} name={sA.name} size={72} />
                          <Illo className="spot-thumb" src={story.artB?.thumbSrc} name={sB.name} size={72} />
                        </div>
                        <p className="kicker">{localizedPairingType(story.pairing.pairingType, locale)}</p>
                        <h3 style={{ fontSize: 24, margin: "6px 0" }}>
                          {sA.name} &amp; {sB.name}
                        </h3>
                        <p style={{ color: "var(--ink-2)" }}>{localizedPairingRationale(story.pairing.foodAId, story.pairing.foodBId, story.pairing.rationale, locale)}</p>
                        <Link href={localePath(locale, `/explore/compare?kind=food&ids=${sA.id},${sB.id}`)}>{t(locale, "spotlight.explorePairing")}</Link>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
