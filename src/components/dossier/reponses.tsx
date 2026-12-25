"use client";

import { useState } from "react";
import { repondreAction, type Reponse } from "./actions";
import shared from "@/app/shared.module.css";
import styles from "./reponses.module.css";
import { useAction } from "./use-action";

const petit = `${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`;

function Erreur({ message }: { message: string | null }) {
  return message ? (
    <span role="alert" className={styles.erreur}>
      {message}
    </span>
  ) : null;
}

/** Question fermée : seule une personne peut répondre. */
export function OuiNon({
  cible,
  question,
  reponse,
}: {
  cible: Reponse;
  question: string;
  reponse: "oui" | "non" | null;
}) {
  const { run, pending, error } = useAction();
  if (reponse) {
    return (
      <span className={styles.ligne}>
        <span className={styles.note}>Réponse : {reponse}</span>
        <button
          type="button"
          className={styles.lien}
          disabled={pending}
          aria-label={`Modifier la réponse : ${question}`}
          onClick={() => void run(() => repondreAction(cible, true))}
        >
          Modifier
        </button>
        <Erreur message={error} />
      </span>
    );
  }
  return (
    <span className={styles.ligne} role="group" aria-label={question}>
      {(["oui", "non"] as const).map((valeur) => (
        <button
          key={valeur}
          type="button"
          className={petit}
          disabled={pending}
          onClick={() => void run(() => repondreAction({ ...cible, valeur }))}
        >
          {valeur === "oui" ? "Oui" : "Non"}
        </button>
      ))}
      <Erreur message={error} />
    </span>
  );
}

/** Lève un doute après vérification, ou annule cette vérification. */
export function Verifier({
  cible,
  leve,
  label,
  fait = "Vérifié par une personne",
  annuler = "Annuler",
}: {
  cible: Reponse;
  leve: boolean;
  label: string;
  fait?: string;
  annuler?: string;
}) {
  const { run, pending, error } = useAction();
  return (
    <span className={styles.ligne}>
      {leve ? <span className={styles.note}>{fait}</span> : null}
      <button
        type="button"
        className={leve ? styles.lien : petit}
        disabled={pending}
        onClick={() => void run(() => repondreAction(cible, leve))}
      >
        {leve ? annuler : label}
      </button>
      <Erreur message={error} />
    </span>
  );
}

/** Confirme, corrige ou complète une information lue. */
export function CorrigerValeur({
  cible,
  label,
  valeurLue,
  corrige,
  doute,
}: {
  cible: Reponse;
  label: string;
  valeurLue: string | null;
  corrige: boolean;
  doute: boolean;
}) {
  const { run, pending, error } = useAction();
  const [saisie, setSaisie] = useState<string | null>(null);

  if (saisie !== null) {
    return (
      <form
        className={styles.ligne}
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => repondreAction({ ...cible, valeur: saisie })).then((ok) => {
            if (ok) setSaisie(null);
          });
        }}
      >
        <input
          className={styles.champ}
          aria-label={label}
          value={saisie}
          maxLength={300}
          required
          autoFocus
          onChange={(event) => setSaisie(event.target.value)}
        />
        <button type="submit" className={petit} disabled={pending}>
          Enregistrer
        </button>
        <button type="button" className={styles.lien} onClick={() => setSaisie(null)}>
          Annuler
        </button>
        <Erreur message={error} />
      </form>
    );
  }

  return (
    <span className={styles.ligne}>
      {doute && valeurLue ? (
        <button
          type="button"
          className={petit}
          disabled={pending}
          aria-label={`Confirmer : ${label}`}
          onClick={() => void run(() => repondreAction({ ...cible, valeur: valeurLue }))}
        >
          Confirmer
        </button>
      ) : null}
      <button
        type="button"
        className={styles.lien}
        aria-label={`${valeurLue ? "Corriger" : "Saisir"} : ${label}`}
        onClick={() => setSaisie(valeurLue ?? "")}
      >
        {valeurLue ? "Corriger" : "Saisir"}
      </button>
      {corrige ? (
        <button
          type="button"
          className={styles.lien}
          disabled={pending}
          onClick={() => void run(() => repondreAction(cible, true))}
        >
          Revenir à la lecture
        </button>
      ) : null}
      <Erreur message={error} />
    </span>
  );
}
