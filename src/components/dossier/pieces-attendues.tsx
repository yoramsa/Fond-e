import {
  cibleCondition,
  type AttenteEvaluee,
  type EvaluationDossier,
  type StatutAttente,
} from "@/lib/engine/evaluation";
import { CATEGORIES, type Categorie } from "@/lib/engine/formalites";
import { badge } from "./badge";
import styles from "./pieces-attendues.module.css";
import { OuiNon } from "./reponses";

const STATUT: Record<StatutAttente, { label: string; pluriel: string; style: string | undefined }> = {
  a_remplacer: { label: "À remplacer", pluriel: "à remplacer", style: badge.attention },
  a_fournir: { label: "À fournir", pluriel: "à fournir", style: badge.attention },
  a_verifier: { label: "À vérifier", pluriel: "à vérifier", style: badge.attention },
  a_signer: { label: "À signer", pluriel: "à signer", style: badge.neutre },
  possible: { label: "Possible maintenant", pluriel: "possibles maintenant", style: badge.neutre },
  a_determiner: { label: "À préciser", pluriel: "à préciser", style: badge.neutre },
  trouvee: { label: "Trouvé", pluriel: "trouvés", style: badge.succes },
  a_venir: { label: "À venir", pluriel: "à venir", style: badge.neutre },
  sans_objet: { label: "Sans objet", pluriel: "sans objet", style: badge.neutre },
};
const PRIORITE = Object.keys(STATUT) as StatutAttente[];

function resume(attentes: readonly AttenteEvaluee[]): string {
  const premier = PRIORITE.find((statut) => attentes.some((a) => a.statut === statut))!;
  const nombre = attentes.filter(({ statut }) => statut === premier).length;
  return nombre > 1 ? `${nombre} ${STATUT[premier].pluriel}` : `1 ${STATUT[premier].label.toLowerCase()}`;
}

function Attente({ attente, dossierId }: { attente: AttenteEvaluee; dossierId: string | null }) {
  const { label, style } = STATUT[attente.statut];
  const { question, reponse } = attente;
  const repondre = question !== null && (attente.statut === "a_determiner" || reponse !== null);
  return (
    <li className={styles.row}>
      <div className={styles.texte}>
        <span className={styles.nom}>{attente.label}</span>
        <span className={styles.detail}>{repondre ? question : `${attente.quand} · ${attente.qui}`}</span>
        {repondre && dossierId ? (
          <OuiNon
            question={question}
            reponse={reponse}
            cible={{ dossierId, documentId: null, cible: cibleCondition(attente.code) }}
          />
        ) : null}
      </div>
      <span className={`${badge.badge} ${style}`}>{label}</span>
    </li>
  );
}

/** `dossierId` absent : lecture seule, pour la supervision. */
export function PiecesAttendues({
  evaluation: { attentes, nonIdentifies },
  dossierId = null,
}: {
  evaluation: EvaluationDossier;
  dossierId?: string | null;
}) {
  if (attentes.length === 0) return null;

  return (
    <section id="pieces" className={styles.card}>
      <h2 className={styles.title}>Documents de la formalité</h2>
      {nonIdentifies > 0 ? (
        <p className={styles.hint}>
          {nonIdentifies > 1
            ? `${nonIdentifies} documents ne sont pas identifiés : cette liste peut encore changer.`
            : "1 document n'est pas identifié : cette liste peut encore changer."}
        </p>
      ) : null}
      {(Object.keys(CATEGORIES) as Categorie[]).map((categorie) => {
        const groupe = attentes.filter((attente) => attente.categorie === categorie);
        if (groupe.length === 0) return null;
        return (
          <details key={categorie} className={styles.groupe} open={categorie === "initial"}>
            <summary>
              <span className={styles.groupeTitre}>{CATEGORIES[categorie].label}</span>
              <span className={styles.groupeResume}>{resume(groupe)}</span>
            </summary>
            <p className={styles.hint}>{CATEGORIES[categorie].description}</p>
            <ul className={styles.list}>
              {groupe.map((attente) => (
                <Attente key={attente.code} attente={attente} dossierId={dossierId} />
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
