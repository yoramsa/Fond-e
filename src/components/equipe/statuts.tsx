"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction } from "@/components/dossier/actions";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { Feuille } from "@/components/ui/feuille";
import { Icone } from "@/components/ui/icone";
import { depotMembre, useUploads } from "@/components/upload/use-uploads";
import type { ProjetStatuts } from "@/lib/engine/statuts/preparer";
import { SANS_OBJET } from "@/lib/engine/informations";
import { formatDate, formatDateTime, insecable, pluriel } from "@/lib/format";
import { confirmerStatutsSignesAction, demanderRelectureAction, noterAccordAction } from "./actions";
import { Cases } from "./cases";
import { EnvoiPerime, SuiviSignature } from "./signature";
import styles from "./statuts.module.css";

type Props = {
  dossierId: string;
  cabinetId: string;
  nom: string;
  projet: ProjetStatuts;
  /** Des statuts déjà rangés dans le dossier. */
  existant: { id: string; nom: string } | null;
  /** Le cabinet ou le client doit relire le texte et n'a pas encore répondu. */
  chez: "cabinet" | "client" | null;
  /** Des statuts signés attendent d'être comparés au texte accepté. */
  aComparer: { id: string; nom: string } | null;
  versions: { id: string; titre: string; le: string }[];
  decisions: { id: string; texte: string; le: string }[];
  /** Les statuts signés, une fois déposés et acceptés. */
  signes: { id: string; nom: string } | null;
  /** Le cabinet accepte que Légalgo s'adresse directement au client. */
  direct: boolean;
  capitalDepose: boolean;
};

/** Le cabinet relit et valide lui-même dans son espace, ou le client avec son lien. Un seul accord suffit. */
function DemanderRelecture({ dossierId, projet, direct }: { dossierId: string; projet: ProjetStatuts; direct: boolean }) {
  const { run, pending, error } = useAction();
  const [demande] = useState(() => crypto.randomUUID());
  const demander = (chez: "cabinet" | "client") => void run(() => demanderRelectureAction(dossierId, demande, projet.aValider, chez));
  return (
    <section className={styles.relecture}>
      <h2>Faire valider les statuts</h2>
      <p>Le cabinet les relit dans son espace, ou le client avec son lien. Un seul accord suffit, et il ne vaut que pour ce texte.</p>
      <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={() => demander("cabinet")}>
        Demander au cabinet
        <Icone nom="arrow-right" />
      </button>
      {direct ? (
        <button type="button" className="btn btn2" disabled={pending} onClick={() => demander("client")}>
          Demander au client
        </button>
      ) : null}
      {error ? <span className="erreur">{error}</span> : null}
    </section>
  );
}

/** Le fichier signé ne compte qu'une fois comparé, par une personne, au texte accepté. */
function ComparerSignes({ dossierId, document, projet }: { dossierId: string; document: { id: string; nom: string }; projet: ProjetStatuts }) {
  const { run, pending, error } = useAction();
  const [points, setPoints] = useState<Record<string, boolean>>({});
  const aVerifier = ["C'est le texte accepté, mot pour mot", "La ville et la date sont remplies", "La signature est présente"];
  return (
    <section className={styles.relecture} aria-label="Comparer les statuts signés">
      <h2>Comparer les statuts signés</h2>
      <p>
        Ouvrez <Link href={`/equipe/dossiers/${dossierId}/documents/${document.id}` as Route} className="lien">{document.nom}</Link> et comparez-le au texte affiché ici.
      </p>
      {projet.accord ? null : (
        <p className="avis ambre">
          <Icone nom="warning-circle" />
          Le cabinet ou le client n&apos;a pas accepté ce texte. Il faut d&apos;abord son accord.
        </p>
      )}
      {aVerifier.map((point) => (
        <label key={point} className={styles.confirmer}>
          <input type="checkbox" checked={points[point] === true} onChange={(event) => setPoints({ ...points, [point]: event.target.checked })} />
          {point}
        </label>
      ))}
      <button
        type="button"
        className="btn btn1"
        disabled={!projet.accord || !aVerifier.every((point) => points[point]) || pending}
        aria-busy={pending}
        onClick={() => void run(() => confirmerStatutsSignesAction(dossierId, document.id, projet.aValider))}
      >
        C&apos;est le bon texte
        <Icone nom="seal-check" />
      </button>
      {error ? <span className="erreur">{error}</span> : null}
    </section>
  );
}

