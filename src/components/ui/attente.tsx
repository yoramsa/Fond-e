import styles from "./attente.module.css";

/** Pendant qu'une page se prépare : sa forme, sans aucun contenu inventé. */
export function Attente({ lignes = 6, titre = true }: { lignes?: number; titre?: boolean }) {
  return (
    <div className={styles.attente} role="status">
      <span className="masque">Chargement</span>
      {titre ? <div className={`squelette ${styles.titre}`} /> : null}
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className={`squelette ${styles.ligne}`} />
      ))}
    </div>
  );
}
