import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Historique } from "@/components/cabinet/historique";
import { avec, requireCabinetMember } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Espace, lireId } from "../espace";

export const metadata: Metadata = { title: "Suivi des actions" };

async function lireNom(id: string) {
  const { data, error } = await (await createClient()).from("dossiers").select("id, ref, company_name, client_full_name, cabinet_id").eq("id", id).maybeSingle();
  if (error) throw new Error(`Lecture du dossier impossible : ${error.message}`);
  return data;
}

/** Ce qui s'est passé. L'historique est lu à part : ici, le nom du dossier suffit. */
export default async function SuiviActionsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const [{ cabinetId }, dossier] = await avec(requireCabinetMember(), lireNom(id));
  if (dossier?.cabinet_id !== cabinetId) notFound();
  return (
    <Espace dossier={dossier} cle="suivi">
      <Historique cible={{ genre: "dossier", id }} sansTitre />
    </Espace>
  );
}
