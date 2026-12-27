import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { FormulaireFiche } from "@/components/cabinet/formulaire";
import { requireCabinetMember } from "@/lib/auth/guards";
import { lireClient } from "@/lib/repertoire";

export const metadata: Metadata = { title: "Modifier un client" };

export default async function ModifierClientPage({ params }: { params: Promise<{ id: string }> }) {
  const fiche = await lireClient(await requireCabinetMember(), (await params).id);
  if (!fiche) notFound();
  return <FormulaireFiche genre="client" fiche={fiche} retour={`/cabinet/clients/${fiche.id}` as Route} />;
}
