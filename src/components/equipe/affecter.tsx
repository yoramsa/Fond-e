"use client";

import { useAction } from "@/components/dossier/use-action";
import { affecterCabinetAction, affecterDossierAction } from "./actions";
import styles from "./affecter.module.css";

/** Responsable d'un dossier, ou interlocuteur d'un cabinet. */
export function Affecter({
  sujet,
  id,
  valeur,
  membres,
  label,
}: {
  sujet: "dossier" | "cabinet";
  id: string;
  valeur: string | null;
  membres: readonly { user_id: string; nom: string }[];
  label: string;
}) {
  const { run, pending, error } = useAction();
  const affecter = sujet === "dossier" ? affecterDossierAction : affecterCabinetAction;
  return (
    <>
      <select
        className={styles.select}
        aria-label={label}
        disabled={pending}
        value={membres.some(({ user_id }) => user_id === valeur) ? (valeur ?? "") : ""}
        onChange={(event) => {
          const membre = event.target.value;
          void run(() => affecter(id, membre));
        }}
      >
        <option value="" disabled>
          À désigner
        </option>
        {membres.map(({ user_id, nom }) => (
          <option key={user_id} value={user_id}>
            {nom}
          </option>
        ))}
      </select>
      {error ? (
        <span role="alert" className={styles.erreur}>
          {error}
        </span>
      ) : null}
    </>
  );
}
