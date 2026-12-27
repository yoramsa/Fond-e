import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { FormulaireFiche } from "@/components/cabinet/formulaire";
import { requireCabinetMember } from "@/lib/auth/guards";
import { lireSociete } from "@/lib/repertoire";

export const metadata: Metadata = { title: "Modifier une société" };

export default async function ModifierSocietePage({ params }: { params: Promise<{ id: string }> }) {
  const fiche = await lireSociete(await requireCabinetMember(), (await params).id);
  if (!fiche) notFound();
  return <FormulaireFiche genre="societe" fiche={fiche} retour={`/cabinet/societes/${fiche.id}` as Route} />;
}
