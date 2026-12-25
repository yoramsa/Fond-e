import type { ComparaisonEvaluee, ControleEvalue } from "@/lib/engine/evaluation";
import styles from "./controles.module.css";
import { OuiNon, Verifier } from "./reponses";

/** Où écrire les réponses ; null en lecture seule. */
export type Edition = { dossierId: string } | null;

const SYMBOLE = { conforme: "✓", a_verifier: "?", ecart: "!" } as const;
const LIBELLE = { conforme: "Conforme", a_verifier: "À vérifier", ecart: "Écart" } as const;

function Reponse({
  controle,
  documentId,
  edition,
}: {
  controle: ControleEvalue;
  documentId: string | null;
  edition: NonNullable<Edition>;
}) {
  const cible = { ...edition, documentId, cible: controle.cible, empreinte: controle.empreinte };
  if (controle.ouiNon !== undefined) {
    return <OuiNon cible={cible} question={controle.titre} reponse={controle.ouiNon} />;
  }
  if (controle.statut === "conforme") return null;
  if (controle.regle.id === "CTL-VALEURS") {
    return <span className={styles.regle}>Confirmez ou corrigez ces valeurs ci-dessous.</span>;
  }
  return (
    <Verifier
      cible={cible}
      leve={controle.leve}
      label={controle.regle.id === "CTL-TYPE" ? "C'est bien ce type" : "J'ai vérifié"}
    />
  );
}

export function Controles({
  controles,
  documentId,
  edition,
}: {
  controles: readonly (ControleEvalue | ComparaisonEvaluee)[];
  documentId: string | null;
  edition: Edition;
}) {
  return (
    <ul className={styles.liste}>
      {controles.map((controle) => {
        const statut = controle.leve ? "conforme" : controle.statut;
        return (
          <li key={controle.cible} className={styles.controle}>
            <span className={`${styles.symbole} ${styles[statut]}`} role="img" aria-label={LIBELLE[statut]}>
              {SYMBOLE[statut]}
            </span>
            <div className={styles.corps}>
              <span className={styles.titre}>{controle.titre}</span>
              <span className={styles.explication}>{controle.explication}</span>
              {"elements" in controle ? (
                <dl className={styles.elements}>
                  {controle.elements.map(({ origine, valeur }, index) => (
                    <div key={index}>
                      <dt>{origine}</dt>
                      <dd>{valeur}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {edition ? (
                <Reponse controle={controle} documentId={documentId} edition={edition} />
              ) : (
                <span className={styles.regle}>
                  {controle.regle.id} v{controle.regle.version}
                  {controle.leve ? " · vérifié par une personne" : ""}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Comparaisons({
  comparaisons,
  edition,
  titre = "Cohérence entre les documents",
}: {
  comparaisons: readonly ComparaisonEvaluee[];
  edition: Edition;
  titre?: string;
}) {
  if (comparaisons.length === 0) return null;
  const ouvertes = comparaisons.filter(({ statut, leve }) => statut !== "conforme" && !leve);
  const reglees = comparaisons.filter((comparaison) => !ouvertes.includes(comparaison));
  return (
    <section id="comparaisons" className={styles.card}>
      <h2 className={styles.cardTitle}>{titre}</h2>
      <Controles controles={ouvertes} documentId={null} edition={edition} />
      {reglees.length > 0 ? (
        <details className={styles.reglees}>
          <summary>
            {reglees.length > 1 ? `${reglees.length} comparaisons conformes` : "1 comparaison conforme"}
          </summary>
          <Controles controles={reglees} documentId={null} edition={edition} />
        </details>
      ) : null}
    </section>
  );
}
