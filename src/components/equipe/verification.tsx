"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { repondreAction, setDocumentTypeAction, type Reponse } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { Visionneuse } from "@/components/visionneuse/visionneuse";
import type { PieceCode } from "@/lib/engine/pieces";
import { insecable } from "@/lib/format";
import { demanderLecture } from "@/lib/lecture-demande";
import styles from "./verification.module.css";

type Base = { cle: string; titre: string; valeur: string | null; note: string | null; page: number; repere: string | null };
/** Une question sur le document, déjà mise en mots par le serveur. */
export type QuestionAffichee = Base &
  (
    | { genre: "valeur" | "absente"; cible: string; champ: string; bon: string; corriger: string; date: boolean }
    | { genre: "signature"; cible: string }
    | { genre: "type_probable" | "autre"; cible: string; empreinte: string; bon: string }
    | { genre: "ecart"; cible: string; empreinte: string }
    | { genre: "type_contredit"; reconnu: string }
    | { genre: "type_inconnu" }
  );
export type InfoAffichee = {
  cible: string;
  label: string;
  valeur: string | null;
  /** Ce que Légalgo a lu, quand une personne a corrigé. */
  lue: string | null;
  corrige: boolean;
  doute: boolean;
  origine: string | null;
  page: number;
  repere: string | null;
};
type ControleAffiche = { cible: string; titre: string; explication: string; leve: boolean; ouiNon?: "oui" | "non" | null };
export type OptionType = { code: PieceCode; label: string };

export type DocumentAffiche = {
  id: string;
  nom: string;
  titre: string;
  societe: string;
  url: string;
  demande: string | null;
  etat: string | null;
  enCours: boolean;
  ecarte: boolean;
  /** Cible de la mise à l'écart. */
  horsSujet: string;
  type: PieceCode | null;
  corrige: boolean;
  /** Sa lecture n'a jamais été demandée. */
  jamaisLu: boolean;
  relire: string | null;
  iaPossible: boolean;
  lecture: string | null;
  infos: readonly InfoAffichee[];
  controles: readonly ControleAffiche[];
};

