import { RedirectStub } from "@/components/RedirectStub";
import { listNotes } from "@/lib/queries";

export const dynamic = "force-static";

export function generateStaticParams() {
  return listNotes().map((item) => ({ id: item.id }));
}

export default async function RedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RedirectStub to={`/en/notes/${id}/`} />;
}
