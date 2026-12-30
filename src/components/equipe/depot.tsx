"use client";

import type { Route } from "next";
import { useState } from "react";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import type { Depot, Regularisation } from "@/lib/engine/depot";
import { formatDate, formatDateTime, insecable, pluriel } from "@/lib/format";
import { noterDecisionAction, noterDemandeGreffeAction, noterDepotAction, repondreGreffeAction } from "./actions";
import styles from "./depot.module.css";

type PieceDuDepot = { code: string; label: string; document: { id: string; nom: string } | null; reste: string | null; href: Route };
type Props = {
  dossierId: string;
  retour: Route;
  nom: string;
  pieces: PieceDuDepot[];
  /** Toutes les pièces sont réunies : la formalité peut être déposée. */
  pret: boolean;
  preuve: { id: string; nom: string } | null;
  deposerPreuve: Route;
  deposerKbis: Route;
  demander: Route;
  actif: Depot | null;
  depots: readonly Depot[];
};

const GUICHET = "https://procedures.inpi.fr";
const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
const maintenant = () => new Date().toLocaleString("sv-SE").slice(0, 16).replace(" ", "T");

function Erreur({ texte }: { texte: string | null }) {
  return texte ? (
    <p role="alert" className="avis rouge">
      <Icone nom="warning-circle" />
      {texte}
    </p>
  ) : null;
}

function Pieces({ pieces }: Pick<Props, "pieces">) {
  const manquantes = pieces.filter(({ reste }) => reste).length;
  return (
    <section className={styles.bloc} aria-label="Pièces à joindre">
      <h2>{manquantes > 0 ? `${pluriel(manquantes, "pièce manque", "pièces manquent")} encore` : "Les pièces à joindre"}</h2>
      <ul className={styles.pieces}>
        {pieces.map(({ code, label, document, reste, href }) => (
          <li key={code}>
            <Icone nom={reste ? "circle-dashed" : "check-circle-fill"} />
            <span>
              <b>{label}</b>
              {reste ?? document?.nom}
            </span>
            {reste ? (
              <Link href={href} className="lien">
                Voir
              </Link>
            ) : document ? (
              <a href={`/fichiers/${document.id}?telecharger`} className="lien" aria-label={`Télécharger : ${label}`}>
                Télécharger
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function NoterDepot({ dossierId, preuve, deposerPreuve }: Pick<Props, "dossierId" | "preuve" | "deposerPreuve">) {
  const { run, pending, error } = useAction();
  const [id] = useState(() => crypto.randomUUID());
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(aujourdhui);
  return (
    <section className={styles.bloc} aria-label="Déposer à l'INPI">
      <h2>Déposer à l&apos;INPI</h2>
      <ol className={styles.consignes}>
        <li>
          Ouvrez le{" "}
          <a href={GUICHET} target="_blank" rel="noreferrer" className="lien">
            Guichet unique
          </a>{" "}
          et déposez la formalité avec les pièces.
        </li>
        <li>
          {preuve ? (
            <>
              Preuve ajoutée : <a href={`/fichiers/${preuve.id}`} className="lien">{preuve.nom}</a>
            </>
          ) : (
            <>
              Récupérez la preuve de dépôt, puis{" "}
              <Link href={deposerPreuve} className="lien">
                ajoutez-la au dossier
              </Link>
              .
            </>
          )}
        </li>
        <li>Notez ici la référence. Légalgo ne dépose rien à votre place.</li>
      </ol>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => noterDepotAction(dossierId, id, reference, date));
        }}
      >
        <label htmlFor="reference" className="etiquette">
          Référence du dépôt
        </label>
        <input id="reference" className="champ" maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} />
        <label htmlFor="depose-le" className="etiquette">
          Date du dépôt
        </label>
        <input id="depose-le" type="date" className="champ" value={date} max={aujourdhui()} onChange={(event) => setDate(event.target.value)} />
        <button type="submit" className="btn btn1" disabled={!preuve || reference.trim().length < 2 || !date || pending} aria-busy={pending}>
          Noter le dépôt
          <Icone nom="check" />
        </button>
        {preuve ? null : <p className="doux">Il manque la preuve de dépôt.</p>}
      </form>
      <Erreur texte={error} />
    </section>
  );
}

function RepondreAuGreffe({ demande, demander }: { demande: Regularisation; demander: Route }) {
  const { run, pending, error } = useAction();
  const [reponse, setReponse] = useState("");
  const [depasse] = useState(() => Date.parse(demande.objectif_le) < Date.now());
  return (
    <section className={styles.bloc} aria-label="Demande du greffe">
      <h2>Le greffe demande une correction</h2>
      <p className={`avis ${depasse ? "rouge" : "ambre"}`} role="status">
        <Icone nom={depasse ? "warning-circle" : "clock"} />
        {depasse ? "Le délai de 48 heures est dépassé depuis le " : "À faire avant le "}
        {formatDateTime(demande.objectif_le)}
      </p>
      <blockquote>{demande.motif}</blockquote>
      <p>
        Il faut une nouvelle pièce ?{" "}
        <Link href={demander} className="lien">
          Demandez-la au client ou au cabinet
        </Link>
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => repondreGreffeAction(demande.id, reponse));
        }}
      >
        <label htmlFor="reponse-greffe" className="etiquette">
          Qu&apos;avez-vous répondu sur le Guichet unique ?
        </label>
        <textarea id="reponse-greffe" className="champ" rows={3} maxLength={1000} value={reponse} onChange={(event) => setReponse(event.target.value)} />
        <button type="submit" className="btn btn1" disabled={!reponse.trim() || pending} aria-busy={pending}>
          J&apos;ai répondu au greffe
          <Icone nom="check" />
        </button>
      </form>
      <Erreur texte={error} />
    </section>
  );
}

