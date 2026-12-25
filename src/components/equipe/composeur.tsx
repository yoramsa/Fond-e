"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import shared from "@/app/shared.module.css";
import { badge } from "@/components/dossier/badge";
import { insecable } from "@/lib/format";
import type { Destinataire, ElementPropose } from "@/lib/engine/demandes";
import { creerDemandeAction } from "./actions";
import styles from "./equipe.module.css";
import { LienACopier } from "./lien-a-copier";

type Question = { cle: string; texte: string; destinataire: Destinataire };

function Choix({
  valeur,
  onChange,
  contactAutorise,
  sujet,
}: {
  valeur: Destinataire;
  onChange: (valeur: Destinataire) => void;
  contactAutorise: boolean;
  sujet: string;
}) {
  if (!contactAutorise) return <span className={styles.texte}>Au cabinet</span>;
  return (
    <select
      className={styles.select}
      value={valeur}
      aria-label={`Destinataire : ${sujet}`}
      onChange={(event) => onChange(event.target.value as Destinataire)}
    >
      <option value="client">Au client</option>
      <option value="cabinet">Au cabinet</option>
    </select>
  );
}

/**
 * Une seule demande pour tout ce qui manque à l'étape actuelle. Le moteur prépare, la
 * personne relit, retire, ajoute, puis valide. Rien n'est demandé avant ce clic.
 */
