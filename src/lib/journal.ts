import type { JournalRow } from "@/components/journal/journal";
import { precisionEvenement } from "@/lib/engine/journal";

/** Colonnes lues par la supervision, et leur mise en forme pour l'affichage. */
export const COLONNES_JOURNAL =
  "id, cabinet_id, category, actor_type, event_type, message_human, detail, created_at, dossiers(formality_type)";
export const COLONNES_SIGNALEMENTS = "id, cabinet_id, filename, size_bytes, erreur, created_at";

export type LigneJournal = Pick<JournalRow, "id" | "category" | "message_human" | "detail" | "created_at"> & {
  cabinet_id: string;
  actor_type: "utilisateur" | "systeme";
  event_type: string;
  dossiers: { formality_type: string } | null;
};

export function ligneJournal(evenement: LigneJournal): JournalRow {
  return {
    ...evenement,
    auteur: evenement.actor_type === "systeme" ? "Légalgo" : "Cabinet",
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
