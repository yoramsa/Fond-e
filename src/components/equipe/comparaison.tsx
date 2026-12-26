"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { renseignerAction, repondreAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { Apercu } from "@/components/visionneuse/apercu";
import { insecable } from "@/lib/format";
import styles from "./comparaison.module.css";

export type CoteAffiche = {
  origine: string;
  valeur: string;
  document: { url: string; nom: string; page: number; ouvrir: Route } | null;
  /** Question à laquelle cette valeur répond, quand c'est une réponse. */
  question: string | null;
  /** Garder ce côté revient à corriger la réponse de l'autre. */
  remplace: string | null;
};

/** Deux valeurs qui se contredisent, chacune à sa source. Une personne tranche. */
export function ComparaisonPlein({
  dossierId,
  societe,
  cible,
  empreinte,
  titre,
  phrase,
  garder,
  cotes,
  leve,
  position,
  precedent,
  suivant,
  apres,
  corriger,
  demander,
}: {
  dossierId: string;
  societe: string;
  cible: string;
  empreinte: string;
  titre: string;
  phrase: string;
  garder: string;
  cotes: readonly CoteAffiche[];
  leve: boolean;
  position: { rang: number; total: number } | null;
  precedent: Route | null;
  suivant: Route | null;
  apres: Route;
  /** Deux réponses incompatibles : l'une des deux est à corriger, les garder toutes deux n'aurait pas de sens. */
  corriger: Route | null;
  demander: { href: Route; a: string } | null;
}) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const suite = (ok: boolean) => {
    if (ok) router.replace(apres);
  };
  const lever = () => void run(() => repondreAction({ dossierId, documentId: null, cible, empreinte })).then(suite);
  const choix = cotes.some(({ remplace }) => remplace !== null);

  function garderCote({ remplace, valeur }: CoteAffiche) {
    // Garder ce que dit un document corrige la réponse donnée ; garder la réponse accepte l'écart avec le document.
    if (remplace === null) return lever();
    void run(async () => {
      const resultat = await renseignerAction(dossierId, { [remplace]: valeur });
      return resultat.success ? resultat : { success: false, error: resultat.champs?.[remplace] ?? resultat.error };
    }).then(suite);
  }

  return (
    <main className={styles.page}>
      <header className={styles.haut}>
        <Link href={`/equipe/dossiers/${dossierId}` as Route}>
          <Icone nom="arrow-left" />
          {societe}
        </Link>
        {position ? (
          <nav aria-label="Points à régler">
            <span>
              Point {position.rang} sur {position.total}
            </span>
            {precedent ? (
              <Link href={precedent} replace aria-label="Point précédent">
                <Icone nom="caret-left" />
              </Link>
            ) : null}
            {suivant ? (
              <Link href={suivant} replace aria-label="Point suivant">
                <Icone nom="caret-right" />
              </Link>
            ) : null}
          </nav>
        ) : null}
      </header>
      <div className={styles.titre}>
        <h1>{insecable(titre)}</h1>
        <p>{insecable(phrase)}</p>
      </div>
      {error ? (
        <p role="alert" className={`avis rouge ${styles.erreur}`}>
          <Icone nom="warning-circle" />
          {error}
        </p>
      ) : null}
      <div className={styles.cotes}>
        <span className={styles.noeud} aria-hidden="true">
          <Icone nom="arrows-left-right" />
        </span>
        {cotes.map((cote, i) => (
          <section key={i} aria-label={cote.origine}>
            <div className={styles.source}>
              {cote.document ? (
                <Link href={cote.document.ouvrir} aria-label={`Ouvrir : ${cote.document.nom}`}>
                  <Apercu
                    url={cote.document.url}
                    nom={cote.document.nom}
                    page={cote.document.page}
                    reperes={[{ texte: cote.valeur, actif: true }]}
                    largeur={900}
                    cadrer
                  />
                </Link>
              ) : (
                <div className={styles.telephone} aria-hidden="true">
                  <b className="serif">{insecable(cote.question ?? cote.origine)}</b>
                  <p>{cote.valeur}</p>
                </div>
              )}
            </div>
            <div className={styles.corps}>
              <small>{cote.origine}</small>
              <p className={styles.valeur}>
                <mark>{cote.valeur}</mark>
              </p>
              {leve ? null : choix ? (
                <button type="button" className="btn btn1" disabled={pending} onClick={() => garderCote(cote)}>
                  {garder}
                </button>
              ) : cote.document ? (
                <Link href={cote.document.ouvrir} className="btn btn2">
                  Corriger la lecture
                </Link>
              ) : corriger ? (
                <Link href={corriger} className="btn btn1">
                  Corriger ce montant
                </Link>
              ) : null}
            </div>
          </section>
        ))}
      </div>
      <div className={styles.autres}>
        {leve ? (
          <>
            <p>Cette différence a été acceptée par l&apos;équipe.</p>
            <button
              type="button"
              className="lien"
              disabled={pending}
              onClick={() => void run(() => repondreAction({ dossierId, documentId: null, cible, empreinte }, true))}
            >
              Revenir sur cette décision
            </button>
          </>
        ) : (
          <>
            {demander ? (
              <Link href={demander.href} className="lien">
                Demander {demander.a}
              </Link>
            ) : null}
            {corriger ? null : (
              <button type="button" className="lien" disabled={pending} onClick={lever}>
                Les deux sont exactes
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
