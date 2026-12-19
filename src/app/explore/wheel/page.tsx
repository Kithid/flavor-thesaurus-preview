import { Suspense } from "react";
import { WheelExplorer } from "@/components/viz/WheelExplorer";

export const metadata = { title: "Flavor wheel" };

export default function WheelPage() {
  return (
    <Suspense fallback={<div className="editorial section">Loading flavor wheel…</div>}>
      <WheelExplorer />
    </Suspense>
  );
}