const NOUVELLES = { accepte: "Le dossier est accepté", demande: "Il demande une correction", rejete: "Il rejette le dépôt" } as const;

function SuivreLeGreffe({ depot }: { depot: Depot }) {
  const { run, pending, error } = useAction();
  const [id] = useState(() => crypto.randomUUID());
  const [nouvelle, setNouvelle] = useState<keyof typeof NOUVELLES | null>(null);
  const [date, setDate] = useState(aujourdhui);
  const [heure, setHeure] = useState(maintenant);
  const [motif, setMotif] = useState("");
  const complete = nouvelle === "accepte" ? date : nouvelle === "demande" ? heure && motif.trim() : date && motif.trim();
  return (
    <section className={styles.bloc} aria-label="Décision du greffe">
      <h2>Qu&apos;a répondu le greffe ?</h2>
      <p>{insecable("Regardez le Guichet unique chaque jour : Légalgo n'y est pas relié. Notez sa réponse dès qu'elle arrive.")}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (nouvelle === "demande") void run(() => noterDemandeGreffeAction(depot.id, id, new Date(heure).toISOString(), motif));
          else if (nouvelle) void run(() => noterDecisionAction(depot.id, nouvelle, date, motif));
        }}
      >
        <fieldset className={styles.choix}>
          <legend className="etiquette">Sa réponse</legend>
          {(Object.keys(NOUVELLES) as (keyof typeof NOUVELLES)[]).map((cle) => (
            <label key={cle}>
              <input type="radio" name="nouvelle" checked={nouvelle === cle} onChange={() => setNouvelle(cle)} />
              {NOUVELLES[cle]}
            </label>
          ))}
        </fieldset>
        {nouvelle ? (
          <>
            <label htmlFor="quand" className="etiquette">
              {nouvelle === "demande" ? "Reçue le" : "Décision du"}
            </label>
            {nouvelle === "demande" ? (
              <input id="quand" type="datetime-local" className="champ" value={heure} max={maintenant()} onChange={(event) => setHeure(event.target.value)} />
            ) : (
              <input id="quand" type="date" className="champ" value={date} min={depot.depose_le} max={aujourdhui()} onChange={(event) => setDate(event.target.value)} />
            )}
          </>
        ) : null}
        {nouvelle === "demande" || nouvelle === "rejete" ? (
          <>
            <label htmlFor="motif" className="etiquette">
              {nouvelle === "demande" ? "Que demande-t-il ?" : "Pourquoi ?"}
            </label>
            <textarea id="motif" className="champ" rows={3} maxLength={1000} value={motif} onChange={(event) => setMotif(event.target.value)} />
          </>
        ) : null}
        <button type="submit" className="btn btn1" disabled={!nouvelle || !complete || pending} aria-busy={pending}>
          Enregistrer
        </button>
      </form>
      <Erreur texte={error} />
    </section>
  );
}

