import Link from "next/link";
import { AssetPicture } from "@/components/AssetPicture";

export default function NotFound() {
  return (
    <div className="editorial empty">
      <AssetPicture name="spot-aroma-botanicals" alt="Orange blossom, basil, cinnamon and peppercorns" />
      <p className="kicker">Not in the thesaurus</p>
      <h1 className="page-title">This page has no aroma yet.</h1>
      <p>
        <Link href="/">Return to the front page</Link> or <Link href="/search">search the catalog</Link>.
      </p>
    </div>
  );
}
