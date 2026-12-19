import { Suspense } from "react";
import { NetworkExplorer } from "@/components/viz/NetworkExplorer";

export const metadata = { title: "Network graph" };

export default function NetworkPage() {
  return (
    <Suspense fallback={<div className="editorial section">Loading network graph…</div>}>
      <NetworkExplorer />
    </Suspense>
  );
}
