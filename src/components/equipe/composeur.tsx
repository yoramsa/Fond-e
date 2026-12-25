"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import shared from "@/app/shared.module.css";
import { badge } from "@/components/dossier/badge";
import { insecable } from "@/lib/format";
import type { Destinataire, ElementPropose } from "@/lib/engine/demandes";
import { creerDemandeAction, type DemandeFaite as Resultat } from "./actions";
import { DemandeFaite } from "./demande-faite";
import styles from "./equipe.module.css";

type Question = { cle: string; texte: string; destinataire: Destinataire };

const AUTRE = { client: "cabinet", cabinet: "client" } as const;
const GROUPES = {
  client: { titre: "Pour le client", ou: "Il répond sur sa page, avec son lien." },
  cabinet: { titre: "Pour le cabinet", ou: "Il répond dans son espace Légalgo. Aucun lien à lui envoyer." },
} as const;

function Basculer({ vers, sujet, onClick }: { vers: Destinataire; sujet: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.basculer} aria-label={`Demander plutôt au ${vers} : ${sujet}`} onClick={onClick}>
      Plutôt au {vers}
    </button>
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
  const [fait, setFait] = useState<Resultat | null>(null);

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
        setFait({ client: resultat.client, cabinet: resultat.cabinet });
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

  const indispensables = proposes.filter(({ facultatif, enPlus }) => !facultatif && !enPlus);
  const autres = proposes.filter(({ facultatif, enPlus }) => facultatif || enPlus);

  const precisions = (element: ElementPropose) => [
    ...(element.genre === "document" ? ["Document"] : []),
    ...(element.facultatif ? ["Facultatif"] : []),
    ...(autres.includes(element) ? [`Pour le ${vers(element)}`] : []),
  ];

  const ligne = (element: ElementPropose) => (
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
          {precisions(element).length > 0 ? <span className={styles.texte}>{precisions(element).join(" · ")}</span> : null}
        </span>
      </label>
      <span className={styles.cote}>
        {element.provisoire && !toutProvisoire ? (
          <span className={`${badge.badge} ${badge.attention}`} title={`Règle ${element.regle}, à valider par l'expert-comptable`}>
            Règle provisoire
          </span>
        ) : null}
        {contactAutorise ? (
          <Basculer
            vers={AUTRE[vers(element)]}
            sujet={element.libelle}
            onClick={() => setDestinataires({ ...destinataires, [element.code]: AUTRE[vers(element)] })}
          />
        ) : null}
      </span>
    </li>
  );

  const saisie = (
    <>
      <p className={styles.texte}>
        {indispensables.length > 0
          ? `Tout ce qui manque à l'étape « ${etape} », en une seule fois. Décochez ce que vous ne voulez pas demander, puis validez.`
          : "Rien d'indispensable ne manque à cette étape."}
        {contactAutorise ? "" : " Le cabinet n'a pas autorisé le contact direct : la demande lui sera adressée."}
      </p>
      {toutProvisoire ? (
        <p className={styles.provisoire}>
          <span className={`${badge.badge} ${badge.attention}`}>Règles provisoires</span> Liste à valider par
          l&apos;expert-comptable. Rien ne part sans votre relecture.
        </p>
      ) : null}
      {(["client", "cabinet"] as const).map((destinataire) => {
        const groupe = indispensables.filter((element) => vers(element) === destinataire);
        return groupe.length > 0 ? (
          <section key={destinataire} className={styles.groupe}>
            <h3 className={styles.titre}>
              {GROUPES[destinataire].titre} ({groupe.length})
            </h3>
            <p className={styles.texte}>{GROUPES[destinataire].ou}</p>
            <ul className={styles.elements}>{groupe.map(ligne)}</ul>
          </section>
        ) : null;
      })}
      {autres.length > 0 ? (
        <details className={styles.demande}>
          <summary>Autres points possibles ({autres.length}), non demandés d&apos;office</summary>
          <ul className={styles.elements}>{autres.map(ligne)}</ul>
        </details>
      ) : null}
      {questions.map((question, index) => (
        <div key={question.cle} className={styles.question}>
          <input
            className={shared.input}
            aria-label={`Question ${index + 1}`}
            placeholder={`Votre question au ${contactAutorise ? question.destinataire : "cabinet"}`}
            maxLength={300}
            value={question.texte}
            onChange={(event) =>
              setQuestions(questions.map((q) => (q.cle === question.cle ? { ...q, texte: event.target.value } : q)))
            }
          />
          {contactAutorise ? (
            <Basculer
              vers={AUTRE[question.destinataire]}
              sujet={`question ${index + 1}`}
              onClick={() =>
                setQuestions(
                  questions.map((q) => (q.cle === question.cle ? { ...q, destinataire: AUTRE[q.destinataire] } : q))
                )
              }
            />
          ) : null}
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
    </>
  );

  return (
    <form id="demande" className={styles.card} onSubmit={(event) => void valider(event)}>
      <h2 className={styles.titre}>{indispensables.length > 0 && !fait ? "Demande à préparer" : "Demandes"}</h2>
      {fait ? <DemandeFaite {...fait} /> : null}
      {indispensables.length > 0 && !fait ? (
        saisie
      ) : (
        <details className={styles.demande}>
          <summary>
            {indispensables.length > 0 ? `Pas encore demandé (${indispensables.length})` : "Demander autre chose"}
          </summary>
          <div className={styles.suite}>{saisie}</div>
        </details>
      )}
      {error ? (
        <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
