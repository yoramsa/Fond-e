"use client";

import { useState } from "react";
import { ajouterEcheanceAction, cocherEcheanceAction, supprimerEcheanceAction } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { formatDate, pluriel } from "@/lib/format";
import type { Echeance } from "@/lib/repertoire";
import styles from "./fiche.module.css";

/** Échéances que le cabinet note lui-même. `proposee` : une date déjà donnée dans un dossier, à suivre en un clic. */
export function Echeances({
  societeId,
  echeances,
  proposee,
  aujourdhui,
}: {
  societeId: string;
  echeances: readonly Echeance[];
  proposee: { libelle: string; le: string; source: string } | null;
  aujourdhui: string;
}) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(false);
  const aFaire = echeances.filter(({ faite_le }) => !faite_le);
  const faites = echeances.filter(({ faite_le }) => faite_le);
  const ligne = ({ id, libelle, le, faite_le }: Echeance) => (
    <li key={id} className={faite_le ? styles.faite : undefined}>
      <label>
        <input type="checkbox" checked={faite_le !== null} disabled={pending} onChange={(event) => void run(() => cocherEcheanceAction(id, event.target.checked))} />
        <span>
          <b>{libelle}</b>
          <small className={!faite_le && le < aujourdhui ? styles.passee : undefined}>
            {formatDate(le)}
            {!faite_le && le < aujourdhui ? ", date dépassée" : ""}
          </small>
        </span>
      </label>
      <button type="button" className={styles.retirer} disabled={pending} aria-label={`Retirer l'échéance ${libelle}`} onClick={() => void run(() => supprimerEcheanceAction(id))}>
        <Icone nom="x" />
      </button>
    </li>
  );
  return (
    <section>
      <div className={styles.titre}>
        <h2>Échéances</h2>
        {ouvert ? null : (
          <button type="button" className="lien" aria-label="Ajouter une échéance" onClick={() => setOuvert(true)}>
            <Icone nom="plus" />
            Ajouter
          </button>
        )}
      </div>
      {aFaire.length > 0 ? <ul className={`${styles.liens} ${styles.echeances}`}>{aFaire.map(ligne)}</ul> : null}
      {faites.length > 0 ? (
        <details className={styles.reste}>
          <summary>{pluriel(faites.length, "échéance faite", "échéances faites")}</summary>
          <ul className={`${styles.liens} ${styles.echeances}`}>{faites.map(ligne)}</ul>
        </details>
      ) : null}
      {proposee ? (
        <p className="petit doux">
          {proposee.libelle} : {formatDate(proposee.le)} ({proposee.source.toLowerCase()}).{" "}
          <button type="button" className="lien" disabled={pending} onClick={() => void run(() => ajouterEcheanceAction(societeId, proposee.libelle, proposee.le))}>
            Suivre cette date
          </button>
        </p>
      ) : null}
      {ouvert ? (
        <form
          className={styles.saisie}
          onSubmit={(event) => {
            event.preventDefault();
            const saisie = new FormData(event.currentTarget);
            void run(() => ajouterEcheanceAction(societeId, String(saisie.get("libelle")), String(saisie.get("le")))).then((ok) => {
              if (ok) ensuite(() => setOuvert(false));
            });
          }}
        >
          <input name="libelle" className="champ" aria-label="Échéance" placeholder="Par exemple, dépôt des comptes" maxLength={200} required autoFocus />
          <input name="le" type="date" className="champ" aria-label="Date" required />
          <div>
            <button type="submit" className="btn btn1 btnp" disabled={pending} aria-busy={pending}>
              Ajouter
            </button>
            <button type="button" className="lien" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
