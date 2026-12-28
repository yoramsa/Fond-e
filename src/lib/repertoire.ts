import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CabinetContext } from "@/lib/auth/guards";
import type { DocumentClasse, EtatDocument, Identite } from "@/lib/engine/classement";
import { isUuid } from "@/lib/engine/documents";
import type { TypeHistorique } from "@/lib/historique";
import { contient, motsDe } from "@/lib/recherche";
import { PAR_PAGE } from "@/lib/suivi";

/** Le répertoire d'un cabinet : clients, sociétés, documents, notes et historique. La base n'en montre rien à d'autres. */
export type FicheClient = {
  id: string;
  nature: "personne" | "morale";
  nom: string;
  interlocuteur: string | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  created_at: string;
  updated_at: string;
};
export type FicheSociete = {
  id: string;
  denomination: string;
  forme: string | null;
  siren: string | null;
  siege: string | null;
  capital: string | null;
  created_at: string;
  updated_at: string;
};
type Bilan = { en_cours: number; terminees: number; activite: string };
export type LigneClient = FicheClient & Bilan & { societes: string | null };
export type LigneSociete = FicheSociete & Bilan & { clients: string | null; echeance: string | null };
export type LigneDocument = Pick<DocumentClasse, "type" | "libelle"> & {
  id: string;
  dossier_id: string;
  client_id: string | null;
  societe_id: string | null;
  original_filename: string;
  size_bytes: number | null;
  origine: "cabinet" | "equipe" | "client";
  created_at: string;
  ref: string;
  nom: string;
  client_full_name: string;
  etat: EtatDocument;
};

const CLIENT = "id, nature, nom, interlocuteur, email, telephone, adresse, created_at, updated_at";
const SOCIETE = "id, denomination, forme, siren, siege, capital, created_at, updated_at";
const DOCUMENT = "id, dossier_id, client_id, societe_id, original_filename, size_bytes, origine, created_at, ref, nom, client_full_name, etat, type, libelle";

type Page<Ligne> = { lignes: Ligne[]; total: number };
type Reponse = { data: unknown; count: number | null; error: { code: string; message: string } | null };
/** Une page au-delà de la dernière n'est pas une erreur : elle est vide. */
function enPage<Ligne>({ data, count, error }: Reponse): Page<Ligne> {
  if (error && error.code !== "PGRST103") throw new Error(`Lecture du répertoire impossible : ${error.message}`);
  return { lignes: (data ?? []) as Ligne[], total: count ?? 0 };
}
const bornes = (page: number): [number, number] => [(page - 1) * PAR_PAGE, page * PAR_PAGE - 1];

export type TriFiches = "nom" | "activite";
export async function lireClients({ supabase, cabinetId }: CabinetContext, recherche: string, tri: TriFiches, page: number): Promise<Page<LigneClient>> {
  let requete = supabase
    .from("repertoire_clients")
    .select(`${CLIENT}, societes, en_cours, terminees, activite`, { count: "exact" })
    .eq("cabinet_id", cabinetId);
  for (const mot of motsDe(recherche)) requete = requete.ilike("recherche", contient(mot));
  requete = tri === "nom" ? requete.order("nom") : requete.order("activite", { ascending: false });
  return enPage(await requete.order("id").range(...bornes(page)));
}

export async function lireSocietes(
  { supabase, cabinetId }: CabinetContext,
  recherche: string,
  tri: TriFiches | "echeance",
  page: number
): Promise<Page<LigneSociete>> {
  let requete = supabase
    .from("repertoire_societes")
    .select(`${SOCIETE}, clients, en_cours, terminees, echeance, activite`, { count: "exact" })
    .eq("cabinet_id", cabinetId);
  // « 732 829 320 » se cherche comme « 732829320 ».
  const compacte = recherche.replace(/\s/g, "");
  for (const mot of /^\d+$/.test(compacte) ? [compacte] : motsDe(recherche)) requete = requete.ilike("recherche", contient(mot));
  if (tri === "echeance") requete = requete.not("echeance", "is", null).order("echeance");
  requete = tri === "nom" ? requete.order("denomination") : requete.order("activite", { ascending: false });
  return enPage(await requete.order("id").range(...bornes(page)));
}

export type FiltresDocuments = { recherche?: string; type?: string; client?: string; societe?: string; /** Aussi les documents remplacés ou écartés. */ tous?: boolean };
export async function lireDocuments(
  { supabase, cabinetId }: CabinetContext,
  { recherche, type, client, societe, tous }: FiltresDocuments,
  page: number
): Promise<Page<LigneDocument>> {
  let requete = supabase.from("bibliotheque").select(DOCUMENT, { count: "exact" }).eq("cabinet_id", cabinetId);
  if (type) requete = requete.eq("type", type);
  if (!tous) requete = requete.not("etat", "in", "(remplace,ecarte)");
  if (client) requete = requete.eq("client_id", client);
  if (societe) requete = requete.eq("societe_id", societe);
  for (const mot of motsDe(recherche)) requete = requete.ilike("mots", contient(mot));
  return enPage(await requete.order("created_at", { ascending: false }).order("id").range(...bornes(page)));
}

