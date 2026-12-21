import type { Metadata } from "next";
import Link from "next/link";
import { AssetPicture } from "@/components/AssetPicture";
import { SearchBar } from "@/components/SearchBar";
import { FamilyStrip } from "@/components/FamilyStrip";
import { DailySpotlight } from "@/components/DailySpotlight";
import { buildHreflangAlternates, localePath, localeStaticParams, normalizeLocale } from "@/lib/i18n";
import { t } from "@/lib/localeOverlay";
import { familyBrowse, featuredStories, getCounts, listFoods } from "@/lib/queries";

export const dynamic = "force-static";

export function generateStaticParams() {
  return localeStaticParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const locale = normalizeLocale(lang);
  return {
    alternates: buildHreflangAlternates(locale, "/"),
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const locale = normalizeLocale(lang);
  const stories = featuredStories();
  const families = familyBrowse();
  const c = getCounts();
  const categoryCount = new Set(listFoods().map((f) => f.category)).size;

  const explorers = [
    {
      href: localePath(locale, "/explore/network"),
      kicker: t(locale, "home.view1Kicker"),
      title: t(locale, "home.view1Title"),
      dek: t(locale, "home.view1Dek"),
    },
    {
      href: localePath(locale, "/explore/wheel"),
      kicker: t(locale, "home.view2Kicker"),
      title: t(locale, "home.view2Title"),
      dek: t(locale, "home.view2Dek"),
    },
    {
      href: localePath(locale, "/explore/matrix"),
      kicker: t(locale, "home.view3Kicker"),
      title: t(locale, "home.view3Title"),
      dek: t(locale, "home.view3Dek"),
    },
    {
      href: localePath(locale, "/explore/compare"),
      kicker: t(locale, "home.view4Kicker"),
      title: t(locale, "home.view4Title"),
      dek: t(locale, "home.view4Dek"),
    },
  ];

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
          <p className="kicker">{t(locale, "brand.kicker")}</p>
          <h1>
            {t(locale, "home.heroTitleBefore")} <em>{t(locale, "home.heroTitleEm")}</em>
            {(() => {
              const after = t(locale, "home.heroTitleAfter");
              return /^[\s,.;:!?]/.test(after) ? after : ` ${after}`;
            })()}
          </h1>
          <p className="dek">{t(locale, "home.heroDek")}</p>
          <div style={{ marginTop: 28 }}>
            <SearchBar />
          </div>
        </div>
      </section>

      <DailySpotlight stories={stories} locale={locale} />

      <section className="section">
        <div className="editorial">
          <p className="kicker">{t(locale, "home.explorersKicker")}</p>
          <h2>{t(locale, "home.explorersHeading")}</h2>
          <div className="grid-4" style={{ marginTop: 24 }}>
            {explorers.map((item) => (
              <Link key={item.href} href={item.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <p className="kicker">{item.kicker}</p>
                <h3 style={{ fontSize: 24, margin: "8px 0" }}>{item.title}</h3>
                <p style={{ color: "var(--ink-2)" }}>{item.dek}</p>
              </Link>
            ))}
          </div>
          <div className="grid-4" style={{ marginTop: 24 }}>
            <Link href={localePath(locale, "/foods")} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.foods}</p>
              <h3 style={{ margin: "4px 0" }}>{t(locale, "nav.foods")}</h3>
              <p style={{ color: "var(--ink-3)" }}>{t(locale, "home.catalogFoodsDesc", { count: categoryCount })}</p>
            </Link>
            <Link href={localePath(locale, "/compounds")} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.compounds}</p>
              <h3 style={{ margin: "4px 0" }}>{t(locale, "nav.compounds")}</h3>
              <p style={{ color: "var(--ink-3)" }}>{t(locale, "home.catalogCompoundsDesc")}</p>
            </Link>
            <Link href={localePath(locale, "/notes")} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.notes}</p>
              <h3 style={{ margin: "4px 0" }}>{t(locale, "nav.notes")}</h3>
              <p style={{ color: "var(--ink-3)" }}>{t(locale, "home.catalogNotesDesc")}</p>
            </Link>
            <Link href={localePath(locale, "/techniques")} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <p className="data" style={{ fontSize: 32 }}>{c.techniques}</p>
              <h3 style={{ margin: "4px 0" }}>{t(locale, "nav.techniques")}</h3>
              <p style={{ color: "var(--ink-3)" }}>{t(locale, "home.catalogTechniquesDesc")}</p>
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="editorial">
          <p className="kicker">{t(locale, "home.familiesKicker")}</p>
          <h2>{t(locale, "home.familiesHeading")}</h2>
          <div style={{ marginTop: 20 }}>
            <FamilyStrip families={families} locale={locale} />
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
            <p className="kicker">{t(locale, "home.scienceKicker")}</p>
            <h2>{t(locale, "home.scienceHeading")}</h2>
            <p>{t(locale, "home.scienceP1")}</p>
            <blockquote className="pull dek">{t(locale, "home.scienceQuote")}</blockquote>
            <p>{t(locale, "home.scienceP2", { count: c.compounds })}</p>
            <p>
              <Link href={localePath(locale, "/compounds/linalool")}>{t(locale, "home.scienceCta")}</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
