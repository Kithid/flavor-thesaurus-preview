import { RedirectStub } from "@/components/RedirectStub";
import { listTechniques } from "@/lib/queries";

export const dynamic = "force-static";

export function generateStaticParams() {
  return listTechniques().map((item) => ({ id: item.id }));
}

export default async function RedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RedirectStub to={`/en/techniques/${id}/`} />;
}
