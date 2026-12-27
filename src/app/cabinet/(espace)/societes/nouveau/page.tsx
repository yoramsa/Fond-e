import type { Metadata, Route } from "next";
import { FormulaireFiche } from "@/components/cabinet/formulaire";
import { requireCabinetMember } from "@/lib/auth/guards";
import { lireClient } from "@/lib/repertoire";

export const metadata: Metadata = { title: "Ajouter une société" };

export default async function NouvelleSocietePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const client = await lireClient(await requireCabinetMember(), String((await searchParams).client ?? ""));
  return (
    <FormulaireFiche
      genre="societe"
      retour={client ? (`/cabinet/clients/${client.id}` as Route) : "/cabinet/societes"}
      client={client ? { id: client.id, nom: client.nom } : undefined}
    />
  );
}
