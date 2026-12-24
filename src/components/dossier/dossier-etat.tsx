import type { EvaluationDossier } from "@/lib/engine/evaluation";
import styles from "@/app/cabinet/(espace)/dossiers/[id]/page.module.css";
import { badge, BADGE_STYLE } from "./badge";

export function DossierEtat({
  dossier,
  state,
}: {
  dossier: { ref: string; client_full_name: string };
  state: EvaluationDossier["state"];
}) {
  return (
    <div className={styles.header}>
      <div>
        <div className={styles.ref}>{dossier.ref}</div>
        <h1 className={styles.client}>{dossier.client_full_name}</h1>
      </div>
      <div>
        <span className={`${badge.badge} ${BADGE_STYLE[state.code]}`}>{state.label}</span>
        <p className={styles.stateDescription}>{state.description}</p>
      </div>
    </div>
  );
}