const ETATS: Record<Depot["etat"], string> = { en_cours: "Étudié par le greffe", accepte: "Accepté", rejete: "Rejeté" };

function Historique({ depots }: Pick<Props, "depots">) {
  if (depots.length === 0) return null;
  return (
    <section className={styles.bloc} aria-label="Historique du dépôt">
      <h2>{depots.length > 1 ? "Les dépôts" : "Le dépôt"}</h2>
      {depots.map((depot) => (
        <article key={depot.id} className={styles.depot}>
          <h3>
            {depot.reference}, <span>{ETATS[depot.etat].toLowerCase()}</span>
          </h3>
          <ul>
            <li>
              Déposé le {formatDate(depot.depose_le)}
              {depot.document_id ? (
                <>
                  .{" "}
                  <a href={`/fichiers/${depot.document_id}`} className="lien">
                    Voir la preuve
                  </a>
                </>
              ) : null}
            </li>
            {depot.regularisations
              .toSorted((a, b) => a.recue_le.localeCompare(b.recue_le))
              .map(({ id, recue_le, motif, repondue_le, reponse }) => (
                <li key={id}>
                  Demande reçue le {formatDateTime(recue_le)} : {motif}
                  {repondue_le ? (
                    <small>
                      Réponse le {formatDateTime(repondue_le)} : {reponse}
                    </small>
                  ) : null}
                </li>
              ))}
            {depot.decide_le ? (
              <li>
                {ETATS[depot.etat]} le {formatDate(depot.decide_le)}
                {depot.motif ? ` : ${depot.motif}` : ""}
              </li>
            ) : null}
          </ul>
        </article>
      ))}
    </section>
  );
}

/** Le dépôt et le greffe, du dossier complet au Kbis. Tout est fait à la main ailleurs, et noté ici. */
export function DepotInpi({ dossierId, retour, nom, pieces, pret, preuve, deposerPreuve, deposerKbis, demander, actif, depots }: Props) {
  const demande = actif?.regularisations.find(({ repondue_le }) => !repondue_le) ?? null;
  const rejete = !actif && depots[0]?.etat === "rejete" ? depots[0] : null;
  return (
    <main className={styles.page}>
      <Link href={retour} className={styles.retour}>
        <Icone nom="x" />
        {nom}
      </Link>
      <h1>{actif ? "Dépôt à l'INPI" : rejete ? "Déposer de nouveau" : "Préparer le dépôt"}</h1>
      {rejete ? (
        <p className="avis rouge">
          <Icone nom="x-circle" />
          Le greffe a rejeté le dépôt {rejete.reference} : {rejete.motif}
        </p>
      ) : null}
      {demande ? <RepondreAuGreffe demande={demande} demander={demander} /> : null}
      {actif?.etat === "en_cours" && !demande ? <SuivreLeGreffe key={actif.regularisations.length} depot={actif} /> : null}
      {actif?.etat === "accepte" ? (
        <section className={styles.bloc}>
          <h2>Le greffe a accepté le dossier</h2>
          <p>Il reste à récupérer le Kbis.</p>
          <Link href={deposerKbis} className="btn btn1">
            Ajouter le Kbis
            <Icone nom="arrow-right" />
          </Link>
        </section>
      ) : null}
      {actif ? null : <Pieces pieces={pieces} />}
      {!actif && pret ? <NoterDepot dossierId={dossierId} preuve={preuve} deposerPreuve={deposerPreuve} /> : null}
      <Historique depots={depots} />
      {actif ? <Pieces pieces={pieces} /> : null}
    </main>
  );
}
