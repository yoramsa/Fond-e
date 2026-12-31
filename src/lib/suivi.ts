import type { Action, Attendu } from "@/lib/engine/parcours";
import "server-only";
import { cache } from "react";
import { evaluer, EVALUATION_SELECT, type LigneDossier } from "@/lib/dossiers";
import { suivreElements } from "@/lib/engine/demandes";
import { classerDocuments, identiteSociete, SOURCE_KBIS } from "@/lib/engine/classement";
import { aRevoirLe } from "@/lib/engine/revision";
import { EMPREINTE_REGLES } from "@/lib/engine/regles";
import { signerOrdre } from "@/lib/ordre";
import { contient, motsDe } from "@/lib/recherche";
import { avec, requireCabinetMember, requireEquipe, type CabinetContext, type EquipeContext, type Personne } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

/** À augmenter si le calcul de la prochaine action change. */
const VERSION = `${EMPREINTE_REGLES}.5`;
const LOT = 25;
const LOTS_MAX = 12;

export type LigneFile = {
  id: string;
  cabinet_id: string;
  ref: string;
  formality_type: string;
  client_full_name: string;
  company_name: string | null;
  created_at: string;
  responsable: string | null;
  responsable_nom: string | null;
  cabinet: string;
  attendu: Attendu;
  priorite: number;
  action: Action;
  libelle: string;
  nombre: number;
  etape: string;
  depuis: string;
  demandes_cabinet: number;
  activite: string;
  sans_reponse: boolean;
};

const jourDeParis = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/** Les dossiers à recalculer. Presque toujours aucun. */
async function lirePerimes(supabase: Personne["supabase"]) {
  const { data, count, error } = await supabase
    .from("suivi_dossiers")
    .select("dossier_id, revision", { count: "exact" })
    // Une lecture interrompue ne laisse aucune trace : on repasse aussi sur les lectures en cours.
    .or(`perime.eq.true,version.neq.${VERSION},jour.is.null,jour.lte.${jourDeParis()},action.eq.lire`)
    .order("priorite")
    .limit(LOT * LOTS_MAX);
  if (error) throw new Error(`Lecture du suivi impossible : ${error.message}`);
  return { perimes: data, total: count ?? 0 };
}

/**
 * Recalcule le résumé des seuls dossiers où un fait a changé, ou dont une date vient d'arriver, avant d'afficher une liste.
 * L'état affiché vient donc toujours du moteur et des faits, même avec des centaines de dossiers.
 * Rend le nombre de dossiers restant à recalculer au prochain affichage.
 */
async function rafraichirSuivi({ supabase, user }: Personne, { perimes, total }: Awaited<ReturnType<typeof lirePerimes>>): Promise<number> {
  if (perimes.length === 0) return 0;
  const aujourdhui = jourDeParis();
  const lots = Array.from({ length: Math.ceil(perimes.length / LOT) }, (_, i) => perimes.slice(i * LOT, (i + 1) * LOT));
  await Promise.all(
    lots.map(async (lot) => {
      const { data, error: erreurLecture } = await supabase
        .from("dossiers")
        .select(`id, ${EVALUATION_SELECT}`)
        .in("id", lot.map(({ dossier_id }) => dossier_id))
        .overrideTypes<(LigneDossier & { id: string })[], { merge: false }>();
      if (erreurLecture) throw new Error(`Lecture des dossiers impossible : ${erreurLecture.message}`);
      const lignes = data.map((ligne) => {
        const { evaluation, suivi } = evaluer(ligne);
        return {
          dossier_id: ligne.id,
          // Lue avant les faits : si l'un d'eux change entre-temps, le résumé reste périmé.
          revision: lot.find(({ dossier_id }) => dossier_id === ligne.id)!.revision,
          version: VERSION,
          jour: aRevoirLe(ligne, evaluation, aujourdhui),
          ...suivi,
          identite: identiteSociete(ligne, evaluation),
          // Ce qui n'est plus à relancer, même reçu autrement qu'en réponse à la demande.
          acquis: suivreElements(ligne, evaluation).filter(({ etat }) => etat !== "attendu").map(({ id }) => id),
          pieces: classerDocuments(ligne.formality_type, evaluation),
        };
      });
      const { error: erreurEcriture } = await supabase.rpc("enregistrer_suivi", signerOrdre("suivi", user.id, { lignes }));
      if (erreurEcriture) throw new Error(`Enregistrement du suivi impossible : ${erreurEcriture.message}`);
    })
  );
  return Math.max(0, total - perimes.length);
}

/**
 * Vérifie les droits et remet le suivi à jour, une seule fois par affichage : le menu et la liste montrent
 * les mêmes nombres. `aCalculer` : dossiers restant à recalculer au prochain affichage.
 */
export const cabinetAJour = cache(async (): Promise<CabinetContext> => {
  const [personne, lus] = await avec(requireCabinetMember(), lirePerimes(await createClient()));
  await rafraichirSuivi(personne, lus);
  return personne;
});
export const equipeAJour = cache(async (): Promise<{ personne: EquipeContext; aCalculer: number }> => {
  const [personne, lus] = await avec(requireEquipe(), lirePerimes(await createClient()));
  return { personne, aCalculer: await rafraichirSuivi(personne, lus) };
});

