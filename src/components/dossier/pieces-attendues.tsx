import type { AttenteEvaluee, EvaluationDossier } from "@/lib/engine/evaluation";
import { badge } from "./badge";
import styles from "./pieces-attendues.module.css";

const STATUT = {
  recue: { label: "Trouvée", style: badge.succes },
  a_verifier: { label: "À vérifier", style: badge.attention },
  manquante: { label: "Manquante", style: badge.neutre },
} as const;

function Attente({ attente }: { attente: AttenteEvaluee }) {
  const statut = STATUT[attente.statut];
  return (
    <li className={styles.row}>
      <span>
        {attente.label}
        {attente.cas ? <span className={styles.cas}>{attente.cas}</span> : null}
      </span>
      {attente.cas && attente.statut === "manquante" ? null : (
        <span className={`${badge.badge} ${statut.style}`}>{statut.label}</span>
      )}
    </li>
  );
}

export function PiecesAttendues({ evaluation }: { evaluation: EvaluationDossier }) {
  const { attendues, selonCas, nonIdentifies } = evaluation;
  if (attendues.length === 0) return null;

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>Pièces attendues</h2>
      {nonIdentifies > 0 ? (
        <p className={styles.hint}>
          {nonIdentifies > 1
            ? `${nonIdentifies} documents ne sont pas identifiés : la liste peut encore changer.`
            : "1 document n'est pas identifié : la liste peut encore changer."}
        </p>
      ) : null}
      <ul className={styles.list}>
        {attendues.map((attente) => (
          <Attente key={attente.code} attente={{ ...attente, cas: null }} />
        ))}
      </ul>
      <details className={styles.selonCas}>
        <summary>Autres pièces, selon la situation</summary>
        <ul className={styles.list}>
          {selonCas.map((attente) => (
            <Attente key={attente.code} attente={attente} />
          ))}
        </ul>
      </details>
    </section>
  );
}
