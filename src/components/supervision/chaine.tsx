import styles from "./supervision.module.css";

export type Pas = "fait" | "panne" | "attente";
const ETAPES = ["Envoi", "Ouverture", "Lecture", "Contrôles"];

/** Le trajet d'un fichier, et l'endroit exact où il s'est arrêté. */
export function Chaine({ pas }: { pas: readonly Pas[] }) {
  return (
    <ol className={styles.chaine}>
      {ETAPES.map((etape, i) => (
        <li key={etape} className={styles[pas[i] ?? "attente"]}>
          {etape}
          <span className="masque">{pas[i] === "fait" ? " : fait" : pas[i] === "panne" ? " : arrêté ici" : " : pas commencé"}</span>
        </li>
      ))}
    </ol>
  );
}
