"use client";

import { useState } from "react";
import { renseignerAction, repondreAction } from "@/components/dossier/actions";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { Champ } from "@/components/demande/champ";
import { Icone } from "@/components/ui/icone";
import { NE_SAIT_PAS, SANS_OBJET, type Information, type InformationDefinition } from "@/lib/engine/informations";
import { formatDate, insecable } from "@/lib/format";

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
const enDoute = ({ reponse, aLire }: InformationAffichee) => aLire !== null || reponse?.valeur === NE_SAIT_PAS;

function Ligne({ dossierId, information }: { dossierId: string; information: InformationAffichee }) {
  const { code, question, reponse, lue, aLire, type, choix } = information;
  const { run, ensuite, pending, error } = useAction();
  const [saisie, setSaisie] = useState<string | null>(null);
  const incertaine = reponse?.valeur === NE_SAIT_PAS;
  const enregistrer = (valeur: string) =>
    void run(async () => {
      const resultat = await renseignerAction(dossierId, { [code]: valeur });
      return resultat.success ? resultat : { success: false, error: resultat.champs?.[code] ?? resultat.error };
    }).then((ok) => {
      if (ok) ensuite(() => setSaisie(null));
    });

  return (
    <li className={fiche.ligne}>
      <div>
        <small>{insecable(question)}</small>
        <b>{reponse?.valeur ?? lue ?? (information.facultative ? "Non renseigné, facultatif" : "Non renseigné")}</b>
        <small>
          {reponse
            ? `${incertaine || aLire ? "" : "Déclaré "}par ${ORIGINE[reponse.origine]} le ${formatDate(reponse.updated_at)}`
            : lue
              ? "Lu dans un document"
              : null}
        </small>
        {error ? (
          <p role="alert" className="erreur petit">
            {error}
          </p>
        ) : null}
      </div>
      {saisie === null ? (
        <span className={fiche.actions}>
          {incertaine ? <span className={fiche.alerte}>Incertain</span> : null}
          {aLire && reponse ? (
            <button
              type="button"
              className="btn btn1 btnp"
              disabled={pending}
              onClick={() => void run(() => repondreAction({ dossierId, documentId: null, cible: aLire.cible, empreinte: reponse.updated_at }))}
            >
              <Icone nom="check" />
              C&apos;est lu
            </button>
          ) : null}
          {reponse || !lue ? (
            <button
              type="button"
              className="lien"
              aria-label={`${reponse ? "Modifier" : "Renseigner"} : ${question}`}
              onClick={() => setSaisie(type === "choix" || !reponse || incertaine ? "" : reponse.valeur)}
            >
              {reponse ? "Modifier" : "Renseigner"}
            </button>
          ) : null}
        </span>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            enregistrer(saisie);
          }}
        >
          <Champ id={`info-${code}`} label={question} type={type} choix={choix} valeur={saisie} onChange={setSaisie} />
          <span className={fiche.actions}>
            <button type="submit" className="btn btn1 btnp" disabled={pending || !saisie.trim()} aria-busy={pending}>
              Enregistrer
            </button>
            <button type="button" className="lien" disabled={pending} onClick={() => enregistrer(SANS_OBJET)}>
              Sans objet
            </button>
            <button type="button" className="lien" onClick={() => setSaisie(null)}>
              Annuler
            </button>
          </span>
        </form>
      )}
    </li>
  );
}

export function Informations({ dossierId, informations }: { dossierId: string; informations: readonly InformationAffichee[] }) {
  if (informations.length === 0) return null;
  const doutes = informations.filter(enDoute);
  const autres = informations.filter((information) => !enDoute(information));
  const connues = informations.filter(({ reponse, lue }) => reponse ?? lue).length;
  const lignes = (liste: readonly InformationAffichee[]) => (
    <ul className={fiche.carte}>
      {liste.map((information) => (
        <Ligne key={information.code} dossierId={dossierId} information={information} />
      ))}
    </ul>
  );
  return (
    <>
      {doutes.length > 0 ? (
        <section className={fiche.section}>
          <h2>{doutes.length > 1 ? `${doutes.length} réponses à lire` : "Une réponse à lire"}</h2>
          {lignes(doutes)}
        </section>
      ) : null}
      <section id="informations" className={fiche.section}>
        <h2>
          Informations du client
          <small>
            {connues} sur {informations.length} connues
          </small>
        </h2>
        {lignes(autres)}
      </section>
    </>
  );
}
