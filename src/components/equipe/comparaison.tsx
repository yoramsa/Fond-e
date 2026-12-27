"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { renseignerAction, repondreAction, type DocumentActionResult } from "@/components/dossier/actions";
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
  /** Ce que garder ce côté corrige en face. */
  correction: Correction | null;
};
export type Correction =
  | { genre: "reponse"; code: string }
  /** Mal lu : la lecture se corrige. Vraiment écrit ainsi : le document est à redemander. */
  | { genre: "lecture"; documentId: string; cible: string; redemander: { href: Route; label: string } }
  /** Un projet rédigé par Légalgo : l'écarter, corriger l'information qui l'a rempli, puis le refaire. */
  | { genre: "statuts"; documentId: string; ecarter: string; code: string | null };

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
  const [garde, setGarde] = useState<number | null>(null);
  const bon = garde === null ? null : cotes[garde]!;
  const autre = garde === null ? null : cotes[1 - garde]!;

  const renseigner = async (code: string, valeur: string): Promise<DocumentActionResult> => {
    const resultat = await renseignerAction(dossierId, { [code]: valeur });
    return resultat.success ? resultat : { success: false, error: resultat.champs?.[code] ?? resultat.error };
  };

  function garderCote(i: number) {
    const { correction, valeur } = cotes[i]!;
    // Une réponse se corrige seule. Un document demande de dire s'il est mal lu ou s'il est faux.
    if (correction?.genre === "reponse") void run(() => renseigner(correction.code, valeur)).then(suite);
    else setGarde(i);
  }

  const corrigerLecture = ({ documentId, cible }: Extract<Correction, { genre: "lecture" }>, valeur: string) =>
    void run(() => repondreAction({ dossierId, documentId, cible, valeur })).then(suite);

  const refaireStatuts = ({ documentId, ecarter, code }: Extract<Correction, { genre: "statuts" }>, valeur: string) =>
    void run(async () => {
      if (code) {
        const resultat = await renseigner(code, valeur);
        if (!resultat.success) return resultat;
      }
      return repondreAction({ dossierId, documentId, cible: ecarter });
    }).then((ok) => {
      if (ok) router.replace(`/equipe/dossiers/${dossierId}/statuts` as Route);
    });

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
          <section key={i} aria-label={cote.origine} data-garde={garde === null ? undefined : garde === i}>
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
              {leve || garde !== null ? null : cote.correction ? (
                <>
                  <button type="button" className="btn btn1" disabled={pending} onClick={() => garderCote(i)}>
                    {garder}
                  </button>
                  {cote.document ? (
                    <Link href={cote.document.ouvrir} className={`lien ${styles.main}`}>
                      Corriger à la main
                    </Link>
                  ) : null}
                </>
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
      {bon && autre && bon.correction && bon.correction.genre !== "reponse" ? (
        <section className={styles.pourquoi} aria-label="Que corriger ?" ref={(bloc) => bloc?.scrollIntoView({ block: "nearest" })}>
          <h2>{insecable(bon.correction.genre === "statuts" ? "Les statuts sont à refaire" : "L'autre document, que s'est-il passé ?")}</h2>
          <p>
            Vous gardez <b>{bon.valeur}</b>. {autre.origine} : <b>{autre.valeur}</b>.
          </p>
          {bon.correction.genre === "statuts" ? (
            <>
              <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={() => refaireStatuts(bon.correction as Extract<Correction, { genre: "statuts" }>, bon.valeur)}>
                Refaire les statuts
              </button>
              <small>L&apos;ancien projet est écarté, pas supprimé.</small>
            </>
          ) : (
            <>
              <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={() => corrigerLecture(bon.correction as Extract<Correction, { genre: "lecture" }>, bon.valeur)}>
                Légalgo a mal lu, corriger
              </button>
              <small>Le fichier ne change pas : seule la lecture est corrigée.</small>
              <Link href={bon.correction.redemander.href} className="btn btn2">
                {bon.correction.redemander.label}
              </Link>
              <small>Si c&apos;est vraiment écrit ainsi dans le document.</small>
            </>
          )}
          <button type="button" className="lien" disabled={pending} onClick={() => setGarde(null)}>
            Revenir au choix
          </button>
        </section>
      ) : null}
      <div className={styles.autres}>
        {garde !== null ? null : leve ? (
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
