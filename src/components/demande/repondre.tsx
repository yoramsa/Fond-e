"use client";

import { insecable } from "@/lib/format";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import shared from "@/app/shared.module.css";
import { badge } from "@/components/dossier/badge";
import type { ResultatReponses } from "@/components/dossier/actions";
import { UploadWidget } from "@/components/upload/upload-widget";
import type { Depot } from "@/components/upload/use-uploads";
import type { ElementAffiche } from "@/lib/engine/demandes";
import { NE_SAIT_PAS } from "@/lib/engine/informations";
import { Champ } from "./champ";
import styles from "./repondre.module.css";

const ETAT = {
  attendu: null,
  recu: { label: "Reçu, en vérification", style: badge.neutre },
  accepte: { label: "C'est bon", style: badge.succes },
} as const;

function Document({ element, depot }: { element: ElementAffiche; depot: Depot }) {
  const etat = ETAT[element.etat];
  return (
    <li className={styles.element}>
      <div className={styles.entete}>
        <span className={styles.libelle}>{insecable(element.libelle)}</span>
        {etat ? <span className={`${badge.badge} ${etat.style}`}>{etat.label}</span> : null}
      </div>
      {element.etat !== "accepte" ? (
        <>
          {element.aide ? <p className={styles.aide}>{element.aide}</p> : null}
          {element.fichiers > 0 ? (
            <p className={styles.aide}>
              {element.fichiers > 1 ? `${element.fichiers} fichiers reçus.` : "1 fichier reçu."} Vous pouvez en ajouter.
            </p>
          ) : null}
          <UploadWidget depot={depot} compact />
        </>
      ) : null}
    </li>
  );
}

function Question({
  element,
  valeur,
  onChange,
  erreur,
}: {
  element: ElementAffiche;
  valeur: string;
  onChange: (valeur: string) => void;
  erreur?: string;
}) {
  const id = `q-${element.id}`;
  const [modifier, setModifier] = useState(false);
  if (element.etat === "accepte" && !modifier) {
    return (
      <li className={styles.element}>
        <div className={styles.entete}>
          <span className={styles.libelle}>{insecable(element.libelle)}</span>
          <span className={`${badge.badge} ${badge.succes}`}>Réponse reçue</span>
        </div>
        <button type="button" className={styles.lien} onClick={() => setModifier(true)}>
          Modifier ma réponse
        </button>
      </li>
    );
  }
  const saitPas = valeur === NE_SAIT_PAS;
  return (
    <li className={styles.element}>
      <label className={styles.libelle} htmlFor={id}>
        {insecable(element.libelle)}
        {element.facultatif ? <span className={shared.optional}> (facultatif)</span> : null}
      </label>
      {element.aide ? <p className={styles.aide}>{element.aide}</p> : null}
      {saitPas ? null : <Champ id={id} type={element.type} choix={element.choix} valeur={valeur} onChange={onChange} />}
      {erreur ? (
        <p role="alert" className={styles.erreur}>
          {erreur}
        </p>
      ) : null}
      {element.facultatif ? null : (
        <label className={styles.saitPas}>
          <input
            type="checkbox"
            checked={saitPas}
            onChange={(event) => onChange(event.target.checked ? NE_SAIT_PAS : "")}
          />
          Je ne sais pas
        </label>
      )}
    </li>
  );
}

/**
 * Tout ce qui est demandé, sur une seule page. Chaque fichier part dès qu'il est choisi ;
 * les réponses partent ensemble, même incomplètes : on peut revenir plus tard.
 */
export function RepondreDemande({
  elements,
  depot,
  envoyer,
}: {
  elements: readonly ElementAffiche[];
  depot: (elementId: string) => Depot;
  envoyer: (reponses: Record<string, string>) => Promise<ResultatReponses>;
}) {
  const router = useRouter();
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [actualise, actualiser] = useTransition();
  const pending = enCours || actualise;
  const documents = elements.filter(({ genre }) => genre === "document");
  const questions = elements.filter(({ genre }) => genre !== "document");
  const remplies = Object.entries(saisies).filter(([, valeur]) => valeur.trim());

  async function soumettre(event: React.FormEvent) {
    event.preventDefault();
    if (pending || remplies.length === 0) return;
    setEnCours(true);
    setMessage(null);
    try {
      const resultat = await envoyer(Object.fromEntries(remplies));
      setErreurs(resultat.success ? {} : (resultat.champs ?? {}));
      if (!resultat.success) {
        setMessage({ ok: false, texte: resultat.error });
        return;
      }
      // Les champs se vident en même temps que la page montre les réponses reçues.
      actualiser(() => {
        router.refresh();
        setSaisies({});
        setMessage({ ok: true, texte: "Vos réponses sont bien reçues. Merci." });
      });
    } catch {
      setMessage({ ok: false, texte: "Connexion interrompue. Vos réponses sont conservées : réessayez." });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className={styles.sections}>
      {documents.length > 0 ? (
        <section className={styles.card}>
          <h2 className={styles.titre}>Documents</h2>
          <p className={styles.aide}>PDF, photo ou Word, 20 Mo maximum. Chaque fichier est envoyé dès que vous le choisissez.</p>
          <ul className={styles.liste}>
            {documents.map((element) => (
              <Document key={element.id} element={element} depot={depot(element.id)} />
            ))}
          </ul>
        </section>
      ) : null}
      {questions.length > 0 ? (
        <form className={styles.card} onSubmit={(event) => void soumettre(event)} noValidate>
          <h2 className={styles.titre}>Questions</h2>
          <p className={styles.aide}>Vous pouvez envoyer une partie des réponses et revenir plus tard.</p>
          <ul className={styles.liste}>
            {questions.map((element) => (
              <Question
                key={`${element.id}-${element.etat}`}
                element={element}
                valeur={saisies[element.code] ?? ""}
                erreur={erreurs[element.code]}
                onChange={(valeur) => setSaisies((avant) => ({ ...avant, [element.code]: valeur }))}
              />
            ))}
          </ul>
          {message ? (
            <p role={message.ok ? "status" : "alert"} className={`${shared.alert} ${message.ok ? shared.alertSuccess : shared.alertError}`}>
              {message.texte}
            </p>
          ) : null}
          {remplies.length > 0 || questions.some(({ etat }) => etat === "attendu") ? (
            <button
              type="submit"
              className={`${shared.button} ${shared.buttonPrimary} ${shared.buttonBlock}`}
              disabled={pending || remplies.length === 0}
            >
              {pending ? "Envoi…" : "Envoyer mes réponses"}
            </button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
