import type { Route } from "next";
import Link from "@/components/ui/lien";
import { Coche } from "@/components/ui/coche";
import { Icone } from "@/components/ui/icone";
import type { ElementAffiche } from "@/lib/engine/demandes";
import styles from "./fin.module.css";

export type Suite = {
  /** Où en est la formalité elle-même, d'après le moteur. */
  etape: string;
  /** La société existe : son Kbis est accepté. */
  creee: boolean;
  terminee: boolean;
  lecture: boolean;
  pour: "client" | "cabinet";
};

/**
 * Deux choses à ne pas confondre : la personne a fini de répondre, la formalité continue.
 * Rien n'est annoncé tant que le serveur n'a pas tout confirmé.
 */
export function Fin({
  titreRef,
  suite,
  enAttente,
  restants,
  facultatifs,
  documents,
  quitter,
  liste,
  onReprendre,
}: {
  titreRef: React.Ref<HTMLHeadingElement>;
  suite: Suite;
  enAttente: boolean;
  restants: readonly string[];
  facultatifs: number;
  documents: readonly ElementAffiche[];
  quitter?: Route;
  liste: React.ReactNode;
  onReprendre: () => void;
}) {
  if (enAttente) {
    return (
      <div className={styles.attente} role="status">
        <span className="tourne" />
        <h1 ref={titreRef} tabIndex={-1}>
          Vos réponses partent
        </h1>
        <p>Gardez cette page ouverte encore un instant.</p>
      </div>
    );
  }
  if (restants.length > 0) {
    return (
      <div className={styles.pause}>
        <h1 ref={titreRef} tabIndex={-1}>
          {restants.length === 1 ? "Il reste 1 élément" : `Il reste ${restants.length} éléments`}
        </h1>
        <p>Le reste est bien gardé. Revenez quand vous voulez, avec {suite.pour === "client" ? "le même lien" : "cette même page"}.</p>
        {liste}
        <button type="button" className="btn btn1" onClick={onReprendre}>
          Reprendre
        </button>
      </div>
    );
  }

  const aVerifier = documents.some(({ etat }) => etat !== "accepte");
  return (
    <div className={styles.fin}>
      <div className={styles.fait}>
        <span className={styles.coche}>
          <Coche sombre />
        </span>
        <h1 ref={titreRef} tabIndex={-1}>
          {suite.pour === "client" ? "Votre part est terminée" : "Vos réponses sont envoyées"}
        </h1>
        <p>Nous avons tout reçu, merci. Vous n&apos;avez rien d&apos;autre à faire pour l&apos;instant.</p>
      </div>

      <section className={styles.suite} aria-label="La formalité">
        {suite.terminee ? (
          <h2>La formalité est terminée.</h2>
        ) : (
          <>
            <h2>La formalité, elle, continue</h2>
            <ol>
              <li className={styles.ok}>
                <Icone nom="check-circle-fill" />
                <span>
                  <b>{suite.pour === "client" ? "Vos réponses" : "Les réponses du cabinet"}</b>
                  Reçues
                </span>
              </li>
              <li className={styles.cours}>
                <Icone nom={suite.lecture ? "waveform" : "magnifying-glass"} />
                <span>
                  <b>Légalgo s&apos;en occupe</b>
                  {suite.lecture
                    ? "Lecture de votre document en cours"
                    : aVerifier
                      ? "Vérification de vos réponses et de votre document"
                      : suite.creee
                        ? "Dernières vérifications"
                        : `Étape en cours : ${suite.etape.toLowerCase()}`}
                </span>
              </li>
              <li>
                <Icone nom="seal-check" />
                <span>
                  <b>{suite.creee ? "La société est créée" : "La société sera créée"}</b>
                  {suite.creee ? "Légalgo réunit les derniers documents" : "Quand le greffe aura accepté le dossier"}
                </span>
              </li>
            </ol>
          </>
        )}
      </section>

      {facultatifs > 0 ? (
        <button type="button" className="lien" onClick={onReprendre}>
          {facultatifs === 1 ? "Répondre à la question facultative" : `Répondre aux ${facultatifs} questions facultatives`}
        </button>
      ) : null}
      {quitter ? (
        <Link href={quitter} className="btn btn1">
          Revenir au dossier
        </Link>
      ) : (
        <p className={styles.lien}>
          <Icone nom="link-simple" />
          Gardez votre lien : s&apos;il manque quelque chose, ce sera affiché ici. Vous pouvez fermer cette page.
        </p>
      )}
      <details className={styles.details}>
        <summary>Modifier une réponse</summary>
        {liste}
      </details>
    </div>
  );
}
