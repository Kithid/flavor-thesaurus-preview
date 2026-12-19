import Link from "next/link";
import { AssetPicture } from "@/components/AssetPicture";
import { SearchBar } from "@/components/SearchBar";
import { FamilyGlyph } from "@/components/FamilyGlyph";
import { Formula } from "@/components/Formula";
import { familyBrowse, featuredStories, getCounts } from "@/lib/queries";
import { FAMILIES, type FamilyId } from "@/lib/families";

export const dynamic = "force-dynamic";

const EXPLORERS = [
  {
    href: "/explore/network",
    kicker: "View 1",
    title: "Network graph",
    dek: "Walk foods, molecules, notes, and techniques as a living map.",
  },
  {
    href: "/explore/wheel",
    kicker: "View 2",
    title: "Flavor wheel",
    dek: "Read a 15-family sensory signature and the compounds behind it.",
  },
  {
    href: "/explore/matrix",
    kicker: "View 3",
    title: "Pairing matrix",
    dek: "Compare shared-compound overlap across a culinary palette.",
  },
  {
    href: "/explore/compare",
    kicker: "View 4",
    title: "Side-by-side",
    dek: "Place two to four foods or molecules in the same light.",
  },
];

export default function HomePage() {
  const stories = featuredStories();
  const families = familyBrowse();
  const c = getCounts();
  const lead = stories[0];

  return (
    <>
      <section className="hero">
        <AssetPicture
          className="hero-illo-mobile"
          name="hero-botanical-culinary"
          alt="Watercolor still life of lemon, rosemary, star anise, vanilla, figs, saffron and cardamom"
        />
        <AssetPicture className="hero-illo" name="hero-botanical-culinary" alt="" />
        <div className="hero-copy">
          <p className="kicker">A field guide to flavor</p>
          <h1>
            What tastes good <em>together</em>, and why.
          </h1>
          <p className="dek">
            Trace the molecules that perfume a strawberry, the roast that builds a crust, and the pairings that
            chefs already trust.
          </p>
          <div style={{ marginTop: 28 }}>
            <SearchBar />
          </div>
        </div>
      </section>

      {lead ? (
        <section className="section">
          <div className="editorial">
            <p className="kicker">Featured flavor spotlight</p>
            <h2>{lead.foodA.name} & {lead.foodB.name}</h2>
            <div className="grid-2" style={{ marginTop: 24 }}>
              <article className="card">
                <div
                  className="card-bar"
                  style={{
                    background: `linear-gradient(90deg, ${FAMILIES[(lead.familyA ?? "fruity") as FamilyId].primary}, ${FAMILIES[(lead.familyB ?? "herbal") as FamilyId].primary})`,
                  }}
                />
                <p className="kicker">{lead.pairing.pairingType} pairing</p>
                <h3 style={{ fontSize: 32, margin: "8px 0" }}>
                  <Link href={`/foods/${lead.foodA.id}`}>{lead.foodA.name}</Link>
                  {" & "}
                  <Link href={`/foods/${lead.foodB.id}`}>{lead.foodB.name}</Link>
                </h3>
                <p className="dek" style={{ fontSize: 20 }}>
                  {lead.pairing.rationale}
                </p>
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
                <p style={{ marginTop: 20 }}>
                  <Link href={`/foods/${lead.foodA.id}`}>Open {lead.foodA.name}</Link>
                  {" · "}
                  <Link href={`/explore/compare?kind=food&ids=${lead.foodA.id},${lead.foodB.id}`}>Compare side by side</Link>
                  {" · "}
                  <Link href={`/explore/wheel?kind=food&id=${lead.foodA.id}`}>See the flavor wheel</Link>
                </p>
              </article>
              <div style={{ display: "grid", gap: 16 }}>
                {stories.slice(1).map((story) => (
                  <article className="card" key={`${story.foodA.id}-${story.foodB.id}`}>
                    <p className="kicker">{story.pairing.pairingType}</p>
                    <h3 style={{ fontSize: 24, margin: "6px 0" }}>
                      {story.foodA.name} & {story.foodB.name}
                    </h3>
                    <p style={{ color: "var(--ink-2)" }}>{story.pairing.rationale}</p>
                    <Link href={`/foods/${story.foodA.id}`}>Read the pairing →</Link>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="editorial">
          <p className="kicker">Four ways in</p>
          <h2>Interactive explorers</h2>
          <div className="grid-4" style={{ marginTop: 24 }}>
            {EXPLORERS.map((item) => (
              <Link key={item.href} href={item.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <p className="kicker">{item.kicker}</p>
                <h3 style={{ fontSize: 24, margin: "8px 0" }}>{item.title}</h3>
                <p style={{ color: "var(--ink-2)" }}>{item.dek}</p>
              </Link>
            ))}
          </div>
          <div className="grid-4" style={{ marginTop: 24 }}>
            <Link href="/foods" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.foods}</p>
              <h3 style={{ margin: "4px 0" }}>Foods</h3>
              <p style={{ color: "var(--ink-3)" }}>Twelve culinary categories</p>
            </Link>
            <Link href="/compounds" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.compounds}</p>
              <h3 style={{ margin: "4px 0" }}>Compounds</h3>
              <p style={{ color: "var(--ink-3)" }}>PubChem-verified identifiers</p>
            </Link>
            <Link href="/notes" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.notes}</p>
              <h3 style={{ margin: "4px 0" }}>Flavor notes</h3>
              <p style={{ color: "var(--ink-3)" }}>15 families, 46 sub-notes</p>
            </Link>
            <Link href="/techniques" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.techniques}</p>
              <h3 style={{ margin: "4px 0" }}>Techniques</h3>
              <p style={{ color: "var(--ink-3)" }}>Heat, ferment, extract, age</p>
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="editorial">
          <p className="kicker">Fifteen root families</p>
          <h2>Browse by flavor</h2>
          <div className="family-strip" style={{ marginTop: 24 }}>
            {families.map((family) => (
              <Link
                key={family.id}
                href={`/notes/${family.id}`}
                className="family-tile"
                style={{ background: family.tint, color: family.deep }}
              >
                <FamilyGlyph familyId={family.id} size={22} title={family.name} />
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 20 }}>{family.name}</div>
                  <div style={{ fontSize: 12.5 }}>{family.foodCount} foods</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="editorial science">
          <AssetPicture
            className="illo"
            name="spot-aroma-botanicals"
            alt="Orange blossom, basil, cinnamon and peppercorns"
          />
          <div>
            <p className="kicker">Science & method</p>
            <h2>Shared molecules are a lens, not a law.</h2>
            <p>
              Harmonic pairings share volatile compounds — strawberry with basil, black pepper with Syrah, coffee
              with seared beef. Contrasting pairings set fat against acid, or sweet against heat. Bridge pairings
              carry a flavor from one register into another.
            </p>
            <blockquote className="pull dek">
              Western kitchens often favor shared-compound harmony; many East Asian kitchens prize contrast.
              This thesaurus records all three.
            </blockquote>
            <p>
              All 70 aroma compounds were checked against the NCBI PubChem PUG REST API for CID, molecular
              formula, and CAS number. Prominence is a culinary-chemistry signal, not a parts-per-million
              measurement: a molecule must still clear its odor threshold in the food.
            </p>
            <p>
              <Link href="/compounds/linalool">See a verified compound record →</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
