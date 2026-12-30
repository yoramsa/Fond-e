import type { SupabaseClient } from "@supabase/supabase-js";
import type { Destinataire } from "@/lib/engine/demandes";
import { formatDate, formatHeure } from "@/lib/format";

/** Où en est l'e-mail d'une demande. Chaque date est un fait : aucune n'est déduite d'une autre. */
export type Courrier = {
  demande_id: string;
  destinataire: Destinataire;
  /** `null` : aucun e-mail n'a pu être préparé. */
  etat: "preparee" | "en_cours" | "envoyee" | "remise" | "echec" | "incertaine" | null;
  rang: number | null;
  envoyee_le: string | null;
  remise_le: string | null;
  echec_le: string | null;
  repondue_le: string | null;
  relances: "attente" | "active" | "pause" | "terminee" | "epuisee" | "arretee";
  motif_relances: string | null;
  relances_faites: number;
  prochaine_le: string | null;
  /** Équipe seulement. */
  adresse: string | null;
  motif: string | null;
  /** Parti en mode essai, vers une adresse de test. */
  essai: boolean;
};
export type Collaborateur = { user_id: string; nom: string; choisi: boolean };
export type ReglagesCourrier = { mode: "manuel" | "actif" | "suspendu"; relances_client: number[]; relances_cabinet: number[]; essai: boolean; adresses_essai: string[]; plafond_jour: number };

export const ETATS_ENVOIS = {
  manuel: { titre: "Pas en service", texte: "Aucun e-mail ne part de Légalgo. L'équipe copie ses messages et les envoie elle-même." },
  actif: { titre: "En service", texte: "Les demandes validées partent par e-mail, puis les relances suivent les délais." },
  suspendu: { titre: "Tout est suspendu", texte: "Aucun e-mail ne part. Les demandes validées sont gardées et partiront à la reprise." },
} as const;

export async function lireCourriers(supabase: SupabaseClient, dossierId: string): Promise<Map<string, Courrier>> {
  const { data, error } = await supabase.rpc("courriers_du_dossier", { p_dossier_id: dossierId });
  if (error) throw new Error(`Lecture des e-mails impossible : ${error.message}`);
  return new Map((data as Courrier[]).map((courrier) => [courrier.demande_id, courrier]));
}

export async function lireCollaborateurs(supabase: SupabaseClient, dossierId: string): Promise<Collaborateur[]> {
  const { data, error } = await supabase.rpc("collaborateurs", { p_dossier_id: dossierId });
  if (error) throw new Error(`Lecture des collaborateurs impossible : ${error.message}`);
  return data as Collaborateur[];
}

export async function lireReglagesCourrier(supabase: SupabaseClient): Promise<ReglagesCourrier> {
  const { data, error } = await supabase
    .from("reglages_courrier")
    .select("mode, relances_client, relances_cabinet, essai, adresses_essai, plafond_jour")
    .single<ReglagesCourrier>();
  if (error) throw new Error(`Lecture des réglages impossible : ${error.message}`);
  return data;
}

const jour = (iso: string) => `le ${formatDate(iso)}`;
const jourHeure = (iso: string) => `${jour(iso)} à ${formatHeure(iso)}`;

const ATTENTES: Record<string, string> = {
  plafond_atteint: " Le nombre d'e-mails du jour est atteint : il partira le prochain jour ouvré.",
  quota_epuise: " Le service d'envoi a atteint son quota : il partira le prochain jour ouvré.",
};

/** L'e-mail qui annonce la fin au cabinet. `null` : aucun n'a été préparé depuis la dernière clôture. */
export async function lireAnnonceDeFin(supabase: SupabaseClient, dossierId: string): Promise<{ texte: string; aFaire: boolean } | null> {
  const { data, error } = await supabase
    .from("communications")
    .select("etat, motif, envoyee_le, remise_le, essai")
    .eq("dossier_id", dossierId)
    .eq("genre", "fin")
    .order("preparee_le", { ascending: false })
    .limit(1)
    .maybeSingle<Pick<Courrier, "motif" | "envoyee_le" | "remise_le" | "essai"> & { etat: Exclude<Courrier["etat"], null> | "annulee" }>();
  if (error) throw new Error(`Lecture de l'e-mail de fin impossible : ${error.message}`);
  if (!data) return null;
  if (data.etat === "annulee") {
    return data.motif === "hors_essai" ? { texte: "E-mail non envoyé : l'adresse du cabinet ne fait pas partie des essais.", aFaire: true } : null;
  }
  return { texte: direEnvoi({ ...data, etat: data.etat, rang: null }), aFaire: data.etat === "echec" || data.etat === "incertaine" };
}

/** Le dernier e-mail, en une phrase. « Remis » n'est dit que si le serveur du destinataire l'a accepté. */
export function direEnvoi({ etat, rang, envoyee_le, remise_le, essai, motif }: Pick<Courrier, "etat" | "rang" | "envoyee_le" | "remise_le" | "essai" | "motif">): string {
  const quoi = `${rang ? `Relance n° ${rang}` : "E-mail"}${essai ? " d'essai" : ""}`;
  const e = rang ? "e" : "";
  switch (etat) {
    case "remise":
      return `${quoi} envoyé${e} ${jourHeure(envoyee_le!)}, remis${e} ${jour(remise_le!)}.`;
    case "envoyee":
      return `${quoi} envoyé${e} ${jourHeure(envoyee_le!)}.`;
    case "preparee":
    case "en_cours":
      return `${quoi} préparé${e}, pas encore envoyé${e}.${(motif && ATTENTES[motif]) ?? ""}`;
    case "echec":
      return `${quoi} non remis${e}.`;
    case "incertaine":
      return `${quoi} interrompu${e} : on ne sait pas s'il est parti.`;
    case null:
      return "Aucun e-mail envoyé.";
  }
}

const ARRETS: Record<string, string> = {
  autorisation_retiree: "Relances arrêtées : le cabinet a retiré son autorisation.",
  lien_ferme: "Relances arrêtées : le lien ne fonctionne plus.",
  hors_essai: "Relances arrêtées : cette adresse ne fait pas partie des essais.",
  retour_au_manuel: "Relances arrêtées : les e-mails automatiques ne sont plus en service.",
};

/** Ce qui vient ensuite. Vide quand il n'y a plus rien à attendre. */
export function direSuite({ relances, motif_relances, prochaine_le, repondue_le, relances_faites }: Courrier): string {
  const debut = repondue_le ? `Réponse reçue ${jour(repondue_le)}, incomplète. ` : "";
  switch (relances) {
    case "active":
      if (prochaine_le) return `${debut}Prochaine relance ${jour(prochaine_le)}.`;
      return relances_faites > 0 ? `${debut}Toutes les relances sont parties.` : debut.trim();
    case "pause":
      return motif_relances === "reponse_email" ? "Relances suspendues : une réponse est arrivée par e-mail." : `${debut}Relances en pause.`;
    case "epuisee":
      return `${debut}Toutes les relances sont parties.`;
    case "arretee":
      return (motif_relances && ARRETS[motif_relances]) ?? "Relances arrêtées.";
    default:
      return "";
  }
}
