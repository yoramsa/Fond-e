"use client";

import shared from "@/app/shared.module.css";
import { useAction } from "@/components/dossier/use-action";
import { activerMembreAction } from "@/components/equipe/actions";
import styles from "@/components/equipe/equipe.module.css";

export function Membre({ id, nom, actif }: { id: string; nom: string; actif: boolean }) {
  const { run, pending, error } = useAction();
  return (
    <li className={styles.element}>
      <span className={styles.corps}>
        <span className={styles.libelle}>{nom}</span>
        <span className={styles.texte}>{actif ? "Accès ouvert" : "Accès retiré"}</span>
        {error ? (
          <span role="alert" className={styles.erreur}>
            {error}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        disabled={pending}
        className={`${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`}
        aria-label={`${actif ? "Retirer" : "Rétablir"} l'accès de ${nom}`}
        onClick={() => void run(() => activerMembreAction(id, !actif))}
      >
        {actif ? "Retirer l'accès" : "Rétablir l'accès"}
      </button>
    </li>
  );
}
