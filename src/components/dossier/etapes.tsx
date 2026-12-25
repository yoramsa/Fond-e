import type { Etape } from "@/lib/engine/demandes";
import { formalite } from "@/lib/engine/formalites";
import styles from "./etapes.module.css";

/** Avancement réel de la formalité, déduit des pièces reçues. */
export function Etapes({ formalityType, etape }: { formalityType: string; etape: Etape }) {
  const etapes = formalite(formalityType)?.etapes ?? [];
  if (etapes.length === 0) return null;
  return (
    <ol className={styles.etapes} aria-label="Avancement de la formalité">
      {etapes.map(({ label }, index) => {
        const rang = index + 1;
        const etat = etape.terminee || rang < etape.rang ? "faite" : rang === etape.rang ? "en_cours" : "a_venir";
        return (
          <li key={label} className={styles[etat]} aria-current={etat === "en_cours" ? "step" : undefined}>
            <span className={styles.point}>{etat === "faite" ? "✓" : rang}</span>
            <span className={styles.label}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
