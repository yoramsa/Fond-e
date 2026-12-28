"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { requireCabinetMember } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import { sirenValide } from "@/lib/engine/valeurs";
import { contient, motsDe } from "@/lib/recherche";
import type { Cible, DoublonClient } from "@/lib/repertoire";

/** Une correction faite sur la page même, qui revient à jour avec la réponse. */
const surPlace = (resultat: DocumentActionResult): DocumentActionResult => (resultat.success ? reussirAJour() : resultat);

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const refuser = (error: string): DocumentActionResult => ({ success: false, error });
type Champs = Record<string, unknown>;
const texte = (champs: Champs, nom: string, max: number) => (typeof champs[nom] === "string" ? champs[nom].trim().slice(0, max) : "");

/** Ce que la base répond, en clair. Le détail technique reste dans les traces du serveur. */
function traduire(operation: string, error: { code: string; message: string } | null): DocumentActionResult {
  if (!error) return { success: true };
  if (error.code === "LG409") return refuser("Cette fiche a changé entre-temps. Rechargez la page avant de recommencer.");
  if (error.code === "LG404") return refuser("Cette fiche n'existe plus.");
  console.error(`[répertoire] ${operation}`, error.code);
  return refuser("Non enregistré. Réessayez.");
}

export type ClientTrouve = { id: string; nom: string; email: string | null; societes: string | null };
export async function chercherClientsAction(recherche: string): Promise<ClientTrouve[]> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const mots = motsDe(String(recherche).slice(0, 100));
  if (mots.length === 0) return [];
  let requete = supabase.from("repertoire_clients").select("id, nom, email, societes").eq("cabinet_id", cabinetId);
  for (const mot of mots) requete = requete.ilike("recherche", contient(mot));
  const { data, error } = await requete.order("nom").limit(3);
  if (error) console.error("[répertoire] recherche", error.code);
  return data ?? [];
}

export type FicheTrouvee = { id: string; nom: string; detail: string | null };
/** Les fiches d'un filtre : les dernières actives, puis celles qui répondent à la recherche. */
export async function chercherFichesAction(genre: Genre, recherche: string): Promise<FicheTrouvee[]> {
  const { supabase, cabinetId } = await requireCabinetMember();
  let requete =
    genre === "client"
      ? supabase.from("repertoire_clients").select("id, nom, detail:societes")
      : supabase.from("repertoire_societes").select("id, nom:denomination, detail:clients");
  requete = requete.eq("cabinet_id", cabinetId);
  for (const mot of motsDe(String(recherche).slice(0, 100))) requete = requete.ilike("recherche", contient(mot));
  const { data, error } = await requete.order("activite", { ascending: false }).order("id").limit(8).overrideTypes<FicheTrouvee[], { merge: false }>();
  if (error) console.error("[répertoire] filtre", error.code);
  return data ?? [];
}

/** Clients qui pourraient être la même personne. À confirmer par le cabinet, jamais réunis seuls. */
export async function doublonsAction(nom: string, email: string): Promise<DoublonClient[]> {
  const { supabase } = await requireCabinetMember();
  const { data, error } = await supabase.rpc("doublons_clients", { p_nom: String(nom).slice(0, 200), p_email: String(email).slice(0, 254) });
  if (error) console.error("[répertoire] doublons", error.code);
  return (data as DoublonClient[] | null) ?? [];
}

export async function enregistrerClientAction(id: string, version: string | null, champs: Champs): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const nature = champs.nature === "morale" ? "morale" : "personne";
  const fiche = {
    nature,
    nom: texte(champs, "nom", 200),
    interlocuteur: nature === "morale" ? texte(champs, "interlocuteur", 200) : "",
    email: texte(champs, "email", 254),
    telephone: texte(champs, "telephone", 40),
    adresse: texte(champs, "adresse", 400),
  };
  if (!isUuid(String(id))) return refuser("Demande invalide. Rechargez la page.");
  if (!fiche.nom) return refuser("Indiquez le nom du client.");
  if (fiche.email && !EMAIL.test(fiche.email)) return refuser("L'adresse e-mail n'est pas valide.");
  const { error } = await supabase.rpc("enregistrer_client", { p_id: id, p_fiche: fiche, p_version: version });
  return traduire("client", error);
}

