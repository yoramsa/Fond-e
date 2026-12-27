import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import { adresseDossier } from "@/lib/adresses";
import { cibleCondition, type AttenteEvaluee, type EvaluationDossier, type StatutAttente } from "@/lib/engine/evaluation";
import { CATEGORIES, type Categorie } from "@/lib/engine/formalites";
import styles from "./fiche.module.css";
import { OuiNon } from "./oui-non";

const STATUT: Record<StatutAttente, { label: string; pluriel: string; style?: string }> = {
  a_remplacer: { label: "À remplacer", pluriel: "à remplacer", style: styles.alerte },
  a_fournir: { label: "À fournir", pluriel: "à fournir", style: styles.alerte },
  a_verifier: { label: "À vérifier", pluriel: "à vérifier", style: styles.alerte },
  a_signer: { label: "À signer", pluriel: "à signer" },
  possible: { label: "Possible maintenant", pluriel: "possibles maintenant" },
  a_determiner: { label: "À préciser", pluriel: "à préciser" },
  trouvee: { label: "Trouvé", pluriel: "trouvés", style: styles.lecture },
  a_venir: { label: "À venir", pluriel: "à venir" },
  sans_objet: { label: "Sans objet", pluriel: "sans objet" },
};
const PRIORITE = Object.keys(STATUT) as StatutAttente[];

function resume(attentes: readonly AttenteEvaluee[]): string {
  const premier = PRIORITE.find((statut) => attentes.some((a) => a.statut === statut))!;
  const nombre = attentes.filter(({ statut }) => statut === premier).length;
  return nombre > 1 ? `${nombre} ${STATUT[premier].pluriel}` : `1 ${STATUT[premier].label.toLowerCase()}`;
}

/** Ce que la formalité demandera, étape par étape. `dossierId` absent : lecture seule. */
export function PiecesAttendues({
  evaluation: { attentes, nonIdentifies },
  dossierId = null,
}: {
  evaluation: EvaluationDossier;
  dossierId?: string | null;
}) {
  if (attentes.length === 0) return null;
  const ouvertes = attentes.filter(({ statut, ouverte }) => statut === "a_determiner" && ouverte);
  return (
    <section id="pieces" className={styles.section}>
      <h2>
        Documents de la formalité
        {nonIdentifies > 0 ? (
          <small>
            {nonIdentifies > 1
              ? `${nonIdentifies} documents ne sont pas identifiés : cette liste peut changer`
              : "1 document n'est pas identifié : cette liste peut changer"}
          </small>
        ) : null}
      </h2>
      {(Object.keys(CATEGORIES) as Categorie[]).map((categorie) => {
        const groupe = attentes.filter((attente) => attente.categorie === categorie);
        if (groupe.length === 0) return null;
        return (
          <details key={categorie} className={styles.groupe} open={ouvertes.length > 0 ? groupe.some((a) => ouvertes.includes(a)) : categorie === "initial"}>
            <summary>
              {CATEGORIES[categorie].label}
              <span>{resume(groupe)}</span>
              <Icone nom="caret-down" />
            </summary>
            <p>{CATEGORIES[categorie].description}</p>
            <ul>
              {groupe.map(({ code, label, statut, quand, qui, question, reponse }) => {
                const repondre = question !== null && (statut === "a_determiner" || reponse !== null);
                return (
                  <li key={code} className={styles.ligne}>
                    <div>
                      <b>{label}</b>
                      <small>{repondre ? question : `${quand}, ${qui}`}</small>
                      {repondre && dossierId ? (
                        <OuiNon question={question} reponse={reponse} cible={{ dossierId, documentId: null, cible: cibleCondition(code) }} />
                      ) : null}
                      {code === "statuts_signes" && dossierId && statut !== "trouvee" ? (
                        <Link href={adresseDossier(dossierId, "/statuts")} className="lien">
                          Préparer la version à signer
                        </Link>
                      ) : null}
                      {code === "projet_statuts" && dossierId ? (
                        <Link href={adresseDossier(dossierId, "/statuts")} className="lien">
                          {statut === "a_venir" ? "Préparer les statuts" : "Préparer une autre version"}
                        </Link>
                      ) : null}
                    </div>
                    <span className={`${styles.etat} ${STATUT[statut].style ?? ""}`}>{STATUT[statut].label}</span>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
