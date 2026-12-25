"use client";

import { repondreAction, type Reponse } from "./actions";
import styles from "./oui-non.module.css";
import { useAction } from "./use-action";

/** Question fermée : seule une personne peut répondre. */
export function OuiNon({ cible, question, reponse }: { cible: Reponse; question: string; reponse: "oui" | "non" | null }) {
  const { run, pending, error } = useAction();
  return (
    <span className={styles.ouiNon} role="group" aria-label={question}>
      {(["oui", "non"] as const).map((valeur) => (
        <button
          key={valeur}
          type="button"
          className="btn btn2 btnp"
          aria-pressed={reponse === valeur}
          disabled={pending}
          // Le même choix, une seconde fois, retire la réponse.
          onClick={() => void run(() => (reponse === valeur ? repondreAction(cible, true) : repondreAction({ ...cible, valeur })))}
        >
          {valeur === "oui" ? "Oui" : "Non"}
        </button>
      ))}
      {error ? (
        <span role="alert" className="erreur petit">
          {error}
        </span>
      ) : null}
    </span>
  );
}
