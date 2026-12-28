"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { titreCourt } from "@/components/demande/titres";
import { Avatar } from "@/components/ui/avatar";
import { Icone } from "@/components/ui/icone";
import { Logo } from "@/components/ui/logo";
import type { Destinataire, ElementPropose } from "@/lib/engine/demandes";
import { insecable, pluriel, prenomDe } from "@/lib/format";
import { creerDemandeAction, type DemandeFaite as Resultat } from "./actions";
import styles from "./composeur.module.css";
import { DemandeFaite } from "./demande-faite";

type Question = { cle: string; texte: string; destinataire: Destinataire };
const AUTRE = { client: "cabinet", cabinet: "client" } as const;

/**
 * Une seule demande pour tout ce qui manque à l'étape actuelle. Le moteur prépare, la personne
 * relit, retire, ajoute, puis valide. Rien n'est demandé avant ce geste.
 */
export function Composeur({
  dossierId,
  client,
  societe,
  cabinet,
  proposes,
  contactAutorise,
  dejaVenu,
  questionPosee,
}: {
  dossierId: string;
  client: string;
  societe: string | null;
  cabinet: string;
  proposes: readonly ElementPropose[];
  contactAutorise: boolean;
  /** Le client a déjà un lien : il garde le même. */
  dejaVenu: boolean;
  /** Question déjà écrite, venue d'une contradiction. */
  questionPosee: string;
}) {
  const router = useRouter();
  const versClient: Destinataire = contactAutorise ? "client" : "cabinet";
  const [retires, setRetires] = useState<Record<string, boolean>>(() =>
    // On vient poser une question précise : le reste de la liste attend.
    questionPosee ? Object.fromEntries(proposes.map(({ code }) => [code, true])) : {}
  );
  const [destinataires, setDestinataires] = useState<Record<string, Destinataire>>({});
  const [questions, setQuestions] = useState<Question[]>(() =>
    questionPosee ? [{ cle: "posee", texte: questionPosee, destinataire: versClient }] : []
  );
  const [message, setMessage] = useState("");
  const [ecrire, setEcrire] = useState(false);
  /** Même contenu, mêmes identifiants : renvoyer après une coupure ne crée pas de doublon. */
  const [envoi, setEnvoi] = useState<{ contenu: string; ids: Record<Destinataire, string> } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [actualise, actualiser] = useTransition();
  const pending = enCours || actualise;
  const [error, setError] = useState<string | null>(null);
  const [fait, setFait] = useState<Resultat | null>(null);
  const derniere = useRef<HTMLInputElement>(null);
  const prenom = prenomDe(client);

  const choisi = ({ code, enPlus, facultatif }: ElementPropose) => !(retires[code] ?? (enPlus || facultatif));
  const vers = ({ code, destinataire }: ElementPropose): Destinataire =>
    contactAutorise ? (destinataires[code] ?? destinataire) : "cabinet";
  const elements = proposes.filter(choisi).map((element) => ({ code: element.code, destinataire: vers(element) }));
  const posees = questions
    .filter(({ texte }) => texte.trim())
    .map(({ texte, destinataire }) => ({ texte, destinataire: contactAutorise ? destinataire : ("cabinet" as const) }));
  const compter = (d: Destinataire) => [...elements, ...posees].filter(({ destinataire }) => destinataire === d).length;
  const total = elements.length + posees.length;
  const provisoires = proposes.filter(({ provisoire }) => provisoire).length;
  const dehors = proposes.filter((element) => !choisi(element));
  const colonnes: readonly Destinataire[] = contactAutorise ? ["client", "cabinet"] : ["cabinet"];
  const qui = { client: { nom: client, ou: dejaVenu ? "Avec le lien qu'il a déjà" : "Sur son téléphone, avec un lien" }, cabinet: { nom: cabinet, ou: "Dans son espace, sans lien" } };

  const ajoutees = questions.length;
  useEffect(() => {
    if (ajoutees > 0) derniere.current?.focus();
  }, [ajoutees]);

  async function valider() {
    if (pending) return;
    const contenu = JSON.stringify([message, elements, posees]);
    const ids = envoi?.contenu === contenu ? envoi.ids : { client: crypto.randomUUID(), cabinet: crypto.randomUUID() };
    setEnvoi({ contenu, ids });
    setEnCours(true);
    setError(null);
    try {
      const resultat = await creerDemandeAction({ dossierId, ids, message, elements, questions: posees });
      if (resultat.success) {
        setFait({ client: resultat.client, cabinet: resultat.cabinet, courrier: resultat.courrier });
        window.scrollTo(0, 0);
      } else {
        setError(resultat.error);
      }
      actualiser(() => router.refresh());
    } catch {
      setError("Connexion interrompue. Réessayez : la demande ne sera pas créée deux fois.");
    } finally {
      setEnCours(false);
    }
  }

  if (fait) return <DemandeFaite {...fait} dossierId={dossierId} prenom={prenom} cabinetNom={cabinet} />;

  const deplacer = (element: ElementPropose) => setDestinataires({ ...destinataires, [element.code]: AUTRE[vers(element)] });

  return (
    <div className={`${styles.page} ${contactAutorise ? "" : styles.sansApercu}`}>
      <main className={styles.liste}>
        <Link href={`/equipe/dossiers/${dossierId}` as Route} className={styles.retour}>
          <Icone nom="x" />
          {societe || client}
        </Link>
        <h1>{total === 0 ? insecable("Que voulez-vous demander ?") : questionPosee ? "Votre question est prête, relisez-la" : "La demande est prête, relisez-la"}</h1>
        {provisoires > 0 ? (
          <p className={styles.provisoire}>
            <Icone nom="seal-question" />
            Liste provisoire : l&apos;expert-comptable ne l&apos;a pas encore validée.
          </p>
        ) : null}
        {contactAutorise ? null : (
          <p className={styles.provisoire}>
            <Icone nom="buildings" />
            Le cabinet n&apos;a pas autorisé le contact direct : tout passe par lui.
          </p>
        )}
        <div className={contactAutorise ? styles.colonnes : undefined}>
          {colonnes.map((destinataire) => (
            <section key={destinataire} aria-label={qui[destinataire].nom}>
              <div className={styles.qui}>
                <Avatar nom={qui[destinataire].nom} ton={destinataire === "cabinet" ? "societe" : undefined} />
                <div>
                  <b>{qui[destinataire].nom}</b>
                  <small>{qui[destinataire].ou}</small>
                </div>
                <span key={compter(destinataire)} className={styles.nombre}>
                  {compter(destinataire)}
                </span>
              </div>
              <ul>
                {proposes
                  .filter((element) => choisi(element) && vers(element) === destinataire)
                  .map((element) => (
                    <li key={element.code}>
                      <Icone nom={element.genre === "document" ? "camera" : "chat-centered-text"} />
                      <span title={element.libelle}>
                        {insecable(titreCourt(element))}
                        {element.motif ? <small>{element.motif}</small> : null}
                      </span>
                      <Menu sujet={titreCourt(element)}>
                        <p>{insecable(element.libelle)}</p>
                        {contactAutorise ? (
                          <button type="button" onClick={() => deplacer(element)}>
                            Demander {destinataire === "client" ? "plutôt au cabinet" : `plutôt à ${prenom}`}
                          </button>
                        ) : null}
                        <button type="button" onClick={() => setRetires({ ...retires, [element.code]: true })}>
                          Ne pas demander
                        </button>
                      </Menu>
                    </li>
                  ))}
                {questions
                  .filter((question) => question.destinataire === destinataire)
                  .map((question) => (
                    <li key={question.cle} className={styles.libre}>
                      <Icone nom="chat-text" />
                      <input
                        ref={question === questions.at(-1) ? derniere : undefined}
                        aria-label={`Votre question à ${qui[destinataire].nom}`}
                        placeholder="Votre question"
                        maxLength={300}
                        value={question.texte}
                        onChange={(event) =>
                          setQuestions(questions.map((q) => (q.cle === question.cle ? { ...q, texte: event.target.value } : q)))
                        }
                      />
                      <button
                        type="button"
                        aria-label="Retirer cette question"
                        onClick={() => setQuestions(questions.filter(({ cle }) => cle !== question.cle))}
                      >
                        <Icone nom="x" />
                      </button>
                    </li>
                  ))}
                <li className={styles.ajouter}>
                  <button type="button" onClick={() => setQuestions([...questions, { cle: crypto.randomUUID(), texte: "", destinataire }])}>
                    <Icone nom="plus" />
                    Ajouter une question
                  </button>
                </li>
              </ul>
            </section>
          ))}
        </div>
        {dehors.length > 0 ? (
          <details className={styles.dehors} open={total === 0 || undefined}>
            <summary>
              {pluriel(dehors.length, "autre point possible, non demandé", "autres points possibles, non demandés")}
              <Icone nom="caret-down" />
            </summary>
            <ul>
              {dehors.map((element) => (
                <li key={element.code}>
                  <span>
                    {insecable(element.libelle)}
                    <small>
                      {[element.facultatif ? "Facultatif" : null, `Pour ${vers(element) === "client" ? prenom : "le cabinet"}`, element.motif]
                        .filter(Boolean)
                        .join(". ")}
                    </small>
                  </span>
                  <button type="button" className="btn btn2 btnp" aria-label={`Demander : ${element.libelle}`} onClick={() => setRetires({ ...retires, [element.code]: false })}>
                    <Icone nom="plus" />
                    Demander
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {ecrire ? (
          <div className={styles.message}>
            <label className="etiquette" htmlFor="message-demande">
              Message affiché avec la demande
            </label>
            <textarea
              id="message-demande"
              className="champ"
              maxLength={1000}
              autoFocus
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="avis rouge">
            <Icone nom="warning-circle" />
            {error}
          </p>
        ) : null}
      </main>

      {contactAutorise ? (
        <aside className={styles.apercu} aria-hidden="true">
          <div className={styles.telephone}>
            <div className={styles.ecran}>
              <Logo clair />
              <b className="serif">
                Bonjour {prenom}
                {societe ? `, créons ${societe}` : ""}
              </b>
              <p>{message.trim() || `${cabinet} nous a confié la création de votre société.`}</p>
              <ul>
                {(() => {
                  const chez = proposes.filter((e) => choisi(e) && vers(e) === "client");
                  const pieces = chez.filter(({ genre }) => genre === "document").length;
                  const simples = compter("client") - pieces;
                  return (
                    <>
                      {simples > 0 ? (
                        <li>
                          <Icone nom="chat-centered-text" />
                          {pluriel(simples, "question simple", "questions simples")}
                        </li>
                      ) : null}
                      {pieces > 0 ? (
                        <li>
                          <Icone nom="camera" />
                          {pluriel(pieces, "document à photographier", "documents à photographier")}
                        </li>
                      ) : null}
                      {simples + pieces === 0 ? <li>Rien à fournir</li> : null}
                    </>
                  );
                })()}
              </ul>
              <span className="btn btna">Commencer</span>
            </div>
          </div>
          <p>Ce que {prenom} verra</p>
        </aside>
      ) : null}

      <footer className={styles.bas}>
        <button type="button" className={`lien ${styles.ecrire}`} aria-expanded={ecrire} onClick={() => setEcrire(!ecrire)}>
          <Icone nom="chat-text" />
          <span>{ecrire ? "Fermer le message" : "Ajouter un message"}</span>
        </button>
        <button type="button" className="btn btn1" disabled={pending || total === 0} aria-busy={pending} onClick={() => void valider()}>
          {total === 0 ? "Rien à valider" : total === 1 ? "Valider l'élément" : `Valider les ${total} éléments`}
          <Icone nom="check" />
        </button>
      </footer>
    </div>
  );
}

function Menu({ sujet, children }: { sujet: string; children: React.ReactNode }) {
  return (
    <details className={styles.menu}>
      <summary aria-label={`Options : ${sujet}`}>
        <Icone nom="dots-three-vertical" />
      </summary>
      <div>{children}</div>
    </details>
  );
}
