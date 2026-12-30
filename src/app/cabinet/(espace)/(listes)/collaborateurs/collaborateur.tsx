"use client";

import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { modifierCollaborateurAction } from "@/components/equipe/actions";
import styles from "./collaborateur.module.css";

export type MembreDuCabinet = { user_id: string; nom: string | null; role: "admin" | "agent"; actif: boolean };

export function Collaborateur({ membre: { user_id, nom, role, actif }, moi, modifiable }: { membre: MembreDuCabinet; moi: boolean; modifiable: boolean }) {
  const { run, pending, error } = useAction();
  const qui = nom ?? "Collaborateur";
  const changer = (nouveau: typeof role, ouvert: boolean) => void run(() => modifierCollaborateurAction(user_id, nouveau, ouvert));
  return (
    <li className={`${fiche.ligne} ${styles.ligne}`}>
      <span>
        <b>
          {qui}
          {moi ? " (vous)" : ""}
        </b>
        <small>{actif ? (role === "admin" ? "Responsable" : "Collaborateur") : "Accès retiré"}</small>
        {error ? (
          <span role="alert" className="erreur petit">
            {error}
          </span>
        ) : null}
      </span>
      {modifiable && !moi ? (
        <span className={styles.actions}>
          {actif ? (
            <button type="button" className="lien" disabled={pending} aria-label={`${role === "admin" ? "Rendre simple collaborateur" : "Nommer responsable"} : ${qui}`} onClick={() => changer(role === "admin" ? "agent" : "admin", true)}>
              {role === "admin" ? "Rendre simple collaborateur" : "Nommer responsable"}
            </button>
          ) : null}
          <button type="button" className="btn btn2 btnp" disabled={pending} aria-busy={pending} aria-label={`${actif ? "Retirer" : "Rétablir"} l'accès de ${qui}`} onClick={() => changer(role, !actif)}>
            {actif ? "Retirer l'accès" : "Rétablir l'accès"}
          </button>
        </span>
      ) : null}
    </li>
  );
}
