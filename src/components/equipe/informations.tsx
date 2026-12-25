"use client";

import { useState } from "react";
import shared from "@/app/shared.module.css";
import { renseignerAction, repondreAction } from "@/components/dossier/actions";
import { badge } from "@/components/dossier/badge";
import { useAction } from "@/components/dossier/use-action";
import { Champ } from "@/components/demande/champ";
import { NE_SAIT_PAS, SANS_OBJET, type Information, type InformationDefinition } from "@/lib/engine/informations";
import { formatDate } from "@/lib/format";
import styles from "./equipe.module.css";

export type InformationAffichee = {
  code: string;
  question: string;
  type: InformationDefinition["type"];
  choix?: readonly string[];
  facultative: boolean;
  reponse: Pick<Information, "valeur" | "origine" | "updated_at"> | null;
  /** Donnée par une pièce du dossier : rien à demander. */
  lue: string | null;
  /** Réponse à une question libre, pas encore lue par une personne. */
  aLire: { cible: string } | null;
};

const ORIGINE = { client: "le client", cabinet: "le cabinet", equipe: "l'équipe" } as const;
const petit = `${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`;

function Ligne({ dossierId, information }: { dossierId: string; information: InformationAffichee }) {
  const { code, question, reponse, lue, aLire, type, choix } = information;
  const { run, pending, error } = useAction();
  const [saisie, setSaisie] = useState<string | null>(null);
  const incertaine = reponse?.valeur === NE_SAIT_PAS;
  const enregistrer = (valeur: string) =>
    void run(async () => {
      const resultat = await renseignerAction(dossierId, { [code]: valeur });
      return resultat.success ? resultat : { success: false, error: resultat.champs?.[code] ?? resultat.error };
    }).then((ok) => {
      if (ok) setSaisie(null);
    });

  return (
    <li className={styles.element}>
      <div className={styles.corps}>
        <span className={styles.texte}>{question}</span>
        {reponse ? (
          <>
            <span className={styles.valeur}>{reponse.valeur}</span>
            <span className={styles.texte}>
              Déclaré par {ORIGINE[reponse.origine]} le {formatDate(reponse.updated_at)}
            </span>
          </>
        ) : lue ? (
          <span className={styles.valeur}>{lue}</span>
        ) : (
          <span className={styles.texte}>{information.facultative ? "Non renseigné (facultatif)" : "Non renseigné"}</span>
        )}
        {saisie !== null ? (
          <form
            className={styles.question}
            onSubmit={(event) => {
              event.preventDefault();
              enregistrer(saisie);
            }}
          >
            <Champ id={`info-${code}`} label={question} type={type} choix={choix} valeur={saisie} onChange={setSaisie} />
            <span className={styles.actions}>
              <button type="submit" className={petit} disabled={pending || !saisie.trim()}>
                Enregistrer
              </button>
              <button type="button" className={styles.bouton} disabled={pending} onClick={() => enregistrer(SANS_OBJET)}>
                Sans objet
              </button>
              <button type="button" className={styles.bouton} onClick={() => setSaisie(null)}>
                Annuler
              </button>
            </span>
          </form>
        ) : null}
        {error ? (
          <span role="alert" className={styles.erreur}>
            {error}
          </span>
        ) : null}
      </div>
      <span className={styles.cote}>
        {incertaine || aLire ? (
          <span className={`${badge.badge} ${badge.attention}`}>{incertaine ? "Incertain" : "À lire"}</span>
        ) : null}
        {aLire && reponse ? (
          <button
            type="button"
            className={petit}
            disabled={pending}
            onClick={() =>
              void run(() =>
                repondreAction({ dossierId, documentId: null, cible: aLire.cible, empreinte: reponse.updated_at })
              )
            }
          >
            C&apos;est lu
          </button>
        ) : null}
        {saisie === null && (reponse || !lue) ? (
          <button
            type="button"
            className={styles.bouton}
            aria-label={`${reponse ? "Modifier" : "Renseigner"} : ${question}`}
            onClick={() => setSaisie(type === "choix" || !reponse || incertaine ? "" : reponse.valeur)}
          >
            {reponse ? "Modifier" : "Renseigner"}
          </button>
        ) : null}
      </span>
    </li>
  );
}

export function Informations({
  dossierId,
  informations,
}: {
  dossierId: string;
  informations: readonly InformationAffichee[];
}) {
  if (informations.length === 0) return null;
  const doute = ({ reponse, aLire }: InformationAffichee) => aLire !== null || reponse?.valeur === NE_SAIT_PAS;
  const connues = informations.filter(({ reponse, lue }) => reponse ?? lue).length;
  return (
    <section id="informations" className={styles.card}>
      <details open={informations.some(doute)}>
        <summary className={styles.resume}>
          <span className={styles.titre}>Informations du client</span>
          <span className={styles.texte}>
            {connues} sur {informations.length} connues
          </span>
        </summary>
        <ul className={styles.elements}>
          {[...informations.filter(doute), ...informations.filter((information) => !doute(information))].map((information) => (
            <Ligne key={information.code} dossierId={dossierId} information={information} />
          ))}
        </ul>
      </details>
    </section>
  );
}
