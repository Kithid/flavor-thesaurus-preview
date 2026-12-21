import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Aroma Concordance",
  robots: { index: false, follow: true },
};

export default function RedirectLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