/** Ce qui a été soumis et envoyé, mot pour mot, et chaque réponse reçue. Rien ne s'efface. */
function Versions({ dossierId, versions, decisions }: { dossierId: string } & Pick<Props, "versions" | "decisions">) {
  if (versions.length === 0) return null;
  return (
    <details className={fiche.groupe}>
      <summary>
        Versions et réponses
        <span>{pluriel(versions.length, "version gardée", "versions gardées")}</span>
        <Icone nom="caret-down" />
      </summary>
      <ul className={styles.versions}>
        {versions.map(({ id, titre, le }) => (
          <li key={id}>
            <a href={`/equipe/dossiers/${dossierId}/statuts/versions/${id}`} className="lien">{titre}</a> <small>{formatDateTime(le)}</small>
          </li>
        ))}
        {decisions.map(({ id, texte, le }) => (
          <li key={id}>
            {texte} <small>{formatDateTime(le)}</small>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ChampsSignature({ ville, date, setVille, setDate }: Record<"ville" | "date", string> & Record<"setVille" | "setDate", (valeur: string) => void>) {
  return (
    <>
      <div className={styles.question}>
        <label className="etiquette" htmlFor="signature-ville">
          Ville de signature
        </label>
        <Champ id="signature-ville" type="texte" valeur={ville} onChange={setVille} />
      </div>
      <div className={styles.question}>
        <label className="etiquette" htmlFor="signature-date">
          Date de signature
        </label>
        <Champ id="signature-date" type="date" valeur={date} onChange={setDate} decritPar="signature-aide" />
        <p id="signature-aide">{insecable("Vous ne les connaissez pas encore ? Laissez vide : elles s'écriront à la main.")}</p>
      </div>
    </>
  );
}
function useSignature({ signature }: ProjetStatuts) {
  const [ville, setVille] = useState(signature.ville);
  const [date, setDate] = useState(signature.date.split("/").reverse().join("-"));
  return { champs: { ville, date, setVille, setDate }, reponses: { signature_ville: ville.trim() || SANS_OBJET, signature_date: date || SANS_OBJET } };
}

/** Version définitive : la ville et la date se complètent sans toucher au texte validé. */
function VilleEtDate({ dossierId, projet }: { dossierId: string; projet: ProjetStatuts }) {
  const { run, pending, error } = useAction();
  const { champs, reponses } = useSignature(projet);
  return (
    <details className={fiche.groupe}>
      <summary>
        Ville et date de signature
        <span>{projet.signature.ville || projet.signature.date ? "Remplies" : "À la main"}</span>
        <Icone nom="caret-down" />
      </summary>
      <form
        className={styles.formulaire}
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => renseignerAction(dossierId, reponses));
        }}
      >
        <ChampsSignature {...champs} />
        {error ? <span className="erreur">{error}</span> : null}
        <button type="submit" className="btn btn1 btnp" disabled={pending} aria-busy={pending}>
          Enregistrer
        </button>
      </form>
    </details>
  );
}

/** L'accord a été donné hors de Légalgo : l'équipe dit par qui et comment. La ville et la date restent facultatives. */
function Valider({ dossierId, projet }: { dossierId: string; projet: ProjetStatuts }) {
  const { run, pending, error } = useAction();
  const { champs, reponses } = useSignature(projet);
  const [recuDe, setRecuDe] = useState("");
  const [confirme, setConfirme] = useState(false);
  return (
    <form
      className={styles.formulaire}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => noterAccordAction(dossierId, projet.aValider, recuDe, { ville: reponses.signature_ville, date: reponses.signature_date })).then((ok) => {
          if (ok) window.scrollTo(0, 0);
        });
      }}
    >
      <fieldset>
        <legend className="serif">L&apos;accord a été donné autrement ?</legend>
        <p className={styles.explication}>Les mentions « projet » et « provisoire » disparaissent. Le reste du texte ne change pas.</p>
        <div className={styles.question}>
          <label className="etiquette" htmlFor="accord-recu">
            Qui a donné son accord, et comment ?
          </label>
          <Champ id="accord-recu" type="texte" valeur={recuDe} onChange={setRecuDe} decritPar="accord-aide" />
          <p id="accord-aide">Par exemple : Mme Martin, du cabinet, par e-mail le 12 mars.</p>
        </div>
        <ChampsSignature {...champs} />
        <label className={styles.confirmer}>
          <input type="checkbox" checked={confirme} onChange={(event) => setConfirme(event.target.checked)} />
          Le cabinet ou le client a accepté ce texte exact
        </label>
      </fieldset>
      {error ? (
        <p role="alert" className="avis rouge">
          <Icone nom="warning-circle" />
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn1" disabled={!confirme || recuDe.trim().length < 5 || pending} aria-busy={pending}>
        Passer en définitif
        <Icone nom="seal-check" />
      </button>
    </form>
  );
}

function RevenirAuProvisoire({ dossierId }: { dossierId: string }) {
  const { run, pending, error } = useAction();
  return (
    <p className={styles.revenir}>
      <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renseignerAction(dossierId, { statuts_valides: SANS_OBJET }))}>
        Revenir au projet provisoire
      </button>
      {error ? <span className="erreur">{error}</span> : null}
    </p>
  );
}

