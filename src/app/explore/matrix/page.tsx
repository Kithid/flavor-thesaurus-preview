import { Suspense } from "react";
import { MatrixExplorer } from "@/components/viz/MatrixExplorer";

export const metadata = { title: "Pairing matrix" };

export default function MatrixPage() {
  return (
    <Suspense fallback={<div className="editorial section">Loading pairing matrix…</div>}>
      <MatrixExplorer />
    </Suspense>
  );
}
