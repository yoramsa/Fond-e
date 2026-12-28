"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import type { ResultatReponses } from "@/components/dossier/actions";
import { useUploads, type Depot, type UploadItem } from "@/components/upload/use-uploads";
import { Icone } from "@/components/ui/icone";
import { Logo } from "@/components/ui/logo";
import type { ElementAffiche } from "@/lib/engine/demandes";
import { lireReponse, NE_SAIT_PAS } from "@/lib/engine/informations";
import { insecable } from "@/lib/format";
import { Champ } from "./champ";
import { EtapeDocument } from "./etape-document";
import { Fin, type Suite } from "./fin";
import { estARemplacer, titreCourt } from "./titres";
import styles from "./parcours.module.css";

type Reponse = { valeur: string; etat: "envoi" | "ok" | "erreur"; message?: string };
type Vue = { nom: "debut" } | { nom: "fin" } | { nom: "etape"; id: string };

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/**
 * Tout ce qui est demandé, un élément par écran. On avance sans attendre le réseau : chaque réponse
 * part aussitôt, et la fin n'est annoncée qu'une fois tout confirmé par le serveur.
 */
export function Parcours({
  elements,
  depot,
  envoyer,
  titre,
  accueil,
  origine,
  message,
  suite,
  quitter,
  onCommencer,
}: {
  elements: readonly ElementAffiche[];
  depot: (elementId: string) => Depot;
  envoyer: (reponses: Record<string, string>) => Promise<ResultatReponses>;
  /** Ce que l'on fait, en quelques mots : « Créons Atelier Boréal ». */
  titre: string;
  /** Grand titre de la première visite. */
  accueil: React.ReactNode;
  origine: string;
  message: string | null;
  suite: Suite;
  /** Où revenir, pour une personne connectée. */
  quitter?: Route;
  /** Le premier geste de la personne. */
  onCommencer?: () => void;
}) {
  const router = useRouter();
  const [, actualiser] = useTransition();
  const [reponses, setReponses] = useState<Record<string, Reponse>>({});
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [passes, setPasses] = useState<readonly string[]>([]);
  const [invalide, setInvalide] = useState<string | null>(null);
  const [historique, setHistorique] = useState<Vue[]>([]);
  /** Sens du dernier déplacement ; aucun tant que la personne n'a pas bougé. */
  const [sens, setSens] = useState<"avance" | "recule" | null>(null);
  const { items, add, remove, send } = useUploads();
  const [cibles, setCibles] = useState<Record<string, string>>({});

  const fichiersDe = (id: string) => items.filter((item) => cibles[item.id] === id);
  const fait = (element: ElementAffiche): boolean => {
    if (element.genre === "document") {
      return element.etat !== "attendu" || fichiersDe(element.id).some(({ status }) => status === "ok" || status === "envoi");
    }
    const locale = reponses[element.id];
    return locale ? locale.etat !== "erreur" : element.etat === "accepte";
  };
  const aFaire = elements.filter((element) => !fait(element) && !passes.includes(element.id));
  const restants = elements.filter((element) => !fait(element) && !element.facultatif);
  const enAttente =
    Object.values(reponses).some(({ etat }) => etat === "envoi") || items.some(({ status }) => status === "envoi");
  const refusees = elements.filter(({ id }) => reponses[id]?.etat === "erreur");

  const [vue, setVue] = useState<Vue>(() => (elements.length > 0 && restants.length === 0 ? { nom: "fin" } : { nom: "debut" }));
  const [premiere] = useState(() => elements.every(({ etat }) => etat === "attendu"));
  const titreRef = useRef<HTMLHeadingElement>(null);

  // La suite commence en haut de l'écran, et les lecteurs d'écran l'annoncent.
  const cle = vue.nom === "etape" ? vue.id : vue.nom;
  useEffect(() => {
    if (!sens) return;
    window.scrollTo(0, 0);
    titreRef.current?.focus({ preventScroll: true });
  }, [cle, sens]);

  useEffect(() => {
    if (!enAttente) return;
    const prevenir = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [enAttente]);

  function aller(suivante: Vue, arriere = false) {
    if (!sens) onCommencer?.();
    setInvalide(null);
    setSens(arriere ? "recule" : "avance");
    if (!arriere) setHistorique((avant) => [...avant, vue]);
    setVue(suivante);
  }
  function retour() {
    aller(historique.at(-1) ?? { nom: "debut" }, true);
    setHistorique((avant) => avant.slice(0, -1));
  }
  /** Le prochain élément encore ouvert après celui-ci, sinon le premier resté en arrière. */
  function continuer(depuis: string | null, exclus: readonly string[] = passes) {
    const rang = elements.findIndex(({ id }) => id === depuis);
    const ouverts = elements.filter((element) => element.id !== depuis && !fait(element) && !exclus.includes(element.id));
    const suivant = ouverts.find((element) => elements.indexOf(element) > rang) ?? ouverts[0];
    aller(suivant ? { nom: "etape", id: suivant.id } : { nom: "fin" });
  }

  async function enregistrer(element: ElementAffiche, valeur: string) {
    const noter = (reponse: Reponse) => setReponses((avant) => ({ ...avant, [element.id]: reponse }));
    noter({ valeur, etat: "envoi" });
    try {
      const resultat = await envoyer({ [element.code]: valeur });
      noter(
        resultat.success
          ? { valeur, etat: "ok" }
          : { valeur, etat: "erreur", message: resultat.champs?.[element.code] ?? resultat.error }
      );
      if (resultat.success) actualiser(() => router.refresh());
    } catch {
      noter({ valeur, etat: "erreur", message: "Connexion interrompue." });
    }
  }

  function repondre(element: ElementAffiche, valeur: string) {
    // Même vérification que le serveur : une réponse mal formée est signalée tout de suite.
    const lue = lireReponse({ type: element.type, choix: element.choix }, valeur);
    if ("erreur" in lue) {
      setInvalide(valeur.trim() ? lue.erreur : element.type === "choix" ? "Choisissez une réponse." : "Écrivez votre réponse.");
      return;
    }
    if (reponses[element.id]?.etat !== "ok" || reponses[element.id]?.valeur !== valeur) void enregistrer(element, valeur);
    continuer(element.id);
  }

  async function envoyerFichier(item: UploadItem, elementId: string) {
    await send(item, depot(elementId));
    actualiser(() => router.refresh());
  }
  function choisir(fichiers: FileList | null, elementId: string) {
    // Un refus ou un échec précédent n'a plus d'intérêt une fois un autre fichier choisi.
    for (const { id, status } of fichiersDe(elementId)) if (status === "refuse" || status === "erreur") remove(id);
    const ajoutes = add(fichiers);
    setCibles((avant) => ({ ...avant, ...Object.fromEntries(ajoutes.map(({ id }) => [id, elementId])) }));
    for (const item of ajoutes) if (item.status === "en_attente") void envoyerFichier(item, elementId);
  }

  const element = vue.nom === "etape" ? elements.find(({ id }) => id === vue.id) : undefined;
  const position = element ? elements.indexOf(element) + 1 : 0;
  const documents = elements.filter(({ genre }) => genre === "document");
  const questions = elements.length - documents.length;
  const photo = element?.genre === "document";

  const liste = (
    <ul className={styles.liste}>
      {elements.map((e) => {
        const ok = fait(e);
        const erreur = reponses[e.id]?.etat === "erreur";
        const suivant = !ok && e.id === aFaire[0]?.id;
        return (
          <li key={e.id} className={ok ? styles.recu : suivant ? styles.suivant : undefined}>
            <button type="button" onClick={() => aller({ nom: "etape", id: e.id })}>
              <Icone nom={ok ? "check-circle-fill" : suivant ? "arrow-circle-right" : "circle"} />
              <span className={styles.nom}>{insecable(titreCourt(e))}</span>
              <span className={styles.note}>
                {erreur
                  ? "À renvoyer"
                  : ok
                    ? e.genre === "document"
                      ? e.etat === "accepte" ? "C'est bon" : "Reçu"
                      : "Modifier"
                    : estARemplacer(e)
                      ? "À remplacer"
                      : suivant ? "À suivre" : e.facultatif ? "Facultatif" : ""}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const probleme =
    refusees.length > 0 && !(element && reponses[element.id]?.etat === "erreur") ? (
      <div className={`avis rouge ${styles.probleme}`} role="alert">
        <Icone nom="wifi-slash" />
        <div>
          <b>{pluriel(refusees.length, "réponse n'est pas enregistrée", "réponses ne sont pas enregistrées")}</b>
          <p className="petit">{reponses[refusees[0]!.id]?.message} Elle est gardée ici : rien n&apos;est perdu.</p>
          <button
            type="button"
            className="lien"
            onClick={() => refusees.forEach((e) => void enregistrer(e, reponses[e.id]!.valeur))}
          >
            Réessayer
          </button>
        </div>
      </div>
    ) : null;

  return (
    <div className={`${styles.cadre} ${photo ? styles.photo : ""} ${vue.nom === "debut" && premiere ? styles.sombre : ""}`}>
      <aside className={styles.cote}>
        <Logo clair />
        <h2>{titre}</h2>
        <ul className={styles.sommaire} aria-label="Avancement">
          {elements.map((e) => (
            <li key={e.id} className={fait(e) ? styles.recu : e === element ? styles.suivant : undefined}>
              <Icone nom={fait(e) ? "check-circle-fill" : e === element ? "arrow-circle-right" : "circle"} />
              {insecable(titreCourt(e))}
            </li>
          ))}
        </ul>
        <p>{origine}</p>
      </aside>

      <main className={styles.zone}>
        {element ? (
          <>
            <div className={styles.haut}>
              <button type="button" className={styles.retour} onClick={retour}>
                <Icone nom="arrow-left" />
                <span className={styles.mot}>Retour</span>
              </button>
              <b className={`coupe ${styles.titre}`} aria-hidden="true">
                {titre}
              </b>
              <span className={styles.compteur} role="status">
                {enAttente ? (
                  <>
                    <span className="tourne" /> Envoi
                  </>
                ) : Object.keys(reponses).length + items.length > 0 && refusees.length === 0 ? (
                  <>
                    <Icone nom="cloud-check" /> Enregistré
                  </>
                ) : null}
                <span>
                  {position} sur {elements.length}
                </span>
              </span>
            </div>
            <Barre elements={elements} fait={fait} actuel={element.id} />
          </>
        ) : (
          <div className={styles.haut}>
            <span className={styles.logo}>
              <Logo clair />
            </span>
            {quitter ? (
              <Link href={quitter} className="lien">
                Revenir au dossier
              </Link>
            ) : null}
          </div>
        )}
        {probleme}

        <div key={cle} className={`${styles.ecran} ${sens ? styles[sens] : ""}`}>
          {vue.nom === "fin" ? (
            <Fin
              titreRef={titreRef}
              suite={suite}
              enAttente={enAttente}
              restants={restants.map(titreCourt)}
              facultatifs={elements.filter((e) => e.facultatif && !fait(e)).length}
              documents={documents}
              quitter={quitter}
              liste={liste}
              onReprendre={() => {
                setPasses([]);
                continuer(null, []);
              }}
            />
          ) : element?.genre === "document" ? (
            <EtapeDocument
              key={element.id}
              titreRef={titreRef}
              element={element}
              fichiers={fichiersDe(element.id)}
              enLecture={suite.lecture}
              dernier={!elements.some((e) => e.id !== element.id && !fait(e) && !passes.includes(e.id))}
              onChoisir={(fichiers) => choisir(fichiers, element.id)}
              onReessayer={(item) => void envoyerFichier(item, element.id)}
              onContinuer={() => continuer(element.id)}
              onPasser={() => {
                setPasses((avant) => [...avant, element.id]);
                continuer(element.id, [...passes, element.id]);
              }}
            />
          ) : element ? (
            <form
              noValidate
              className={styles.question}
              onSubmit={(event) => {
                event.preventDefault();
                repondre(element, saisies[element.id] ?? reponses[element.id]?.valeur ?? "");
              }}
            >
              <h1 ref={titreRef} tabIndex={-1} id="question">
                {insecable(element.libelle)}
              </h1>
              {element.aide ? <p className={styles.aide}>{element.aide}</p> : null}
              {element.etat === "accepte" && !reponses[element.id] ? (
                <p className={styles.aide}>Vous avez déjà répondu. Une nouvelle réponse remplacera la première.</p>
              ) : null}
              <div className={styles.champ}>
                <Champ
                  grand
                  id="reponse"
                  type={element.type}
                  choix={element.choix}
                  label={element.libelle}
                  valeur={
                    saisies[element.id] ??
                    (reponses[element.id]?.valeur === NE_SAIT_PAS ? "" : (reponses[element.id]?.valeur ?? ""))
                  }
                  invalide={invalide !== null || reponses[element.id]?.etat === "erreur"}
                  decritPar={invalide ? "invalide" : undefined}
                  onChange={(valeur) => {
                    setInvalide(null);
                    setSaisies((avant) => ({ ...avant, [element.id]: valeur }));
                  }}
                />
                {invalide || reponses[element.id]?.etat === "erreur" ? (
                  <p id="invalide" className="erreur" role="alert">
                    <Icone nom="warning-circle" />
                    {invalide ?? `${reponses[element.id]?.message} Votre réponse est gardée : renvoyez-la.`}
                  </p>
                ) : null}
              </div>
              <div className={styles.pied}>
                <button type="submit" className="btn btn1">
                  Continuer
                  <Icone nom="arrow-right" />
                </button>
                {element.facultatif ? (
                  <button
                    type="button"
                    className="lien"
                    onClick={() => {
                      setPasses((avant) => [...avant, element.id]);
                      continuer(element.id, [...passes, element.id]);
                    }}
                  >
                    Passer cette question
                  </button>
                ) : (
                  <button type="button" className="lien" onClick={() => repondre(element, NE_SAIT_PAS)}>
                    Je ne sais pas
                  </button>
                )}
              </div>
            </form>
          ) : premiere && Object.keys(reponses).length + items.length === 0 ? (
            <div className={styles.accueil}>
              <h1 ref={titreRef} tabIndex={-1}>
                {accueil}
              </h1>
              <p className={styles.chapeau}>{origine}</p>
              {message ? <p className={styles.message}>{message}</p> : null}
              <ul className={styles.promesses}>
                {questions > 0 ? (
                  <li>
                    <Icone nom="chat-centered-text" />
                    {pluriel(questions, "question simple", "questions simples")}
                  </li>
                ) : null}
                {documents.length > 0 ? (
                  <li>
                    <Icone nom="camera" />
                    {pluriel(documents.length, "document à photographier", "documents à photographier")}
                  </li>
                ) : null}
                <li>
                  <Icone nom="clock-counter-clockwise" />
                  Vous pouvez reprendre plus tard
                </li>
              </ul>
              <button type="button" className="btn btna" onClick={() => continuer(null)}>
                Commencer
              </button>
            </div>
          ) : (
            <div className={styles.reprise}>
              <h1 ref={titreRef} tabIndex={-1}>
                {restants.length === 0
                  ? "Tout est reçu"
                  : `Il reste ${pluriel(restants.length, "élément", "éléments")}`}
              </h1>
              <p className={styles.chapeau}>Tout ce que vous avez envoyé est gardé.</p>
              {message ? <p className={styles.message}>{message}</p> : null}
              {liste}
              <button type="button" className="btn btn1" onClick={() => continuer(null)}>
                {restants.length === 0 ? "Terminer" : "Reprendre"}
              </button>
            </div>
          )}
        </div>
        {element && restants.length > 0 ? (
          <button type="button" className={`lien ${styles.pause}`} onClick={() => aller({ nom: "fin" })}>
            Reprendre plus tard
          </button>
        ) : null}
      </main>
    </div>
  );
}

function Barre({
  elements,
  fait,
  actuel,
}: {
  elements: readonly ElementAffiche[];
  fait: (element: ElementAffiche) => boolean;
  actuel: string;
}) {
  return (
    <div className={styles.barre} aria-hidden="true">
      {elements.map((e) => (
        <i key={e.id} className={fait(e) ? styles.plein : e.id === actuel ? styles.encours : undefined} />
      ))}
    </div>
  );
}
