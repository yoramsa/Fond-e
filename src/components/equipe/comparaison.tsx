"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { repondreAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { Apercu } from "@/components/visionneuse/apercu";
import { insecable } from "@/lib/format";
import { corrigerAction, type ResultatCorrection } from "./actions";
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
export type Correction = {
  /** Tout ce qui portera la valeur gardée, y compris ce qui n'est pas à l'écran. */
  sources: { titre: string; detail: string }[];
  /** La valeur est vraiment écrite dans le document : il est à redemander. */
  redemander: { href: Route; label: string } | null;
};

/** Montre le panneau quand il apparaît, sans suivre ses changements. */
const panneau = (bloc: HTMLElement | null) => bloc?.scrollIntoView({ block: "nearest" });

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
  const [garde, setGarde] = useState<0 | 1 | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState<ResultatCorrection | null>(null);
  const bon = garde === null ? null : cotes[garde]!;
  const autre = garde === null ? null : cotes[1 - garde]!;

  // La page n'est pas rechargée ici : la contradiction n'existe plus, le message de réussite disparaîtrait avec elle.
  async function corrigerTout() {
    if (garde === null || envoi) return;
    setEnvoi(true);
    setResultat(null);
    const recu = await corrigerAction(dossierId, cible, empreinte, garde).catch(
      (): ResultatCorrection => ({ success: false, error: "Connexion interrompue. Réessayez." })
    );
    setResultat(recu);
    setEnvoi(false);
    if (recu.success) window.scrollTo(0, 0);
  }

  if (resultat?.success && bon) {
    return (
      <main className={`${styles.page} ${styles.reussi}`} role="status">
        <Icone nom="check-circle-fill" />
        <h1>C&apos;est corrigé</h1>
        <p>
          <mark>{bon.valeur}</mark>
        </p>
        <p>
          {insecable("Cette valeur est maintenant retenue partout dans le dossier.")}
          {resultat.refaire ? " L'ancien projet de statuts est écarté : il reste à le refaire." : null}
        </p>
        <Link href={resultat.suite.href} replace className="btn btna">
          {resultat.suite.label}
          <Icone nom="arrow-right" />
        </Link>
        {resultat.suite.href === `/equipe/dossiers/${dossierId}` ? null : (
          <Link href={`/equipe/dossiers/${dossierId}` as Route} replace className="lien">
            Revenir au dossier
          </Link>
        )}
      </main>
    );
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
                  <button type="button" className="btn btn1" disabled={pending} onClick={() => setGarde(i === 0 ? 0 : 1)}>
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
      {bon?.correction && autre ? (
        <section className={styles.pourquoi} aria-label="Que corriger ?" ref={panneau}>
          <h2>{insecable("Corriger l'autre valeur ?")}</h2>
          <p>
            <b>{autre.valeur}</b> sera remplacé par <b>{bon.valeur}</b> dans :
          </p>
          <ul>
            {bon.correction.sources.map(({ titre: source, detail }, i) => (
              <li key={i}>
                <b>{source}</b>
                <small>{detail}</small>
              </li>
            ))}
          </ul>
          {resultat && !resultat.success ? (
            <p role="alert" className="avis rouge">
              <Icone nom="warning-circle" />
              {resultat.error}
            </p>
          ) : null}
          <button type="button" className="btn btn1" disabled={envoi} aria-busy={envoi} onClick={() => void corrigerTout()}>
            Corriger
          </button>
          <small>Les fichiers ne changent pas : seule la lecture de Légalgo est corrigée.</small>
          {bon.correction.redemander ? (
            <>
              <Link href={bon.correction.redemander.href} className="btn btn2">
                {bon.correction.redemander.label}
              </Link>
              <small>Si c&apos;est vraiment écrit ainsi dans le document.</small>
            </>
          ) : null}
          <button
            type="button"
            className="lien"
            disabled={envoi}
            onClick={() => {
              setGarde(null);
              setResultat(null);
            }}
          >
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
