import type { Route } from "next";
import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import styles from "./supervision.module.css";

/** Détail technique : chaque identifiant se sélectionne d'un appui et peut être recherché. */
export function Technique({ valeurs }: { valeurs: Record<string, unknown> }) {
  return (
    <pre className={styles.pre}>
      {Object.entries(valeurs)
        .filter(([, valeur]) => valeur !== null && valeur !== undefined)
        .map(([cle, valeur]) => (
          <span key={cle}>
            <i>{cle}</i>
            <code>{typeof valeur === "object" ? JSON.stringify(valeur, null, 1) : String(valeur)}</code>
          </span>
        ))}
    </pre>
  );
}

/** Ce qui s'est passé, pourquoi, et s'il faut faire quelque chose. */
export function Fiche({
  quand,
  titre,
  agir,
  lignes,
  technique,
  retour,
}: {
  quand: string;
  titre: string;
  /** null : personne n'a à intervenir. */
  agir: string | null;
  lignes: readonly (readonly [label: string, valeur: React.ReactNode])[];
  technique: Record<string, unknown>;
  retour: Route;
}) {
  return (
    <aside className={styles.fiche} aria-label="Détail">
      <Link href={retour} scroll={false} className={styles.retour}>
        <Icone nom="arrow-left" />
        Retour à la liste
      </Link>
      <div key={titre + quand} className="entre">
        <p className="doux">{quand}</p>
        <h2>{titre}</h2>
        <p className={`${styles.verdict} ${agir ? styles.agir : ""}`}>
          <Icone nom={agir ? "hand-pointing" : "check-circle-fill"} />
          {agir ?? "Aucune intervention nécessaire"}
        </p>
        <dl>
          {lignes.map(([label, valeur]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{valeur}</dd>
            </div>
          ))}
        </dl>
        <details className={styles.technique}>
          <summary>
            Détail technique
            <Icone nom="caret-down" />
          </summary>
          <Technique valeurs={technique} />
        </details>
      </div>
    </aside>
  );
}
