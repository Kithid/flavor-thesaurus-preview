import { Suspense } from "react";
import { CompareExplorer } from "@/components/viz/CompareExplorer";

export const metadata = { title: "Compare" };

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="editorial section">Loading comparison…</div>}>
      <CompareExplorer />
    </Suspense>
  );
}
