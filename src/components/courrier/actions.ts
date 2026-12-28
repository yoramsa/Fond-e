"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { identifier } from "@/lib/auth/guards";
import type { ReglagesCourrier } from "@/lib/courriers";
import type { Destinataire } from "@/lib/engine/demandes";

/* E-mails et relances. La base décide seule qui peut quoi : cabinet, équipe ou administration. */

async function appeler(fonction: string, arguments_: Record<string, unknown>): Promise<{ data: unknown } | { erreur: string }> {
  const personne = await identifier();
  if (!personne) return { erreur: "Votre session a expiré. Reconnectez-vous." };
  const { data, error } = await personne.supabase.rpc(fonction, arguments_);
  if (!error) return { data };
  // Le code seulement : le message pourrait citer une adresse.
  console.error(`[courrier] ${fonction}`, error.code);
  return { erreur: ["P0001", "22023"].includes(error.code) ? error.message : "Modification non enregistrée. Réessayez." };
}

async function faire(fonction: string, arguments_: Record<string, unknown>): Promise<DocumentActionResult> {
  const resultat = await appeler(fonction, arguments_);
  return "erreur" in resultat ? { success: false, error: resultat.erreur } : reussirAJour();
}

export async function mettreEnPauseAction(dossierId: string, demandeId: string | null, pause: boolean): Promise<DocumentActionResult> {
  return faire("suspendre_relances", { p_dossier_id: dossierId, p_demande_id: demandeId, p_pause: pause === true });
}

export async function noterReponseAction(demandeId: string): Promise<DocumentActionResult> {
  return faire("noter_reponse_email", { p_demande_id: demandeId });
}

export async function reglerAlertesAction(ids: string[]): Promise<DocumentActionResult> {
  for (const id of ids.slice(0, 20)) {
    const resultat = await appeler("regler_alerte", { p_id: id });
    if ("erreur" in resultat) return { success: false, error: resultat.erreur };
  }
  return reussirAJour();
}

export async function renvoyerAction(dossierId: string, destinataire: Destinataire, nouveauLien = false): Promise<DocumentActionResult> {
  const resultat = await appeler("renvoyer_demandes", { p_dossier_id: dossierId, p_destinataire: destinataire, p_nouveau_lien: nouveauLien });
  if ("erreur" in resultat) return { success: false, error: resultat.erreur };
  return resultat.data === true ? reussirAJour() : { success: false, error: "Rien à envoyer : un e-mail est déjà en route, ou tout est reçu." };
}

export async function corrigerEmailAction(dossierId: string, email: string): Promise<DocumentActionResult> {
  return faire("corriger_email_client", { p_dossier_id: dossierId, p_email: String(email) });
}

export async function designerCollaborateurAction(dossierId: string, userId: string): Promise<DocumentActionResult> {
  return faire("designer_collaborateur", { p_dossier_id: dossierId, p_user_id: userId });
}

export async function reglerCourrierAction(mode: ReglagesCourrier["mode"]): Promise<DocumentActionResult> {
  return faire("regler_courrier", { p_mode: mode });
}

export async function reglerRelancesAction(client: string, cabinet: string): Promise<DocumentActionResult> {
  const lire = (texte: string) => (String(texte).match(/\d+/g) ?? []).map(Number);
  const resultat = await appeler("regler_relances", { p_client: lire(client), p_cabinet: lire(cabinet) });
  if (!("erreur" in resultat)) return reussirAJour();
  return { success: false, error: resultat.erreur === "Délais invalides." ? "Écrivez de 1 à 5 délais croissants, entre 1 et 60 jours." : resultat.erreur };
}

export async function reglerEssaiAction(adresses: string, plafond: string): Promise<DocumentActionResult> {
  return faire("regler_essai", { p_adresses: String(adresses).split(/[\s,;]+/).filter(Boolean), p_plafond: Number.parseInt(String(plafond), 10) });
}
