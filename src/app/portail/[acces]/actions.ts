"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { evaluer } from "@/lib/dossiers";
import { repondreRelecture } from "@/lib/engine/statuts/preparer";
import { cookies } from "next/headers";
import type { RegisterResult, ResultatReponses } from "@/components/dossier/actions";
import { lireReponses } from "@/lib/engine/demandes";
import { buildStoragePath, isAllowedFile, isUuid } from "@/lib/engine/documents";
import { accesDuLien, biscuit, jetonDe, marquerAppareil } from "@/lib/acces-portail";
import { ouvrirPortail, portail, type SuiviCode } from "@/lib/portail";

/** Le lien vient d'être ouvert : le secret passe dans un cookie, et l'adresse suivante ne le contient plus. Rien n'est écrit en base. */
export async function entrerAction(jeton: string): Promise<string> {
  const acces = accesDuLien(String(jeton));
  if (!acces) return "invalide";
  (await cookies()).set(...biscuit(acces, jeton));
  return acces;
}

/*
 * Actions du client, sans compte : le lien l'identifie, et la base revérifie à chaque appel
 * qu'il est valable et que l'élément lui a bien été demandé.
 */
const LIEN_FERME = "Ce lien ne fonctionne plus. Demandez-en un nouveau à votre interlocuteur.";

export type CodeDemande = { resultat: "demande" | "attendre" } & SuiviCode | { resultat: "ouvert" | "ferme" | "indisponible" | "erreur" };

/** Envoie un code à l'adresse du dossier. L'adresse n'est jamais choisie ici : la base la connaît. */
export async function demanderCodeAction(acces: string): Promise<CodeDemande> {
  if (!(await jetonDe(String(acces)))) return { resultat: "ferme" };
  await marquerAppareil(acces);
  const { data, error } = await portail<CodeDemande>("portail_demander_code", acces);
  if (error) console.error("[portail] code non demandé", error.message);
  return data ?? { resultat: "erreur" };
}

export async function suivreCodeAction(acces: string): Promise<SuiviCode | null> {
  const ouvert = await ouvrirPortail(String(acces));
  return ouvert.etat === "code" ? { attendu: ouvert.attendu, echec: ouvert.echec, attente: ouvert.attente } : null;
}

export type CodeVerifie = { resultat: "faux"; reste: number } | { resultat: "ouvert" | "ferme" | "expire" | "erreur" };

export async function verifierCodeAction(acces: string, saisie: string): Promise<CodeVerifie> {
  const code = String(saisie).replace(/\D/g, "").slice(0, 12);
  const { data, error } = await portail<CodeVerifie>("portail_verifier_code", String(acces), { code });
  if (error) console.error("[portail] code non vérifié", error.message);
  return data ?? { resultat: "erreur" };
}

export async function visiterAction(acces: string): Promise<void> {
  const { error } = await portail("portail_visite", String(acces));
  if (error) console.error("[portail] visite non enregistrée", error.message);
}

export async function repondreClientAction(
  acces: string,
  reponses: Record<string, string>
): Promise<ResultatReponses> {
  const ouvert = await ouvrirPortail(String(acces));
  if (ouvert.etat !== "ouvert") return { success: false, error: LIEN_FERME };
  // Les statuts s'acceptent sur leur page, après lecture du texte.
  if ("statuts_valides" in Object(reponses)) return { success: false, error: "Relisez d'abord les statuts." };
  const lues = lireReponses(ouvert.dossier.formality_type, reponses);
  if ("erreurs" in lues) {
    return { success: false, error: "Certaines réponses sont à corriger. Rien n'a été enregistré.", champs: lues.erreurs };
  }
  const { error } = await portail("portail_repondre", acces, { reponses: lues.valeurs });
  if (error) {
    console.error("[portail] réponses non enregistrées", error.message);
    return { success: false, error: "Réponses non enregistrées. Réessayez." };
  }
  return { success: true };
}

/** Le client accepte les statuts qu'il vient de lire, ou dit quoi corriger. */
export async function relireStatutsClientAction(acces: string, empreinte: string, correction?: string): Promise<DocumentActionResult> {
  const ouvert = await ouvrirPortail(String(acces));
  if (ouvert.etat !== "ouvert") return { success: false, error: LIEN_FERME };
  const reponse = repondreRelecture(ouvert.dossier, evaluer(ouvert.dossier).evaluation, "client", empreinte, correction);
  if ("erreur" in reponse) return { success: false, error: reponse.erreur };
  const { error } = await portail("portail_repondre", acces, { reponses: { statuts_valides: reponse.valeur } });
  if (!error) return { success: true };
  console.error("[portail] relecture non enregistrée", error.message);
  return { success: false, error: "Réponse non enregistrée. Réessayez." };
}

type Fichier = { elementId: string; uploadId: string; nom: string; taille: number };

async function emplacement(acces: string, { elementId, uploadId, nom, taille }: Fichier): Promise<{ chemin: string } | { refus: string }> {
  if (!isUuid(String(elementId)) || !isUuid(String(uploadId))) return { refus: "Demande invalide." };
  const verification = isAllowedFile(String(nom), Number(taille));
  if (!verification.ok) return { refus: verification.reason };
  const ouvert = await ouvrirPortail(String(acces));
  if (ouvert.etat !== "ouvert") return { refus: LIEN_FERME };
  return { chemin: buildStoragePath(ouvert.dossier.cabinet_id, ouvert.dossier.id, uploadId, nom) };
}

/** Ouvre, pour un quart d'heure, un emplacement unique où déposer ce fichier. */
export async function autoriserDepotAction(
  acces: string,
  fichier: Fichier
): Promise<{ chemin: string } | { refus: string; rejouable: boolean }> {
  const place = await emplacement(acces, fichier);
  if ("refus" in place) return { ...place, rejouable: false };
  const { error } = await portail("portail_autoriser_depot", acces, { chemin: place.chemin, element_id: fichier.elementId });
  if (error) {
    console.error("[portail] dépôt non autorisé", error.message);
    return error.message.includes("Trop de fichiers")
      ? { refus: "Trop de fichiers envoyés. Contactez votre interlocuteur.", rejouable: false }
      : { refus: "Envoi impossible pour le moment. Réessayez.", rejouable: true };
  }
  return place;
}

export async function deposerAction(acces: string, fichier: Fichier): Promise<RegisterResult> {
  const place = await emplacement(acces, fichier);
  if ("refus" in place) return { success: false, retryable: false, error: place.refus };
  const { data, error } = await portail<string>("portail_deposer", acces, {
    chemin: place.chemin,
    element_id: fichier.elementId,
    nom: String(fichier.nom).slice(0, 255),
  });
  if (error) {
    console.error("[portail] document non enregistré", error.message);
    return { success: false, retryable: true, error: "Fichier non reçu. Réessayez." };
  }
  return { success: true, documentId: data, duplicate: false };
}
