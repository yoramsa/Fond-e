/**
 * Ce que Légalgo attend d'un prestataire d'e-mails, et rien de plus. En changer, c'est écrire un autre
 * fichier comme `simulateur.ts` : ni la base, ni la file, ni les écrans ne connaissent son nom.
 */
export type Courriel = {
  /** Identifiant de l'envoi. Le même à chaque nouvel essai : c'est la clé qui évite les doublons. */
  id: string;
  destinataire: string;
  /** « Légalgo, pour le compte de Cabinet Lumière ». L'adresse, elle, est celle de Légalgo. */
  expediteur: { nom: string; adresse: string };
  /** Vide tant que les réponses par e-mail ne sont pas reçues automatiquement. */
  repondreA: string | null;
  sujet: string;
  texte: string;
  html: string;
};

export type Issue =
  | { issue: "acceptee"; reference: string | null }
  /** Inutile d'insister : adresse mal formée, message refusé. */
  | { issue: "refusee"; motif: Motif }
  /** Refus franc et passager : l'e-mail n'est pas parti, on réessaiera. */
  | { issue: "reportee"; motif: Motif }
  /** Pas de réponse : il est peut-être parti. */
  | { issue: "inconnue" };

/** Des codes, jamais le texte du prestataire : il pourrait contenir une adresse. */
export type Motif = "adresse_invalide" | "refus_prestataire" | "prestataire_indisponible" | "trop_d_envois";

export type Evenement = {
  /** Identifiant donné par le prestataire : le même événement reçu deux fois ne compte qu'une fois. */
  evenement_id: string;
  communication_id: string | null;
  reference: string | null;
  type: "remise" | "refusee" | "retardee" | "plainte" | "reponse" | "reponse_automatique";
  motif: string | null;
  survenu_le: string;
};

export type Prestataire = {
  nom: string;
  /** Combien de temps il reconnaît un envoi déjà fait. Au-delà, un essai sans réponse n'est jamais relancé seul. */
  memoireMinutes: number;
  envoyer(courriel: Courriel, signal: AbortSignal): Promise<Issue>;
  /** `null` : l'appel n'est pas authentifié. `corps` : le texte exact reçu, celui que la signature couvre. */
  lireEvenements(entetes: Headers, corps: string): Promise<Evenement[] | null>;
};
