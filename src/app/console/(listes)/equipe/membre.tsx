"use client";

import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { activerMembreAction } from "@/components/equipe/actions";

export function Membre({ id, nom, actif }: { id: string; nom: string; actif: boolean }) {
  const { run, pending, error } = useAction();
  return (
    <li className={fiche.ligne}>
      <span>
        <b>{nom}</b>
        <small>{actif ? "Accès ouvert" : "Accès retiré"}</small>
        {error ? (
          <span role="alert" className="erreur petit">
            {error}
          </span>
        ) : null}
      </span>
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
    </li>
  );
}
