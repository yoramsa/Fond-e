/**
 * Le dépôt à l'INPI, les demandes du greffe et la remise au cabinet. Légalgo n'est relié à aucun organisme :
 * ces faits sont notés par une personne de l'équipe, et la base refuse ceux qui ne se suivent pas.
 */
export type Regularisation = { id: string; recue_le: string; objectif_le: string; motif: string; repondue_le: string | null; reponse: string | null };
export type Depot = {
  id: string;
  reference: string;
  depose_le: string;
  etat: "en_cours" | "accepte" | "rejete";
  decide_le: string | null;
  motif: string | null;
  /** La preuve remise par le Guichet unique. Un nouveau dépôt a la sienne. */
  document_id: string | null;
  created_at: string;
  regularisations: Regularisation[];
};
export type Cloture = { id: string; documents: string[]; cloture_le: string; rouverte_le: string | null; motif: string | null };
/** Un client n'en a pas connaissance : elles peuvent manquer. */
export type Instruction = { depots?: readonly Depot[]; clotures?: readonly Cloture[] };

/** Le dépôt qui compte : un rejet oblige à déposer de nouveau. */
export const depotActif = ({ depots }: Instruction): Depot | null => depots?.find(({ etat }) => etat !== "rejete") ?? null;
export const demandeDuGreffe = (dossier: Instruction): Regularisation | null =>
  depotActif(dossier)?.regularisations.find(({ repondue_le }) => !repondue_le) ?? null;
export const clotureActive = ({ clotures }: Instruction): Cloture | null => clotures?.find(({ rouverte_le }) => !rouverte_le) ?? null;
