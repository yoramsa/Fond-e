"use client";

import { useId, useState } from "react";
import { useAction } from "@/components/dossier/use-action";
import { corrigerEmailAction } from "./actions";
import styles from "./courrier.module.css";

/** Une nouvelle adresse coupe l'ancien lien : il a pu arriver chez quelqu'un d'autre. */
export function CorrigerEmail({ dossierId, email, ouvertDabord = false }: { dossierId: string; email: string; ouvertDabord?: boolean }) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(ouvertDabord);
  const [saisie, setSaisie] = useState(email);
  const id = useId();
  if (!ouvert) {
    return (
      <p className={styles.adresse}>
        <span>{email}</span>
        <button type="button" className="lien" onClick={() => setOuvert(true)}>
          Corriger l&apos;adresse
        </button>
      </p>
    );
  }
  return (
    <form
      className={styles.formulaire}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => corrigerEmailAction(dossierId, saisie)).then((ok) => {
          if (ok) ensuite(() => setOuvert(false));
        });
      }}
    >
      <label htmlFor={id}>Adresse e-mail du client</label>
      <input id={id} className="champ" type="email" required autoComplete="off" value={saisie} onChange={(event) => setSaisie(event.target.value)} />
      <p className="doux">Son ancien lien cessera de fonctionner. Il en recevra un nouveau à cette adresse.</p>
      <div className={styles.gestes}>
        <button type="submit" className="btn btn1 btnp" disabled={pending || saisie.trim().toLowerCase() === email.toLowerCase()} aria-busy={pending}>
          Enregistrer l&apos;adresse
        </button>
        {ouvertDabord ? null : (
          <button type="button" className="lien" onClick={() => setOuvert(false)}>
            Annuler
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </form>
  );
}
