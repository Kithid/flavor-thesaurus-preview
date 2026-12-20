import Link from "next/link";
import { Formula } from "@/components/Formula";
import { SpotlightDaySync } from "@/components/SpotlightDaySync";
import { FAMILIES, type FamilyId } from "@/lib/families";
import type { featuredStories } from "@/lib/queries";
import { SPOTLIGHT_PER_DAY, spotlightInlineScript } from "@/lib/spotlightRotation";

type Story = ReturnType<typeof featuredStories>[number];

function Illo({ src, name, size, className }: { src: string | null | undefined; name: string; size: number; className: string }) {
  if (!src) return null;
  return <img className={className} src={src} alt={`Botanical illustration of ${name}`} width={size} height={size} loading="lazy" decoding="async" />;
}

export function DailySpotlight({ stories }: { stories: Story[] }) {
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
        <p className="kicker">Featured flavor spotlight</p>
        {sets.map((set, k) => {
          const [lead, ...rest] = set;
          return (
            <div className="spot-day" data-spot-set={k} key={k}>
              <h2>
                {lead.foodA.name} & {lead.foodB.name}
              </h2>
              <div className="grid-2" style={{ marginTop: 24 }}>
                <article className="card spot-lead-card">
                  <div
                    className="card-bar"
                    style={{
                      background: `linear-gradient(90deg, ${FAMILIES[(lead.familyA ?? "fruity") as FamilyId].primary}, ${FAMILIES[(lead.familyB ?? "herbal") as FamilyId].primary})`,
                    }}
                  />
                  <div className="spot-illos spot-illos-lead">
                    <Illo className="spot-illo" src={lead.artA?.src} name={lead.foodA.name} size={132} />
                    <span className="spot-amp" aria-hidden="true">&</span>
                    <Illo className="spot-illo" src={lead.artB?.src} name={lead.foodB.name} size={132} />
                  </div>
                  <p className="kicker">{lead.pairing.pairingType} pairing</p>
                  <h3 style={{ fontSize: 32, margin: "8px 0" }}>
                    <Link href={`/foods/${lead.foodA.id}`}>{lead.foodA.name}</Link>
                    {" & "}
                    <Link href={`/foods/${lead.foodB.id}`}>{lead.foodB.name}</Link>
                  </h3>
                  <p className="dek" style={{ fontSize: 20 }}>
                    {lead.pairing.rationale}
                  </p>
                  {lead.shared.length > 0 ? (
                    <>
                      <p className="data" style={{ fontSize: 40, margin: "16px 0 8px" }}>
                        {lead.shared.length}
                      </p>
                      <p style={{ color: "var(--ink-3)", marginTop: 0 }}>shared aroma compounds</p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {lead.shared.map((compound) =>
                          compound ? (
                            <Link key={compound.id} href={`/compounds/${compound.id}`} className="chip chip-mono">
                              {compound.name} <Formula value={compound.formula} />
                            </Link>
                          ) : null,
                        )}
                      </div>
                    </>
                  ) : null}
                  <p className="spot-lead-links">
                    <Link href={`/foods/${lead.foodA.id}`}>Open {lead.foodA.name}</Link>
                    {" · "}
                    <Link href={`/explore/compare?kind=food&ids=${lead.foodA.id},${lead.foodB.id}`}>Compare side by side</Link>
                    {" · "}
                    <Link href={`/explore/wheel?kind=food&id=${lead.foodA.id}`}>See the flavor wheel</Link>
                  </p>
                </article>
                <div style={{ display: "grid", gap: 16 }}>
                  {rest.map((story) => (
                    <article className="card" key={`${story.foodA.id}-${story.foodB.id}`}>
                      <div className="spot-illos spot-illos-side">
                        <Illo className="spot-thumb" src={story.artA?.thumbSrc} name={story.foodA.name} size={72} />
                        <Illo className="spot-thumb" src={story.artB?.thumbSrc} name={story.foodB.name} size={72} />
                      </div>
                      <p className="kicker">{story.pairing.pairingType}</p>
                      <h3 style={{ fontSize: 24, margin: "6px 0" }}>
                        {story.foodA.name} & {story.foodB.name}
                      </h3>
                      <p style={{ color: "var(--ink-2)" }}>{story.pairing.rationale}</p>
                      <Link href={`/explore/compare?kind=food&ids=${story.foodA.id},${story.foodB.id}`}>Read the pairing →</Link>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