function Saisie({
  label,
  depart,
  date,
  pending,
  onValider,
  onAnnuler,
}: {
  label: string;
  depart: string;
  date?: boolean;
  pending: boolean;
  onValider: (valeur: string) => void;
  onAnnuler?: () => void;
}) {
  const [valeur, setValeur] = useState(depart);
  return (
    <form
      className={styles.saisie}
      onSubmit={(event) => {
        event.preventDefault();
        onValider(valeur);
      }}
    >
      <input
        className="champ"
        aria-label={label}
        value={valeur}
        maxLength={300}
        required
        autoFocus
        placeholder={date ? "Par exemple 10 décembre 2026" : undefined}
        onChange={(event) => setValeur(event.target.value)}
      />
      <div>
        <button type="submit" className="btn btn1 btnp" disabled={pending} aria-busy={pending}>
          Enregistrer
        </button>
        {onAnnuler ? (
          <button type="button" className="lien" onClick={onAnnuler}>
            Annuler
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** Le document d'un côté, une seule question de l'autre. Chaque réponse mène à la suivante. */
export function Verification({
  dossierId,
  document,
  question,
  position,
  precedent,
  suivant,
  apres,
  types,
  demande,
}: {
  dossierId: string;
  document: DocumentAffiche;
  question: QuestionAffichee | null;
  position: { rang: number; total: number } | null;
  precedent: Route | null;
  suivant: Route | null;
  /** Où aller une fois répondu : le point suivant, sinon le dossier. */
  apres: Route;
  types: { attendus: readonly OptionType[]; autres: readonly OptionType[] };
  demande: Route;
}) {
  const router = useRouter();
  const { run, ensuite, pending, error } = useAction();
  const [mode, setMode] = useState<"question" | "corriger" | "type" | "ia">("question");
  const [vise, setVise] = useState<InfoAffichee | null>(null);
  const [edite, setEdite] = useState<string | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  const precedente = useRef(question?.cle);
  const retour = `/equipe/dossiers/${dossierId}` as Route;

  // La question suivante est annoncée aux lecteurs d'écran et reprend l'attention du clavier.
  useEffect(() => {
    if (precedente.current === question?.cle) return;
    precedente.current = question?.cle;
    titre.current?.focus({ preventScroll: true });
  }, [question?.cle]);

  const cible = (nom: string, reste: Partial<Reponse> = {}): Reponse => ({ dossierId, documentId: document.id, cible: nom, ...reste });
  const repondre = (reponse: Reponse) =>
    void run(() => repondreAction(reponse)).then((ok) => {
      if (ok) router.replace(apres);
    });
  const changerType = (type: PieceCode | null) =>
    void run(async () => {
      const resultat = await setDocumentTypeAction(document.id, type);
      // Le type choisi dit quelles informations chercher : le document est relu avec lui.
      if (resultat.success) await demanderLecture(document.id).catch(() => undefined);
      return resultat;
    }).then((ok) => {
      if (ok) setMode("question");
    });

  const passage = vise ?? question;
  const reperes = [
    ...(passage?.repere ? [{ texte: passage.repere, actif: true }] : []),
    ...document.infos.flatMap(({ repere, page }) =>
      repere && repere !== passage?.repere && page === (passage?.page ?? 1) ? [{ texte: repere }] : []
    ),
  ];

  const choixType = (
    <div className={styles.types} role="group" aria-label="Type du document">
      {[
        { nom: types.attendus.length > 0 ? "Ce qui était demandé" : null, options: types.attendus },
        { nom: types.attendus.length > 0 ? "Autre document" : null, options: types.autres },
      ].map(({ nom, options }, i) =>
        options.length === 0 ? null : (
          <div key={i}>
            {nom ? <h3>{nom}</h3> : null}
            {options.map(({ code, label }) => (
              <button
                key={code}
                type="button"
                disabled={pending}
                aria-pressed={code === document.type}
                onClick={() => changerType(code)}
              >
                {label}
                <Icone nom={code === document.type ? "check" : "caret-right"} />
              </button>
            ))}
          </div>
        )
      )}
      {document.corrige ? (
        <button type="button" className="lien" disabled={pending} onClick={() => changerType(null)}>
          Laisser Légalgo reconnaître
        </button>
      ) : null}
    </div>
  );
  const ecarter = (
    <button
      type="button"
      className="btn btn2"
      disabled={pending}
      onClick={() => void run(() => repondreAction(cible(document.horsSujet), document.ecarte))}
    >
      <Icone nom={document.ecarte ? "arrow-counter-clockwise" : "prohibit"} />
      {document.ecarte ? "Reprendre ce document" : "Écarter ce document"}
    </button>
  );

  function contenu() {
    if (document.enCours) {
      return (
        <div className={styles.calme} role="status">
          <span className={styles.onde}>
            <Icone nom="waveform" />
          </span>
          <h1>Légalgo lit ce document</h1>
          <p>Quelques secondes. La page se met à jour toute seule.</p>
        </div>
      );
    }
    if (document.jamaisLu && mode === "question") {
      return (
        <div className={styles.calme}>
          <span className={styles.onde}>
            <Icone nom="clock" />
          </span>
          <h1>Ce document n&apos;a pas encore été lu</h1>
          <button type="button" className="btn btna" disabled={pending} aria-busy={pending} onClick={() => void run(() => demanderLecture(document.id))}>
            Lire ce document
          </button>
        </div>
      );
    }
    if (mode === "type") {
      return (
        <>
          <h1 ref={titre} tabIndex={-1}>
            Quel est ce document ?
          </h1>
          <p className={styles.note}>Légalgo le relira aussitôt avec ce type.</p>
          {choixType}
          {ecarter}
          <button type="button" className="lien" onClick={() => setMode("question")}>
            Annuler
          </button>
        </>
      );
    }
    if (mode === "ia") {
      return (
        <>
          <h1 ref={titre} tabIndex={-1}>
            Envoyer ce document à une IA ?
          </h1>
          <p className={styles.note}>
            Son texte, avec ses données personnelles, partira chez un fournisseur d&apos;IA extérieur. Ne le faites que si le
            client l&apos;accepte.
          </p>
          <button
            type="button"
            className="btn btn2"
            disabled={pending}
            onClick={() => void run(() => demanderLecture(document.id, "ia")).then(() => setMode("question"))}
          >
            Envoyer ce document
          </button>
          <button type="button" className="lien" onClick={() => setMode("question")}>
            Annuler
          </button>
        </>
      );
    }
    if (document.ecarte) {
      return (
        <>
          <h1 ref={titre} tabIndex={-1}>
            Document écarté
          </h1>
          <p className={styles.note}>Il ne compte plus dans le dossier. Une pièce encore nécessaire reste à demander.</p>
          {ecarter}
        </>
      );
    }
    if (!question) {
      return (
        <div className={styles.calme}>
          <span className={styles.ok}>
            <Icone nom="check-bold" />
          </span>
          <h1 ref={titre} tabIndex={-1}>
            Rien à vérifier ici
          </h1>
          <p>Ce document est en ordre.</p>
          <Link href={apres} className="btn btn1">
            {apres === retour ? "Revenir au dossier" : "Point suivant"}
            <Icone nom="arrow-right" />
          </Link>
        </div>
      );
    }
    const mauvais = (
      <button type="button" className="btn btn2" disabled={pending} onClick={() => setMode("type")}>
        <Icone nom="swap" />
        Ce n&apos;est pas le bon document
      </button>
    );
    const principal = (label: string, onClick: () => void) => (
      <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={onClick}>
        <Icone nom="check" />
        {label}
      </button>
    );
    return (
      <div key={question.cle} className={styles.question}>
        <h1 ref={titre} tabIndex={-1}>
          {insecable(question.titre)}
        </h1>
        {question.valeur ? (
          <div className={styles.provenance}>
            <p>
              <Icone nom="file-text" />
              {question.genre === "valeur" ? `Lu dans ce document, page ${question.page}` : "Ce que Légalgo en dit"}
            </p>
            <p className={styles.valeur}>
              <mark>{question.valeur}</mark>
            </p>
            {question.genre === "valeur" && !question.repere ? <p>Passage non localisé : vérifiez sur la page.</p> : null}
          </div>
        ) : null}
        {question.note ? <p className={styles.note}>{insecable(question.note)}</p> : null}
        {"cible" in question && (question.genre === "absente" || mode === "corriger") ? (
          <Saisie
            label={"champ" in question ? question.champ : question.titre}
            depart={question.valeur ?? ""}
            date={"date" in question && question.date}
            pending={pending}
            onValider={(valeur) => repondre(cible(question.cible, { valeur }))}
            onAnnuler={question.genre === "absente" ? undefined : () => setMode("question")}
          />
        ) : null}
        {question.genre === "valeur" && mode === "question" ? (
          <>
            {principal(question.bon, () => repondre(cible(question.cible, { valeur: question.valeur ?? "" })))}
            <button type="button" className="btn btn2" disabled={pending} onClick={() => setMode("corriger")}>
              <Icone nom="pencil-simple" />
              {question.corriger}
            </button>
          </>
        ) : null}
        {question.genre === "signature" ? (
          <div className={styles.ouiNon} role="group" aria-label={question.titre}>
            {(["oui", "non"] as const).map((valeur) => (
              <button
                key={valeur}
                type="button"
                className={`btn ${valeur === "oui" ? "btn1" : "btn2"}`}
                disabled={pending}
                onClick={() => repondre(cible(question.cible, { valeur }))}
              >
                {valeur === "oui" ? "Oui" : "Pas encore"}
              </button>
            ))}
          </div>
        ) : null}
        {question.genre === "type_probable" || question.genre === "autre"
          ? principal(question.bon, () => repondre(cible(question.cible, { empreinte: question.empreinte })))
          : null}
        {question.genre === "ecart" ? (
          <>
            <Link href={demande} className="btn btn1">
              <Icone nom="paper-plane-tilt" />
              Le redemander
            </Link>
            <button
              type="button"
              className="btn btn2"
              disabled={pending}
              onClick={() => repondre(cible(question.cible, { empreinte: question.empreinte }))}
            >
              <Icone nom="check" />
              Il convient quand même
            </button>
          </>
        ) : null}
        {question.genre === "type_contredit" ? principal(`C'est bien : ${question.reconnu}`, () => changerType(null)) : null}
        {question.genre === "type_inconnu" ? (
          <>
            {choixType}
            {ecarter}
          </>
        ) : (
          mauvais
        )}
      </div>
    );
  }

  const verifiees = document.infos.filter(({ valeur, doute }) => valeur !== null && !doute);
  return (
    <div className={styles.page}>
      <header className={styles.haut}>
        <Link href={`${retour}/documents` as Route} aria-label="Revenir aux documents du dossier">
          <Icone nom="arrow-left" />
        </Link>
        <p className="coupe">
          <span className="ordi">{document.titre}, </span>
          {document.societe}
        </p>
        <a href={document.url} target="_blank" rel="noreferrer" className={styles.fichier}>
          <Icone nom="arrow-square-out" />
          <span className="ordi">Ouvrir le fichier</span>
          <span className="masque tel">Ouvrir le fichier</span>
        </a>
      </header>
      <div className={styles.visionneuse}>
        <Visionneuse url={document.url} nom={document.nom} page={passage?.page ?? 1} reperes={reperes} />
      </div>
      <main className={styles.panneau}>
        <div className={styles.points}>
          <span role="status" className={position && !document.enCours ? styles.rang : undefined}>
            {position && !document.enCours ? `Point ${position.rang} sur ${position.total}` : document.titre}
          </span>
          {position && position.total > 1 ? (
            <nav aria-label="Points à régler">
              {[
                { href: precedent, nom: "Point précédent", icone: "caret-left" as const },
                { href: suivant, nom: "Point suivant", icone: "caret-right" as const },
              ].map(({ href, nom, icone }) =>
                href ? (
                  <Link key={nom} href={href} aria-label={nom} replace>
                    <Icone nom={icone} />
                  </Link>
                ) : (
                  <span key={nom} aria-hidden="true">
                    <Icone nom={icone} />
                  </span>
                )
              )}
            </nav>
          ) : null}
        </div>

        <div className={styles.corps}>
          {contenu()}
          {error ? (
            <p role="alert" className="erreur">
              <Icone nom="warning-circle" />
              {error}
            </p>
          ) : null}
        </div>

        {document.enCours ? null : (
          <div className={styles.details}>
            {document.infos.length > 0 ? (
              <details open={!question || undefined}>
                <summary>
                  <Icone nom="check-circle-fill" />
                  {verifiees.length === 0
                    ? "Informations de ce document"
                    : verifiees.length === 1
                      ? "1 information déjà vérifiée"
                      : `${verifiees.length} informations déjà vérifiées`}
                  <Icone nom="caret-down" />
                </summary>
                <ul className={styles.infos}>
                  {document.infos.map((info) => (
                    <li key={info.cible} className={vise?.cible === info.cible ? styles.vise : undefined}>
                      {edite === info.cible ? (
                        <Saisie
                          label={info.label}
                          depart={info.valeur ?? ""}
                          pending={pending}
                          onAnnuler={() => setEdite(null)}
                          onValider={(valeur) =>
                            void run(() => repondreAction(cible(info.cible, { valeur }))).then((ok) => {
                              if (ok) ensuite(() => setEdite(null));
                            })
                          }
                        />
                      ) : (
                        <>
                          <button
                            type="button"
                            className={styles.info}
                            onClick={() => setVise(vise?.cible === info.cible ? null : info)}
                            aria-pressed={vise?.cible === info.cible}
                            aria-label={`Montrer dans le document : ${info.label}`}
                          >
                            <small>{info.label}</small>
                            <b className={info.valeur === null || info.doute ? styles.douteux : undefined}>{info.valeur ?? "Non trouvé"}</b>
                          </button>
                          <button type="button" className={styles.modifier} aria-label={`Corriger : ${info.label}`} onClick={() => setEdite(info.cible)}>
                            <Icone nom="pencil-simple" />
                          </button>
                          {vise?.cible === info.cible ? (
                            <p className={styles.origine}>
                              {info.origine}
                              {info.corrige ? (
                                <button type="button" className="lien" disabled={pending} onClick={() => void run(() => repondreAction(cible(info.cible), true))}>
                                  Revenir à la lecture{info.lue ? ` : ${info.lue}` : ""}
                                </button>
                              ) : null}
                            </p>
                          ) : null}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            {document.controles.length > 0 ? (
              <details>
                <summary>
                  <Icone nom="seal-check" />
                  {document.controles.length === 1 ? "1 contrôle fait" : `${document.controles.length} contrôles faits`}
                  <Icone nom="caret-down" />
                </summary>
                <ul className={styles.controles}>
                  {document.controles.map((controle) => (
                    <li key={controle.cible}>
                      <b>{controle.titre}</b>
                      <p>{controle.explication}</p>
                      {controle.leve || controle.ouiNon ? (
                        <button type="button" className="lien" disabled={pending} onClick={() => void run(() => repondreAction(cible(controle.cible), true))}>
                          {controle.leve ? "Vérifié par l'équipe. Annuler" : `Réponse : ${controle.ouiNon}. Modifier`}
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <details>
              <summary>
                <Icone nom="files" />
                Ce fichier
                <Icone nom="caret-down" />
              </summary>
              <div className={styles.outils}>
                <p>
                  {document.nom}
                  {document.demande ? `, en réponse à : ${document.demande}` : ""}.{document.etat ? ` ${document.etat}` : ""}
                  {document.lecture ? ` ${document.lecture}` : ""}
                </p>
                <a className="lien" href={`${document.url}?telecharger=oui`}>
                  <Icone nom="download-simple" />
                  Télécharger
                </a>
                {document.relire ? (
                  <button type="button" className="lien" disabled={pending} onClick={() => void run(() => demanderLecture(document.id))}>
                    <Icone nom="arrow-clockwise" />
                    {document.relire}
                  </button>
                ) : null}
                {document.ecarte ? null : (
                  <button type="button" className="lien" onClick={() => setMode("type")}>
                    <Icone nom="swap" />
                    Changer le type, ou l&apos;écarter
                  </button>
                )}
                {document.iaPossible ? (
                  <button type="button" className="lien" onClick={() => setMode("ia")}>
                    <Icone nom="sparkle" />
                    Demander l&apos;aide d&apos;une IA
                  </button>
                ) : null}
              </div>
            </details>
          </div>
        )}

        {question && question.genre !== "ecart" && !document.enCours && !document.ecarte ? (
          <div className={styles.barre}>
            <Link href={`${retour}/documents` as Route} className="btn btn2 btnp">
              Retour
            </Link>
            <Link href={demande} className="btn btn2 btnp">
              Demander une précision
            </Link>
          </div>
        ) : null}
      </main>
    </div>
  );
}