export async function enregistrerSocieteAction(id: string, version: string | null, champs: Champs, clientId: string | null): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const fiche = {
    denomination: texte(champs, "denomination", 200),
    forme: texte(champs, "forme", 80),
    siren: texte(champs, "siren", 20).replace(/\s/g, ""),
    siege: texte(champs, "siege", 400),
    capital: texte(champs, "capital", 60),
  };
  if (!isUuid(String(id)) || (clientId !== null && !isUuid(String(clientId)))) return refuser("Demande invalide. Rechargez la page.");
  if (!fiche.denomination) return refuser("Indiquez le nom de la société.");
  if (fiche.siren && !sirenValide(fiche.siren)) return refuser("Ce numéro SIREN n'est pas valide : vérifiez ses 9 chiffres.");
  const { error } = await supabase.rpc("enregistrer_societe", { p_id: id, p_fiche: fiche, p_version: version, p_client_id: clientId });
  if (error?.code === "23505") return refuser("Une autre fiche de votre répertoire porte déjà ce numéro SIREN.");
  return traduire("société", error);
}

/** « Société » reçoit le lien vers un client existant, avec sa qualité. */
export async function lierClientAction(societeId: string, clientId: string, qualite: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const { error } = await supabase
    .from("clients_societes")
    .insert({ societe_id: societeId, client_id: clientId, cabinet_id: cabinetId, qualite: String(qualite).trim().slice(0, 80) || null });
  return surPlace(error?.code === "23505" ? { success: true } : traduire("lien", error));
}

export async function delierClientAction(societeId: string, clientId: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const { error } = await supabase.from("clients_societes").delete().eq("societe_id", societeId).eq("client_id", clientId).eq("cabinet_id", cabinetId);
  return surPlace(traduire("lien retiré", error));
}

export type Genre = "client" | "societe";
export async function reunirFichesAction(genre: Genre, garder: string, retirer: string): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const { error } = await supabase.rpc(genre === "client" ? "fusionner_clients" : "fusionner_societes", { p_garder: garder, p_retirer: retirer });
  return traduire("réunion", error);
}

export async function distinguerFichesAction(a: string, b: string): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  return surPlace(traduire("distinction", (await supabase.rpc("declarer_distinctes", { p_a: a, p_b: b })).error));
}

export async function supprimerFicheAction(genre: Genre, id: string): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const { error } = await supabase.rpc("supprimer_fiche", { p_genre: genre, p_id: id });
  return error?.code === "LG409" ? refuser("Cette fiche porte une formalité : elle ne peut pas être supprimée.") : traduire("suppression", error);
}

export async function noterAction({ genre, id }: Cible, note: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const contenu = String(note).trim().slice(0, 4000);
  if (!contenu) return refuser("Écrivez votre note.");
  if (!["client", "societe", "dossier"].includes(genre)) return refuser("Demande invalide. Rechargez la page.");
  return surPlace(traduire("note", (await supabase.from("notes_cabinet").insert({ cabinet_id: cabinetId, [`${genre}_id`]: id, texte: contenu })).error));
}

export async function supprimerNoteAction(id: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  return surPlace(traduire("note supprimée", (await supabase.from("notes_cabinet").delete().eq("id", id).eq("cabinet_id", cabinetId)).error));
}

export async function ajouterEcheanceAction(societeId: string, libelle: string, le: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const nom = String(libelle).trim().slice(0, 200);
  if (!nom) return refuser("Dites de quelle échéance il s'agit.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(le)) || Number.isNaN(Date.parse(le))) return refuser("Indiquez une date complète.");
  return surPlace(traduire("échéance", (await supabase.from("echeances").insert({ cabinet_id: cabinetId, societe_id: societeId, libelle: nom, le })).error));
}

export async function cocherEcheanceAction(id: string, faite: boolean): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  const { error } = await supabase.from("echeances").update({ faite_le: faite ? new Date().toISOString() : null }).eq("id", id).eq("cabinet_id", cabinetId);
  return surPlace(traduire("échéance", error));
}

export async function supprimerEcheanceAction(id: string): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  return surPlace(traduire("échéance supprimée", (await supabase.from("echeances").delete().eq("id", id).eq("cabinet_id", cabinetId)).error));
}

/** Au bout de combien de jours une demande envoyée est signalée sans réponse. */
export async function reglerDelaiAction(jours: number): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  if (!Number.isInteger(jours) || jours < 1 || jours > 60) return refuser("Choisissez un délai entre 1 et 60 jours.");
  return surPlace(traduire("délai", (await supabase.from("cabinets").update({ delai_sans_reponse: jours }).eq("id", cabinetId)).error));
}