export const PAR_PAGE = 50;
export type Filtres = {
  attendu?: Attendu | readonly Attendu[];
  action?: Action | readonly Action[];
  cabinet?: string;
  responsable?: string;
  recherche?: string;
  /** Le cabinet a lui-même quelque chose à fournir, ou au contraire rien. */
  aVous?: boolean;
  /** Une demande envoyée attend sa réponse depuis au moins le délai choisi par le cabinet. */
  sansReponse?: boolean;
  etape?: string;
  /** Une fiche du répertoire du cabinet. */
  client?: string;
  societe?: string;
  page: number;
  /** Lignes par page, si moins que d'habitude suffisent. */
  taille?: number;
  /** `false` quand le total est déjà connu par ailleurs : la base n'a pas à le recompter. */
  compter?: boolean;
};

/** Ordres d'affichage. Le premier critère d'abord. */
const TRIS = {
  priorite: [["priorite", true], ["depuis", true]],
  cabinet: [["demandes_cabinet", false], ["created_at", false]],
  activite: [["activite", false]],
  anciennes: [["created_at", true]],
  attente: [["demande_le", true]],
  nom: [["nom", true]],
} as const satisfies Record<string, readonly (readonly [string, boolean])[]>;
export type Tri = keyof typeof TRIS;

/** Une page de la file. L'équipe voit tous les cabinets ; un cabinet, ses seuls dossiers. */
export async function lireFile(
  { supabase }: Personne,
  { attendu, action, cabinet, responsable, recherche, aVous, sansReponse, etape, client, societe, page, taille = PAR_PAGE, compter = true }: Filtres,
  tri: Tri
): Promise<{ lignes: LigneFile[]; total: number }> {
  let requete = supabase
    .from("file_de_travail")
    .select(
      `id, cabinet_id, ref, formality_type, client_full_name, company_name, created_at, responsable, responsable_nom,
       cabinet, attendu, priorite, action, libelle, nombre, etape, depuis, demandes_cabinet, activite, sans_reponse`,
      compter ? { count: "exact" } : {}
    );
  if (attendu) requete = requete.in("attendu", typeof attendu === "string" ? [attendu] : attendu);
  if (action) requete = requete.in("action", typeof action === "string" ? [action] : action);
  if (aVous !== undefined) requete = aVous ? requete.gt("demandes_cabinet", 0) : requete.eq("demandes_cabinet", 0);
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (responsable) requete = requete.eq("responsable", responsable);
  if (sansReponse) requete = requete.eq("sans_reponse", true);
  if (etape) requete = requete.eq("etape", etape);
  if (client) requete = requete.eq("client_id", client);
  if (societe) requete = requete.eq("societe_id", societe);
  for (const mot of motsDe(recherche)) requete = requete.ilike("mots", contient(mot));
  for (const [colonne, ascending] of TRIS[tri]) requete = requete.order(colonne, { ascending });
  const debut = (page - 1) * taille;
  const { data, count, error } = await requete
    .order("id")
    .range(debut, debut + taille - 1)
    .overrideTypes<LigneFile[], { merge: false }>();
  // Une page au-delà de la dernière n'est pas une erreur : elle est vide.
  if (error && error.code !== "PGRST103") throw new Error(`Lecture de la file impossible : ${error.message}`);
  return { lignes: data ?? [], total: count ?? 0 };
}

/** Les formalités en cours dont le Kbis est accepté : la société existe, même si le dossier reste à compléter. */
const lireCreees = cache(async ({ supabase, cabinetId }: CabinetContext): Promise<ReadonlySet<string>> => {
  const { data, error } = await supabase
    .from("suivi_dossiers")
    .select("dossier_id")
    .eq("cabinet_id", cabinetId)
    .neq("attendu", "personne")
    .eq("identite->siren->>source", SOURCE_KBIS);
  if (error) throw new Error(`Lecture des sociétés créées impossible : ${error.message}`);
  return new Set(data.map(({ dossier_id }) => dossier_id as string));
});

export type LigneCabinet = LigneFile & { /** La société existe ; Légalgo termine le dossier. */ creee: boolean };

/** Une page des formalités d'un cabinet, telles qu'il les voit. */
export async function lireFormalites(personne: CabinetContext, filtres: Omit<Filtres, "cabinet">, tri: Tri): Promise<{ lignes: LigneCabinet[]; total: number }> {
  const [{ lignes, total }, creees] = await Promise.all([lireFile(personne, { ...filtres, cabinet: personne.cabinetId }, tri), lireCreees(personne)]);
  return { lignes: lignes.map((ligne) => ({ ...ligne, creee: creees.has(ligne.id) })), total };
}

export type Compte = { attendu: Attendu; action: Action; nombre: number };
export async function compterFile(
  { supabase }: Personne,
  { responsable, cabinet }: Pick<Filtres, "responsable" | "cabinet">
): Promise<Compte[]> {
  const { data, error } = await supabase.rpc("compter_suivi", {
    p_responsable: responsable ?? null,
    p_cabinet_id: cabinet ?? null,
  });
  if (error) throw new Error(`Comptage de la file impossible : ${error.message}`);
  return data as Compte[];
}

export type CompteCabinet = Record<"toutes" | "vous" | "legalgo" | "client" | "termine" | "sans_reponse" | "echeances" | "delai", number>;

/** Tous les nombres d'un cabinet, en une lecture, avec les filtres de la liste. */
export async function compterFormalites({ supabase }: Personne, { recherche, etape }: Pick<Filtres, "recherche" | "etape"> = {}): Promise<CompteCabinet> {
  const { data, error } = await supabase.rpc("compter_formalites", { p_mots: motsDe(recherche), p_etape: etape ?? null }).single<CompteCabinet>();
  if (error) throw new Error(`Comptage des formalités impossible : ${error.message}`);
  return data;
}