export function Composeur({
  dossierId,
  etape,
  proposes,
  contactAutorise,
}: {
  dossierId: string;
  etape: string;
  proposes: readonly ElementPropose[];
  contactAutorise: boolean;
}) {
  const router = useRouter();
  const [retires, setRetires] = useState<Record<string, boolean>>({});
  const [destinataires, setDestinataires] = useState<Record<string, Destinataire>>({});
  const [questions, setQuestions] = useState<Question[]>([]);
  const [message, setMessage] = useState("");
  /** Même contenu, mêmes identifiants : renvoyer après une coupure ne crée pas de doublon. */
  const [envoi, setEnvoi] = useState<{ contenu: string; ids: Record<Destinataire, string> } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [actualise, actualiser] = useTransition();
  const pending = enCours || actualise;
  const [error, setError] = useState<string | null>(null);
  const [fait, setFait] = useState<{ jeton: string | null } | null>(null);

  const choisi = ({ code, enPlus, facultatif }: ElementPropose) => !(retires[code] ?? (enPlus || facultatif));
  const vers = ({ code, destinataire }: ElementPropose): Destinataire =>
    contactAutorise ? (destinataires[code] ?? destinataire) : "cabinet";
  const elements = proposes.filter(choisi).map((element) => ({ code: element.code, destinataire: vers(element) }));
  const posees = questions
    .filter(({ texte }) => texte.trim())
    .map(({ texte, destinataire }) => ({ texte, destinataire: contactAutorise ? destinataire : "cabinet" as const }));
  const compter = (d: Destinataire) => [...elements, ...posees].filter(({ destinataire }) => destinataire === d).length;
  const [client, cabinet] = [compter("client"), compter("cabinet")];
  const provisoires = proposes.filter(({ provisoire }) => provisoire).length;
  const toutProvisoire = provisoires > 0 && provisoires === proposes.length;

  async function valider(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const contenu = JSON.stringify([message, elements, posees]);
    const ids =
      envoi?.contenu === contenu ? envoi.ids : { client: crypto.randomUUID(), cabinet: crypto.randomUUID() };
    setEnvoi({ contenu, ids });
    setEnCours(true);
    setError(null);
    try {
      const resultat = await creerDemandeAction({ dossierId, ids, message, elements, questions: posees });
      // La liste se vide en même temps que la page montre la demande enregistrée.
      actualiser(() => {
        router.refresh();
        if (!resultat.success) return setError(resultat.error);
        setFait({ jeton: resultat.jeton });
        setQuestions([]);
        setMessage("");
        setRetires({});
        setEnvoi(null);
      });
    } catch {
      setError("Connexion interrompue. Réessayez : la demande ne sera pas créée deux fois.");
    } finally {
      setEnCours(false);
    }
  }

  const reussite = fait ? (
    <div role="status" className={styles.fait}>
      <p className={`${shared.alert} ${shared.alertSuccess}`}>Demande validée et enregistrée. Aucun e-mail n&apos;est parti.</p>
      {fait.jeton ? (
        <LienACopier
          chemin={`/portail/${fait.jeton}`}
          consigne="Lien sécurisé du client, à lui transmettre vous-même. Il n'est affiché qu'une fois et reste valable 30 jours."
        />
      ) : null}
    </div>
  ) : null;

  return (
    <form className={styles.card} onSubmit={(event) => void valider(event)}>
      <h2 className={styles.titre}>Demande à préparer</h2>
      {reussite}
      <p className={styles.texte}>
        {proposes.some(({ facultatif, enPlus }) => !facultatif && !enPlus)
          ? `Tout ce qui manque à l'étape « ${etape} », en une seule fois. Relisez, puis validez.`
          : "Rien d'indispensable ne manque à cette étape. Vous pouvez poser une question."}
        {contactAutorise ? "" : " Le cabinet n'a pas autorisé le contact direct : la demande lui sera adressée."}
      </p>
      {toutProvisoire ? (
        <p className={styles.provisoire}>
          <span className={`${badge.badge} ${badge.attention}`}>Règles provisoires</span> Liste à valider par
          l&apos;expert-comptable. Rien ne part sans votre relecture.
        </p>
      ) : null}
      {proposes.length > 0 ? (
        <ul className={styles.elements}>
          {proposes.map((element) => (
            <li key={element.code} className={styles.element}>
              <label className={styles.coche}>
                <input
                  type="checkbox"
                  checked={choisi(element)}
                  onChange={(event) => setRetires({ ...retires, [element.code]: !event.target.checked })}
                />
                <span className={styles.corps}>
                  <span className={styles.libelle}>{insecable(element.libelle)}</span>
                  {element.motif ? <span className={styles.motif}>{element.motif}</span> : null}
                  <span className={styles.texte}>
                    {element.genre === "document" ? "Document" : "Question"}
                    {element.facultatif ? " · facultatif" : ""}
                    {element.enPlus ? " · en option" : ""}
                  </span>
                </span>
              </label>
              <span className={styles.cote}>
                {element.provisoire && !toutProvisoire ? (
                  <span className={`${badge.badge} ${badge.attention}`} title={`Règle ${element.regle}, à valider par l'expert-comptable`}>
                    Règle provisoire
                  </span>
                ) : null}
                <Choix
                  valeur={vers(element)}
                  sujet={element.libelle}
                  contactAutorise={contactAutorise}
                  onChange={(valeur) => setDestinataires({ ...destinataires, [element.code]: valeur })}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {questions.map((question, index) => (
        <div key={question.cle} className={styles.question}>
          <input
            className={shared.input}
            aria-label={`Question ${index + 1}`}
            placeholder="Votre question"
            maxLength={300}
            value={question.texte}
            onChange={(event) =>
              setQuestions(questions.map((q) => (q.cle === question.cle ? { ...q, texte: event.target.value } : q)))
            }
          />
          <Choix
            valeur={question.destinataire}
            sujet={`question ${index + 1}`}
            contactAutorise={contactAutorise}
            onChange={(destinataire) =>
              setQuestions(questions.map((q) => (q.cle === question.cle ? { ...q, destinataire } : q)))
            }
          />
          <button
            type="button"
            className={styles.bouton}
            aria-label={`Retirer la question ${index + 1}`}
            onClick={() => setQuestions(questions.filter(({ cle }) => cle !== question.cle))}
          >
            Retirer
          </button>
        </div>
      ))}
      <button
        type="button"
        className={styles.bouton}
        onClick={() =>
          setQuestions([
            ...questions,
            { cle: crypto.randomUUID(), texte: "", destinataire: contactAutorise ? "client" : "cabinet" },
          ])
        }
      >
        + Ajouter une question
      </button>
      {client + cabinet > 0 ? (
        <>
          <div className={shared.field}>
            <label className={shared.label} htmlFor="message-demande">
              Message <span className={shared.optional}>(facultatif, affiché {client && cabinet ? "au client et au cabinet" : client ? "au client" : "au cabinet"})</span>
            </label>
            <textarea
              id="message-demande"
              className={shared.textarea}
              maxLength={1000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
          <button type="submit" disabled={pending} className={`${shared.button} ${shared.buttonPrimary}`}>
            {pending
              ? "Enregistrement…"
              : `Valider : ${[client ? `${client} au client` : "", cabinet ? `${cabinet} au cabinet` : ""].filter(Boolean).join(", ")}`}
          </button>
        </>
      ) : null}
      {error ? (
        <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