function verifier<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(`Lecture du répertoire impossible : ${error.message}`);
  return data;
}

export type LienFiche<Fiche> = { qualite: string | null; fiche: Fiche };
export type DoublonClient = { id: string; nom: string; email: string | null; societes: string | null; meme_nom: boolean; meme_email: boolean };
export type DoublonSociete = { id: string; denomination: string; siren: string | null; clients: string | null };

export async function lireClient({ supabase, cabinetId }: CabinetContext, id: string): Promise<FicheClient | null> {
  if (!isUuid(id)) return null;
  return verifier(await supabase.from("clients").select(CLIENT).eq("id", id).eq("cabinet_id", cabinetId).maybeSingle<FicheClient>());
}
export async function societesDuClient({ supabase }: CabinetContext, id: string): Promise<LienFiche<Pick<FicheSociete, "id" | "denomination" | "forme" | "siren">>[]> {
  return verifier(
    await supabase
      .from("clients_societes")
      .select("qualite, fiche:societes(id, denomination, forme, siren)")
      .eq("client_id", id)
      .order("created_at")
      .overrideTypes<LienFiche<Pick<FicheSociete, "id" | "denomination" | "forme" | "siren">>[], { merge: false }>()
  )!;
}
export async function doublonsClient({ supabase }: CabinetContext, id: string): Promise<DoublonClient[]> {
  return verifier(await supabase.rpc("doublons_clients", { p_client_id: id }));
}

export async function lireSociete({ supabase, cabinetId }: CabinetContext, id: string): Promise<FicheSociete | null> {
  if (!isUuid(id)) return null;
  return verifier(await supabase.from("societes").select(SOCIETE).eq("id", id).eq("cabinet_id", cabinetId).maybeSingle<FicheSociete>());
}
export async function clientsDeSociete({ supabase }: CabinetContext, id: string): Promise<LienFiche<Pick<FicheClient, "id" | "nom" | "email" | "telephone">>[]> {
  return verifier(
    await supabase
      .from("clients_societes")
      .select("qualite, fiche:clients(id, nom, email, telephone)")
      .eq("societe_id", id)
      .order("created_at")
      .overrideTypes<LienFiche<Pick<FicheClient, "id" | "nom" | "email" | "telephone">>[], { merge: false }>()
  )!;
}
export async function doublonsSociete({ supabase }: CabinetContext, id: string): Promise<DoublonSociete[]> {
  return verifier(await supabase.rpc("doublons_societes", { p_societe_id: id }));
}

/** Ce que les formalités établissent sur une société. La plus récente l'emporte, information par information. */
export async function identiteEtablie({ supabase }: CabinetContext, id: string): Promise<Identite> {
  const lignes = verifier(
    await supabase
      .from("suivi_dossiers")
      .select("identite, dossiers!inner(societe_id, created_at)")
      .eq("dossiers.societe_id", id)
      .order("dossiers(created_at)")
      .overrideTypes<{ identite: Identite }[], { merge: false }>()
  )!;
  return Object.assign({}, ...lignes.map(({ identite }) => identite)) as Identite;
}

export type Echeance = { id: string; libelle: string; le: string; faite_le: string | null };
export async function lireEcheances({ supabase }: CabinetContext, societe: string): Promise<Echeance[]> {
  return verifier(await supabase.from("echeances").select("id, libelle, le, faite_le").eq("societe_id", societe).order("le").limit(100))!;
}

export type Cible = { genre: "client" | "societe" | "dossier"; id: string };
export type Note = { id: string; texte: string; created_at: string };
export async function lireNotes(supabase: SupabaseClient, { genre, id }: Cible): Promise<Note[]> {
  return verifier(await supabase.from("notes_cabinet").select("id, texte, created_at").eq(`${genre}_id`, id).order("created_at", { ascending: false }).limit(100))!;
}

export type LigneHistorique = {
  id: string;
  dossier_id: string;
  le: string;
  role: "cabinet" | "equipe" | "client" | "administration" | "systeme" | "utilisateur";
  auteur: string | null;
  type: TypeHistorique;
  nom: string;
  document_id: string | null;
  document: string | null;
  destinataire: "client" | "cabinet" | null;
  elements: string[] | null;
  informations: string[] | null;
};

/** Faits lus à la fois : assez pour réunir des journées entières. */
const FAITS = 120;
/** L'historique d'une formalité. `avant` : « date|identifiant » du dernier fait déjà montré. */
export async function lireHistorique(supabase: SupabaseClient, dossier: string, avant?: string): Promise<{ faits: LigneHistorique[]; suite: string | null }> {
  const [date, dernier] = (avant ?? "").split("|");
  const curseur = date && !Number.isNaN(Date.parse(date)) && isUuid(dernier ?? "") ? { p_avant: date, p_avant_id: dernier } : {};
  const faits = verifier(await supabase.rpc("historique_cabinet", { p_dossier_id: dossier, ...curseur, p_limite: FAITS + 1 })) as LigneHistorique[];
  const montres = faits.slice(0, FAITS);
  const fin = montres.at(-1);
  return { faits: montres, suite: faits.length > FAITS && fin ? `${fin.le}|${fin.id}` : null };
}
