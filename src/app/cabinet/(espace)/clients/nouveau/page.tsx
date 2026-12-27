import type { Metadata } from "next";
import { FormulaireFiche } from "@/components/cabinet/formulaire";
import { requireCabinetMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Ajouter un client" };

export default async function NouveauClientPage() {
  await requireCabinetMember();
  return <FormulaireFiche genre="client" retour="/cabinet/clients" />;
}
