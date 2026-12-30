"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { repondreRelecture } from "@/lib/engine/statuts/preparer";

export async function autoriserContactAction(dossierId: string, autorise: boolean): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const { error } = await supabase.rpc("autoriser_contact", { p_dossier_id: dossierId, p_autorise: autorise === true });
  if (!error) return reussirAJour();
  console.error("[contact client] choix non enregistré", error);
  return { success: false, error: "Choix non enregistré. Réessayez." };
}

/**
 * Le cabinet valide les statuts, ou dit quoi corriger. `empreinte` : le texte qu'il a lu. S'il a changé
 * depuis, rien n'est enregistré. La base refuse aussi toute réponse que l'équipe n'a pas demandée.
 */
export async function relireStatutsAction(dossierId: string, empreinte: string, correction?: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, String(dossierId), cabinetId);
  if (!charge) return { success: false, error: "Dossier introuvable." };
  const reponse = repondreRelecture(charge.dossier, charge.evaluation, "cabinet", empreinte, correction);
  if ("erreur" in reponse) return { success: false, error: reponse.erreur };
  const { error } = await supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: { statuts_valides: reponse.valeur } });
  if (!error) return { success: true };
  console.error("[statuts] relecture non enregistrée", error);
  return { success: false, error: "Réponse non enregistrée. Réessayez." };
}
