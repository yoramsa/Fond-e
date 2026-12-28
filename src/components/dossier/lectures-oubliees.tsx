"use client";

import { Icone } from "@/components/ui/icone";
import { pluriel } from "@/lib/format";
import { demanderLecture } from "@/lib/lecture-demande";
import styles from "./fiche.module.css";
import { useAction } from "./use-action";

/**
 * Des documents déposés dont la lecture n'a jamais été demandée (page fermée juste après l'envoi, coupure).
 * Ouvrir une page ne lance jamais le moteur : c'est une personne qui le demande. La base écarte les doublons.
 */
export function LecturesOubliees({ documentIds, seul }: { documentIds: readonly string[]; /** Posé hors du corps de la page. */ seul?: boolean }) {
  const { run, pending, error } = useAction();
  if (documentIds.length === 0) return null;
  const lire = async () => {
    const reponses = await Promise.all(documentIds.map((id) => demanderLecture(id)));
    return reponses.find(({ success }) => !success) ?? { success: true as const };
  };
  return (
    <div className={`avis ambre ${seul ? styles.oubli : ""}`}>
      <Icone nom="clock" />
      <div>
        <p>{pluriel(documentIds.length, "document n'a pas encore été lu", "documents n'ont pas encore été lus")}.</p>
        <button type="button" className="lien" disabled={pending} aria-busy={pending} onClick={() => void run(lire)}>
          Lancer la lecture
        </button>
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
