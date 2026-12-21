"use client";

import Link from "next/link";
import { AssetPicture } from "@/components/AssetPicture";
import { useLocaleHref, useT } from "@/components/LocaleContext";

export default function NotFound() {
  const t = useT();
  const lhref = useLocaleHref();
  return (
    <div className="editorial empty">
      <AssetPicture name="spot-aroma-botanicals" alt="Orange blossom, basil, cinnamon and peppercorns" />
      <p className="kicker">{t("notFound.kicker")}</p>
      <h1 className="page-title">{t("notFound.heading")}</h1>
      <p>
        <Link href={lhref("/")}>{t("notFound.returnHome")}</Link> {t("notFound.or")}{" "}
        <Link href={lhref("/search")}>{t("notFound.searchCatalog")}</Link>.
      </p>
    </div>
  );
}
