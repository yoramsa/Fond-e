import styles from "./ui.module.css";

/** Coche qui se trace : à n'afficher qu'une fois l'action réellement confirmée. */
export function Coche({ taille = "grande", sombre }: { taille?: "grande" | "moyenne"; sombre?: boolean }) {
  return (
    <span className={`${styles.coche} ${taille === "moyenne" ? styles.cocheMoyenne : ""} ${sombre ? styles.cocheSombre : ""}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength="1" strokeDasharray="1" d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}
