"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction, repondreAction, type DocumentActionResult } from "@/components/dossier/actions";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { depotMembre, useUploads } from "@/components/upload/use-uploads";
import type { CaseStatuts, Paragraphe, ProjetStatuts } from "@/lib/engine/statuts/preparer";
import { insecable, pluriel } from "@/lib/format";
import styles from "./statuts.module.css";

type Props = {
  dossierId: string;
  cabinetId: string;
  nom: string;
  projet: ProjetStatuts;
  /** Des statuts déjà rangés dans le dossier. */
  existant: { id: string; nom: string } | null;
};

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

const BALISES = { titre: "h2", article: "h3", sous_titre: "h4" } as const;

function Feuille({ paragraphes }: { paragraphes: readonly Paragraphe[] }) {
  return paragraphes.map(({ genre, fragments }, i) => {
    const Balise = genre in BALISES ? BALISES[genre as keyof typeof BALISES] : "p";
    return (
      <Balise key={i} className={styles[genre]}>
        {fragments.map(({ texte, cas }, j) =>
          cas ? (
            <span key={j} className={styles[cas]}>
              {texte}
            </span>
          ) : (
            texte
          )
        )}
      </Balise>
    );
  });
}

/** Légalgo remplit le modèle, une personne complète, relit, puis range le projet dans le dossier. */
export function StatutsPlein({ dossierId, cabinetId, nom, projet, existant }: Props) {
  const router = useRouter();
  const { items, sending, add, send } = useUploads();
  /** Le texte relu : une modification du dossier oblige à relire. */
  const [relu, setRelu] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fait, setFait] = useState(false);
  const base = `/equipe/dossiers/${dossierId}`;
  const { cases, manquantes, blocages, paragraphes, empreinte, nomFichier, pret } = projet;
  const fichier = `${base}/statuts/fichier?${new URLSearchParams({ empreinte })}`;
  const occupe = prepare || sending;
  const echec = error ?? items.at(-1)?.error ?? null;

  async function ranger() {
    if (occupe) return;
    setPrepare(true);
    setError(null);
    try {
      const reponse = await fetch(fichier);
      if (!reponse.ok) {
        setError(reponse.status === 409 ? await reponse.text() : "Le fichier n'a pas pu être préparé. Réessayez.");
        router.refresh();
        return;
      }
      const [item] = add([new File([await reponse.blob()], nomFichier)]);
      if (item && (await send(item, depotMembre({ cabinetId, dossierId })))) {
        setFait(true);
        window.scrollTo(0, 0);
        router.refresh();
      }
    } catch {
      setError("Connexion interrompue. Réessayez.");
    } finally {
      setPrepare(false);
    }
  }

  if (fait) {
    return (
      <main className={styles.fait}>
        <Icone nom="check-circle-fill" />
        <h1>Le projet de statuts est dans le dossier</h1>
        <p>Légalgo le relit comme les autres documents, puis le dossier passe à l&apos;étape suivante.</p>
        <Link href={base as Route} className="btn btn1">
          Revenir au dossier
          <Icone nom="arrow-right" />
        </Link>
        <Link href={`${base}/documents` as Route} className="lien">
          Voir les documents
        </Link>
      </main>
    );
  }

  return (
    <div className={styles.page}>
      <main className={styles.liste}>
        <Link href={base as Route} className={styles.retour}>
          <Icone nom="x" />
          {nom}
        </Link>
        <h1>
          {pret
            ? "Le projet de statuts est prêt, relisez-le"
            : manquantes.length > 0
              ? `Il manque ${pluriel(manquantes.length, "information", "informations")} pour les statuts`
              : "Les statuts ne peuvent pas encore être préparés"}
        </h1>
        <p className={styles.provisoire}>
          <Icone nom="seal-question" />
          Modèle provisoire : un professionnel doit encore le valider.
        </p>
        {blocages.map(({ texte, suite, label }) => (
          <p key={texte} className={`avis ambre ${styles.blocage}`}>
            <Icone nom="warning-circle" />
            <span>
              {insecable(texte)} <Link href={`${base}${suite}` as Route}>{label}</Link>
            </span>
          </p>
        ))}
        {existant ? (
          <p className={`avis ${styles.blocage}`}>
            <Icone nom="info" />
            <span>
              Des statuts sont déjà dans le dossier. Si vous en ajoutez d&apos;autres, écartez les anciens.{" "}
              <Link href={`${base}/documents/${existant.id}` as Route}>Voir ces statuts</Link>
            </span>
          </p>
        ) : null}
        {pret ? (
          <p className={styles.conseil}>
            Légalgo a rempli le modèle avec le dossier, sans ajouter de clause. Une phrase à changer ? Téléchargez-le, corrigez-le dans Word, puis déposez-le dans
            les documents du dossier.
          </p>
        ) : null}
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
      </main>

      <section className={styles.papier} aria-label="Projet de statuts" tabIndex={0}>
        <article>
          <Feuille paragraphes={paragraphes} />
        </article>
      </section>

      {pret ? (
        <footer className={styles.bas}>
          {echec ? (
            <p role="alert" className="avis rouge">
              <Icone nom="warning-circle" />
              {echec}
            </p>
          ) : null}
          <label>
            <input type="checkbox" checked={relu === empreinte} onChange={(event) => setRelu(event.target.checked ? empreinte : null)} />
            J&apos;ai relu tout le projet
          </label>
          <a href={fichier} className="lien" download>
            <Icone nom="download-simple" />
            <span>
              Télécharger<span> en Word</span>
            </span>
          </a>
          <button type="button" className="btn btn1" disabled={relu !== empreinte || occupe} aria-busy={occupe} onClick={() => void ranger()}>
            Ajouter au dossier
            <Icone nom="check" />
          </button>
        </footer>
      ) : null}
    </div>
  );
}
