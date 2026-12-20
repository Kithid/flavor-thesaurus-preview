import type { Metadata } from "next";
import type { CSSProperties } from "react";
import "./globals.css";
import { Masthead } from "@/components/Masthead";
import { Footer } from "@/components/Footer";
import { listFoods } from "@/lib/queries";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: {
    default: "Aroma Concordance",
    template: "%s · Aroma Concordance",
  },
  description:
    "A field guide to flavor: foods, aroma compounds, sensory notes, and culinary techniques, with traceable sources.",
  icons: {
    icon: [
      { url: `${BASE_PATH}/favicon.ico`, sizes: "any" },
      { url: `${BASE_PATH}/favicon.svg`, type: "image/svg+xml" },
    ],
    apple: [
      { url: `${BASE_PATH}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" },
    ],
  },
};
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
const PAPER_TEXTURE = IS_STATIC
  ? `url("${BASE_PATH}/assets/texture-warm-paper.webp") repeat`
  : `url("${BASE_PATH}/assets/texture-warm-paper.webp") repeat, url("${BASE_PATH}/assets/texture-warm-paper.png") repeat`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,50;1,9..144,300..700,50&family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body style={{ "--paper-texture": PAPER_TEXTURE } as CSSProperties}>
        <div className="site-shell">
          <Masthead foodCount={listFoods().length} />
          <main style={{ flex: 1 }}>{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
