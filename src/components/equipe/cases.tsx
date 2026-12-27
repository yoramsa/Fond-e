"use client";

import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction, repondreAction, type DocumentActionResult } from "@/components/dossier/actions";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import type { CaseStatuts } from "@/lib/engine/statuts/recueil";
import { insecable, pluriel } from "@/lib/format";
import styles from "./statuts.module.css";

const cleDe = ({ saisie }: CaseStatuts) => (saisie.genre === "information" ? saisie.code : saisie.cible);

function regrouper(cases: readonly CaseStatuts[]): [string, CaseStatuts[]][] {
  const groupes = new Map<string, CaseStatuts[]>();
  for (const une of cases) groupes.set(une.groupe, [...(groupes.get(une.groupe) ?? []), une]);
  return [...groupes];
}

/** Enregistre des cases remplies. Les erreurs reviennent case par case. */
async function enregistrer(
  dossierId: string,
  cases: readonly CaseStatuts[],
  valeurs: Record<string, string>,
  signaler: (erreurs: Record<string, string>) => void
): Promise<DocumentActionResult> {
  const reponses: Record<string, string> = {};
  for (const une of cases) {
    const valeur = valeurs[cleDe(une)]?.trim();
    if (valeur && une.saisie.genre === "information") reponses[une.saisie.code] = valeur;
  }
  if (Object.keys(reponses).length > 0) {
    const resultat = await renseignerAction(dossierId, reponses);
    signaler(resultat.success ? {} : (resultat.champs ?? {}));
    if (!resultat.success) return { success: false, error: resultat.error };
  }
  for (const une of cases) {
    const valeur = valeurs[cleDe(une)];
    if (!valeur || une.saisie.genre !== "condition") continue;
    const resultat = await repondreAction({ dossierId, documentId: null, cible: une.saisie.cible, valeur: valeur.toLowerCase() });
    if (!resultat.success) return resultat;
  }
  return { success: true };
}

function Question({ une, valeur, onChange, erreur }: { une: CaseStatuts; valeur: string; onChange: (valeur: string) => void; erreur?: string }) {
  const id = `case-${cleDe(une)}`;
  const { proposition } = une;
  const oui_non = une.type === "oui_non";
  return (
    <div className={styles.question}>
      <label className="etiquette" htmlFor={id}>
        {insecable(une.question)}
      </label>
      <Champ
        id={id}
        type={oui_non ? "choix" : une.type}
        choix={oui_non ? ["Oui", "Non"] : une.choix}
        valeur={valeur}
        onChange={onChange}
        invalide={Boolean(erreur)}
        decritPar={`${id}-aide`}
      />
      <p id={`${id}-aide`}>
        {erreur ? <span className="erreur">{erreur}</span> : null}
        {proposition && valeur === proposition.valeur ? <span className={styles.propose}>Proposé, à vérifier : {proposition.source}</span> : null}
        {une.aide ? insecable(une.aide) : null}
      </p>
    </div>
  );
}

function Manquantes({ dossierId, cases }: { dossierId: string; cases: readonly CaseStatuts[] }) {
  const { run, pending, error } = useAction();
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const lire = (une: CaseStatuts) => valeurs[cleDe(une)] ?? une.proposition?.valeur ?? "";
  const remplies = cases.filter((une) => lire(une).trim());
  return (
    <form
      className={styles.formulaire}
      onSubmit={(event) => {
        event.preventDefault();
        const saisies = Object.fromEntries(remplies.map((une) => [cleDe(une), lire(une)]));
        void run(() => enregistrer(dossierId, remplies, saisies, setErreurs));
      }}
    >
      {regrouper(cases).map(([groupe, questions]) => (
        <fieldset key={groupe}>
          <legend className="serif">{groupe}</legend>
          {questions.map((une) => (
            <Question key={cleDe(une)} une={une} valeur={lire(une)} onChange={(valeur) => setValeurs({ ...valeurs, [cleDe(une)]: valeur })} erreur={erreurs[cleDe(une)]} />
          ))}
        </fieldset>
      ))}
      {error ? (
        <p role="alert" className="avis rouge">
          <Icone nom="warning-circle" />
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn1" disabled={pending || remplies.length === 0} aria-busy={pending}>
        {remplies.length === 0 ? "Enregistrer" : `Enregistrer ${pluriel(remplies.length, "réponse", "réponses")}`}
        <Icone nom="check" />
      </button>
    </form>
  );
}

function Connue({ dossierId, une }: { dossierId: string; une: CaseStatuts }) {
  const { run, ensuite, pending, error } = useAction();
  const [saisie, setSaisie] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const cle = cleDe(une);
  return (
    <li className={fiche.ligne}>
      <div>
        <small>{insecable(une.question)}</small>
        <b>{une.connue?.valeur}</b>
        <small>{une.connue?.source}</small>
      </div>
      {saisie === null ? (
        <button type="button" className="lien" aria-label={`Modifier : ${une.question}`} onClick={() => setSaisie(une.type === "date" ? "" : (une.connue?.valeur ?? ""))}>
          Modifier
        </button>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => enregistrer(dossierId, [une], { [cle]: saisie }, setErreurs)).then((ok) => {
              if (ok) ensuite(() => setSaisie(null));
            });
          }}
        >
          <Question une={une} valeur={saisie} onChange={setSaisie} erreur={erreurs[cle] ?? error ?? undefined} />
          <span className={fiche.actions}>
            <button type="submit" className="btn btn1 btnp" disabled={pending || !saisie.trim()} aria-busy={pending}>
              Enregistrer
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

/** Les cases d'un acte : celles qui manquent à remplir, celles qui sont connues à relire. */
export function Cases({ dossierId, cases, manquantes }: { dossierId: string; cases: readonly CaseStatuts[]; manquantes: readonly CaseStatuts[] }) {
  return (
    <>
      {manquantes.length > 0 ? <Manquantes key={manquantes.map(cleDe).join()} dossierId={dossierId} cases={manquantes} /> : null}
      <details className={fiche.groupe}>
        <summary>
          Informations utilisées
          <span>{cases.length - manquantes.length}</span>
          <Icone nom="caret-down" />
        </summary>
        <ul>
          {cases
            .filter(({ connue }) => connue)
            .map((une) => (
              <Connue key={cleDe(une)} dossierId={dossierId} une={une} />
            ))}
        </ul>
      </details>
    </>
  );
}
