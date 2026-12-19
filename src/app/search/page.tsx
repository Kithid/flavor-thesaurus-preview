import { Suspense } from "react";
import { SearchPageClient } from "@/components/SearchPageClient";

export const metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="editorial section">Loading search…</div>}>
      <SearchPageClient />
    </Suspense>
  );
}