/** Légalgo remplit le modèle, une personne complète, relit, puis range le projet dans le dossier. */
export function StatutsPlein({ dossierId, cabinetId, nom, projet, existant, chez, aComparer, versions, decisions, signes, direct, capitalDepose }: Props) {
  const router = useRouter();
  const { items, sending, add, send } = useUploads();
  /** Le texte relu : une modification du dossier oblige à relire. */
  const [relu, setRelu] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fait, setFait] = useState(false);
  const base = `/equipe/dossiers/${dossierId}`;
  const { cases, manquantes, blocages, paragraphes, empreinte, nomFichier, pret, version, validation, signature } = projet;
  const definitif = version === "definitif";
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

  if (signature.etat === "signee") {
    return (
      <main className={styles.fait}>
        <Icone nom="check-circle-fill" />
        <h1>Les statuts sont signés</h1>
        <p>La version signée est dans le dossier. Pour en utiliser une autre, écartez d&apos;abord celle-ci.</p>
        <Link href={base as Route} className="btn btn1">
          Revenir au dossier
          <Icone nom="arrow-right" />
        </Link>
        {signes ? (
          <Link href={`${base}/documents/${signes.id}` as Route} className="lien">
            Voir les statuts signés
          </Link>
        ) : null}
        <Versions dossierId={dossierId} versions={versions} decisions={decisions} />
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
          {definitif
            ? signature.etat === "envoyee" ? "Les statuts sont à la signature" : "Les statuts sont prêts à signer"
            : pret
            ? "Le projet de statuts est prêt, relisez-le"
            : manquantes.length > 0
              ? `Il manque ${pluriel(manquantes.length, "information", "informations")} pour les statuts`
              : "Les statuts ne peuvent pas encore être préparés"}
        </h1>
        {definitif ? (
          <p className={styles.definitif}>
            <Icone nom="seal-check" />
            {validation?.par === "equipe" || !validation
              ? "Version définitive, accord noté par l'équipe."
              : `Version définitive, validée par le ${validation.par} le ${formatDate(validation.le)}.`}
          </p>
        ) : (
          <p className={styles.provisoire}>
            <Icone nom="seal-question" />
            Modèle provisoire : un professionnel doit encore le valider.
          </p>
        )}
        {signature.etat === "a_renvoyer" ? <EnvoiPerime dossierId={dossierId} lieu={signature.lieu} /> : null}
        {validation?.remarque && !chez ? (
          <p className={`avis ambre ${styles.blocage}`}>
            <Icone nom="chat-centered-text" />
            <span>
              <b>{validation.par === "client" ? "Le client" : "Le cabinet"} demande une correction, le {formatDate(validation.le)} :</b> {validation.remarque}
            </span>
          </p>
        ) : null}
        {version === "perimee" ? (
          <p className={`avis ambre ${styles.blocage}`}>
            <Icone nom="warning-circle" />
            Le dossier a changé depuis la validation. Les statuts sont redevenus provisoires, à relire et à valider de nouveau.
          </p>
        ) : null}
        {blocages.map(({ texte, suite, label }) => (
          <p key={texte} className={`avis ambre ${styles.blocage}`}>
            <Icone nom="warning-circle" />
            <span>
              {insecable(texte)} <Link href={`${base}${suite}` as Route}>{label}</Link>
            </span>
          </p>
        ))}
        {existant && !definitif ? (
          <p className={`avis ${styles.blocage}`}>
            <Icone nom="info" />
            <span>
              Des statuts sont déjà dans le dossier. Si vous en ajoutez d&apos;autres, écartez les anciens.{" "}
              <Link href={`${base}/documents/${existant.id}` as Route}>Voir ces statuts</Link>
            </span>
          </p>
        ) : null}
        {aComparer ? <ComparerSignes dossierId={dossierId} document={aComparer} projet={projet} /> : null}
        {definitif ? (
          <>
            {signature.etat === "a_renvoyer" || aComparer ? null : <SuiviSignature dossierId={dossierId} empreinte={empreinte} signature={signature} direct={direct} capitalDepose={capitalDepose} />}
            <VilleEtDate dossierId={dossierId} projet={projet} />
            <RevenirAuProvisoire dossierId={dossierId} />
          </>
        ) : pret ? (
          <p className={styles.conseil}>
            Légalgo a rempli le modèle avec le dossier, sans ajouter de clause. Une phrase à changer ? Téléchargez-le, corrigez-le dans Word, puis déposez-le dans
            les documents du dossier.
          </p>
        ) : null}
        {pret && !definitif && existant ? (
          <>
            {chez ? (
              <p className={`avis ${styles.blocage}`} role="status">
                <Icone nom="hourglass" />
                {chez === "client" ? "Le client doit relire ces statuts avec son lien." : "Le cabinet doit relire ces statuts dans son espace."} Sa réponse s&apos;affichera ici.
              </p>
            ) : (
              <DemanderRelecture dossierId={dossierId} projet={projet} direct={direct} />
            )}
            <Valider key={projet.aValider} dossierId={dossierId} projet={projet} />
          </>
        ) : null}
        {pret && !definitif && !existant ? (
          <p className={styles.conseil}>Une fois le projet ajouté au dossier, vous pourrez le passer en définitif ici.</p>
        ) : null}
        <Cases dossierId={dossierId} cases={cases} manquantes={manquantes} />
        <Versions dossierId={dossierId} versions={versions} decisions={decisions} />
      </main>

      <section className={styles.papier} aria-label={definitif ? "Statuts à signer" : "Projet de statuts"} tabIndex={0}>
        <Feuille paragraphes={paragraphes} />
      </section>

      {definitif ? (
        <footer className={styles.bas}>
          <a href={fichier} className="btn btn1" download>
            <Icone nom="download-simple" />
            Télécharger pour signer
          </a>
        </footer>
      ) : pret ? (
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
