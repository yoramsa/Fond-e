import { redirect } from "next/navigation";

export default async function InformationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/cabinet/dossiers/${id}/analyse`);
}
