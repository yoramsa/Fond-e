"use client";

import { useState } from "react";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { activerMembreAction, debloquerSecondFacteurAction } from "@/components/equipe/actions";
import styles from "./membre.module.css";

/** `actif` absent : administrateur, dont l'accès ne se retire pas ici. `protege` : date d'installation du téléphone. */
export function Membre({ id, nom, moi, actif, protege }: { id: string; nom: string; moi: boolean; actif?: boolean; protege: string | null }) {
  const { run, pending, error } = useAction();
  const [confirmer, setConfirmer] = useState(false);
  return (
    <li className={`${fiche.ligne} ${styles.ligne}`}>
      <span>
        <b>
          {nom}
          {moi ? " (vous)" : ""}
        </b>
        <small>
          {actif === undefined ? "" : actif ? "Accès ouvert. " : "Accès retiré. "}
          {protege ? `Téléphone installé le ${protege}` : "Téléphone pas encore installé"}
        </small>
        {confirmer ? (
          <small role="status">
            {moi ? "Vous serez déconnecté et installerez" : "Vérifiez d'abord que la demande vient bien de cette personne. Elle sera déconnectée et installera"} un nouveau
            téléphone à la prochaine connexion.
          </small>
        ) : null}
        {error ? (
          <span role="alert" className="erreur petit">
            {error}
          </span>
        ) : null}
      </span>
      <span className={styles.actions}>
        {protege && !confirmer ? (
          <button type="button" className="lien" disabled={pending} aria-label={`Téléphone perdu ou changé : ${nom}`} onClick={() => setConfirmer(true)}>
            Téléphone perdu ou changé
          </button>
        ) : null}
        {confirmer ? (
          <>
            <button type="button" className="lien" disabled={pending} onClick={() => setConfirmer(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn2 btnp"
              disabled={pending}
              aria-busy={pending}
              onClick={() => void run(() => debloquerSecondFacteurAction(id)).then(() => setConfirmer(false))}
            >
              Retirer ce téléphone
            </button>
          </>
        ) : actif !== undefined ? (
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            className="btn btn2 btnp"
            aria-label={`${actif ? "Retirer" : "Rétablir"} l'accès de ${nom}`}
            onClick={() => void run(() => activerMembreAction(id, !actif))}
          >
            {actif ? "Retirer l'accès" : "Rétablir l'accès"}
          </button>
        ) : null}
      </span>
    </li>
  );
}
