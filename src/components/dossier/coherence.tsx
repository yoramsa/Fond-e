import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import { adresseDossier } from "@/lib/adresses";
import type { ComparaisonEvaluee } from "@/lib/engine/evaluation";
import { pluriel } from "@/lib/format";
import styles from "./fiche.module.css";

const STATUT = {
  conforme: { icone: "check-circle-fill", style: styles.bon, texte: "Concorde" },
  a_verifier: { icone: "warning-circle", style: styles.alerte, texte: "À vérifier" },
  ecart: { icone: "git-diff", style: styles.mauvais, texte: "Se contredit" },
} as const;

/** Les informations comparées d'une source à l'autre. `dossierId` absent : supervision, sans action. */
export function Coherence({ comparaisons, dossierId = null }: { comparaisons: readonly ComparaisonEvaluee[]; dossierId?: string | null }) {
  if (comparaisons.length === 0) return null;
  const ouvertes = comparaisons.filter(({ statut, leve }) => statut !== "conforme" && !leve);
  const reglees = comparaisons.filter((comparaison) => !ouvertes.includes(comparaison));
  const ligne = (comparaison: ComparaisonEvaluee) => {
    const { icone, style, texte } = STATUT[comparaison.leve ? "conforme" : comparaison.statut];
    return (
      <li key={comparaison.cible} className={styles.ligne}>
        <div>
          <b>{comparaison.titre}</b>
          <p>{comparaison.explication}</p>
          <dl className={styles.valeurs}>
            {comparaison.elements.map(({ origine, valeur }, i) => (
              <div key={i}>
                <dt>{origine}</dt>
                <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
          {dossierId ? null : (
            <small>
              {comparaison.regle.id} v{comparaison.regle.version}
              {comparaison.leve ? ", accepté par une personne" : ""}
            </small>
          )}
        </div>
        {dossierId && (comparaison.statut !== "conforme" || comparaison.leve) ? (
          <Link href={adresseDossier(dossierId, `/comparaison?${new URLSearchParams({ cible: comparaison.cible })}`)} className="btn btn2 btnp">
            {comparaison.leve ? "Accepté, revoir" : "Comparer"}
          </Link>
        ) : (
          <span className={`${styles.etat} ${style}`}>
            <Icone nom={icone} />
            {texte}
          </span>
        )}
      </li>
    );
  };
  return (
    <section className={styles.section} id="comparaisons">
      <h2>
        Cohérence entre les documents
        <small>{ouvertes.length > 0 ? pluriel(ouvertes.length, "point ouvert", "points ouverts") : "Tout concorde"}</small>
      </h2>
      {ouvertes.length > 0 ? <ul className={styles.carte}>{ouvertes.map(ligne)}</ul> : null}
      {reglees.length > 0 ? (
        <details className={styles.groupe}>
          <summary>
            <Icone nom="check-circle-fill" />
            {pluriel(reglees.length, "comparaison réglée", "comparaisons réglées")}
            <Icone nom="caret-down" />
          </summary>
          <ul>{reglees.map(ligne)}</ul>
        </details>
      ) : null}
    </section>
  );
}
