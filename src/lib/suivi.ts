import "server-only";
import { cache } from "react";
import { evaluer, EVALUATION_SELECT, type LigneDossier } from "@/lib/dossiers";
import type { Action, Attendu } from "@/lib/engine/demandes";
import { EMPREINTE_REGLES } from "@/lib/engine/regles";
import { signerOrdre } from "@/lib/ordre";
import { requireEquipe, type Personne } from "@/lib/auth/guards";

/** À augmenter si le calcul de la prochaine action change. */
const VERSION = `${EMPREINTE_REGLES}.1`;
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
};

/**
 * Recalcule le résumé des seuls dossiers où quelque chose a changé, avant d'afficher une liste.
 * L'état affiché vient donc toujours du moteur et des faits, même avec des centaines de dossiers.
 * Rend le nombre de dossiers restant à recalculer au prochain affichage.
 */
export async function rafraichirSuivi({ supabase, user }: Personne): Promise<number> {
  const jour = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const { data: perimes, count, error } = await supabase
    .from("suivi_dossiers")
    .select("dossier_id, revision", { count: "exact" })
    // Une lecture interrompue ne laisse aucune trace : on repasse aussi sur les lectures en cours.
    .or(`perime.eq.true,version.neq.${VERSION},jour.neq.${jour},action.eq.lire`)
    .order("priorite")
    .limit(LOT * LOTS_MAX);
  if (error) throw new Error(`Lecture du suivi impossible : ${error.message}`);

  const lots = Array.from({ length: Math.ceil(perimes.length / LOT) }, (_, i) => perimes.slice(i * LOT, (i + 1) * LOT));
  await Promise.all(
    lots.map(async (lot) => {
      const { data, error: erreurLecture } = await supabase
        .from("dossiers")
        .select(`id, ${EVALUATION_SELECT}`)
        .in("id", lot.map(({ dossier_id }) => dossier_id))
        .overrideTypes<(LigneDossier & { id: string })[], { merge: false }>();
      if (erreurLecture) throw new Error(`Lecture des dossiers impossible : ${erreurLecture.message}`);
      const lignes = data.map((ligne) => ({
        dossier_id: ligne.id,
        // Lue avant les faits : si l'un d'eux change entre-temps, le résumé reste périmé.
        revision: lot.find(({ dossier_id }) => dossier_id === ligne.id)!.revision,
        version: VERSION,
        jour,
        ...evaluer(ligne).suivi,
      }));
      const { error: erreurEcriture } = await supabase.rpc("enregistrer_suivi", signerOrdre("suivi", user.id, { lignes }));
      if (erreurEcriture) throw new Error(`Enregistrement du suivi impossible : ${erreurEcriture.message}`);
    })
  );
  return Math.max(0, (count ?? 0) - perimes.length);
}

/** Une seule remise à jour par affichage : le menu et la liste montrent les mêmes nombres. */
export const suiviAJour = cache(async (): Promise<number> => rafraichirSuivi(await requireEquipe()));

export const PAR_PAGE = 50;
export type Filtres = {
  attendu?: Attendu | readonly Attendu[];
  action?: Action | readonly Action[];
  cabinet?: string;
  responsable?: string;
  recherche?: string;
  /** Le cabinet a lui-même quelque chose à fournir, ou au contraire rien. */
  aVous?: boolean;
  page: number;
};

/** Une page de la file. L'équipe voit tous les cabinets ; un cabinet, ses seuls dossiers. */
export async function lireFile(
  { supabase }: Personne,
  { attendu, action, cabinet, responsable, recherche, aVous, page }: Filtres,
  tri: "priorite" | "cabinet"
): Promise<{ lignes: LigneFile[]; total: number }> {
  let requete = supabase
    .from("file_de_travail")
    .select(
      `id, cabinet_id, ref, formality_type, client_full_name, company_name, created_at, responsable, responsable_nom,
       cabinet, attendu, priorite, action, libelle, nombre, etape, depuis, demandes_cabinet`,
      { count: "exact" }
    );
  if (attendu) requete = requete.in("attendu", typeof attendu === "string" ? [attendu] : attendu);
  if (action) requete = requete.in("action", typeof action === "string" ? [action] : action);
  if (aVous !== undefined) requete = aVous ? requete.gt("demandes_cabinet", 0) : requete.eq("demandes_cabinet", 0);
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (responsable) requete = requete.eq("responsable", responsable);
  // Chaque mot doit être présent, dans n'importe quel ordre.
  for (const mot of (recherche ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
    requete = requete.ilike("recherche", `%${mot.replace(/[%_\\]/g, "\\$&")}%`);
  }
  requete =
    tri === "priorite"
      ? requete.order("priorite").order("depuis")
      : requete.order("demandes_cabinet", { ascending: false }).order("created_at", { ascending: false });
  const debut = (page - 1) * PAR_PAGE;
  const { data, count, error } = await requete
    .order("id")
    .range(debut, debut + PAR_PAGE - 1)
    .overrideTypes<LigneFile[], { merge: false }>();
  // Une page au-delà de la dernière n'est pas une erreur : elle est vide.
  if (error && error.code !== "PGRST103") throw new Error(`Lecture de la file impossible : ${error.message}`);
  return { lignes: data ?? [], total: count ?? 0 };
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
