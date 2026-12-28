"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { demanderCorrection, preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";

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
  if (!charge || relectureDemandee(charge.dossier, charge.evaluation)?.etat !== "attendu") {
    return { success: false, error: "Cette relecture n'est plus demandée." };
  }
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.pret || projet.aValider !== empreinte) return { success: false, error: "Le texte a changé pendant votre lecture. Relisez-le avant de répondre." };
  const texte = correction === undefined ? null : String(correction).trim().slice(0, 1500);
  if (texte === "") return { success: false, error: "Dites ce qu'il faut corriger." };
  const { error } = await supabase.rpc("renseigner", {
    p_dossier_id: dossierId,
    p_reponses: { statuts_valides: texte === null ? projet.aValider : demanderCorrection(texte) },
  });
  if (!error) return { success: true };
  console.error("[statuts] relecture non enregistrée", error);
  return { success: false, error: "Réponse non enregistrée. Réessayez." };
}
