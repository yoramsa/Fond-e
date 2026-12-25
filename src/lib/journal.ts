import type { JournalRow } from "@/components/journal/journal";
import { precisionEvenement } from "@/lib/engine/journal";

/** Colonnes lues par la supervision, et leur mise en forme pour l'affichage. */
export const COLONNES_JOURNAL =
  "id, cabinet_id, category, actor_type, actor_role, event_type, message_human, detail, created_at, dossiers(formality_type)";
export const COLONNES_SIGNALEMENTS = "id, cabinet_id, filename, size_bytes, erreur, created_at";

export type LigneJournal = Pick<JournalRow, "id" | "category" | "message_human" | "detail" | "created_at"> & {
  cabinet_id: string | null;
  actor_type: "utilisateur" | "systeme";
  /** Rôle constaté par la base. Vide avant la phase 3, où seul un cabinet pouvait agir. */
  actor_role: keyof typeof AUTEUR | null;
  event_type: string;
  dossiers: { formality_type: string } | null;
};

const AUTEUR = {
  cabinet: "Cabinet",
  equipe: "Équipe Légalgo",
  administration: "Administration",
  client: "Client",
  systeme: "Légalgo",
  utilisateur: "Utilisateur",
} as const;

export function ligneJournal(evenement: LigneJournal): JournalRow {
  return {
    ...evenement,
    auteur: AUTEUR[evenement.actor_role ?? (evenement.actor_type === "systeme" ? "systeme" : "cabinet")],
    precision: precisionEvenement(evenement, evenement.dossiers?.formality_type ?? null),
  };
}

type LigneSignalement = {
  id: string;
  filename: string;
  size_bytes: number | null;
  erreur: string | null;
  created_at: string;
};

export function ligneSignalement({ id, filename, size_bytes, erreur, created_at }: LigneSignalement): JournalRow {
  return {
    id,
    category: "systeme",
    auteur: "Signalé par le navigateur",
    message_human: `L'envoi du document « ${filename} » n'a pas abouti. Il peut être relancé.`,
    detail: { size_bytes, erreur },
    created_at,
  };
}
