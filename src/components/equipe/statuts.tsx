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
import { formatDate, insecable, pluriel } from "@/lib/format";
import { demanderRelectureAction } from "./actions";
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
  /** Le cabinet doit relire le texte et n'a pas encore répondu. */
  chezCabinet: boolean;
  /** Les statuts signés, une fois déposés et acceptés. */
  signes: { id: string; nom: string } | null;
  /** Le cabinet accepte que Légalgo s'adresse directement au client. */
  direct: boolean;
  capitalDepose: boolean;
};

/** Le cabinet relit et valide lui-même, dans son espace. */
function DemanderRelecture({ dossierId, projet }: { dossierId: string; projet: ProjetStatuts }) {
  const { run, pending, error } = useAction();
  const [demande] = useState(() => crypto.randomUUID());
  return (
    <section className={styles.relecture}>
      <h2>Faire valider par l&apos;expert-comptable</h2>
      <p>Il relit ce texte dans son espace. S&apos;il l&apos;accepte, les statuts passent en définitif. Aucun e-mail ne part : prévenez-le.</p>
      <button
        type="button"
        className="btn btn1"
        disabled={pending}
        aria-busy={pending}
        onClick={() => void run(() => demanderRelectureAction(dossierId, demande, projet.aValider))}
      >
        Lui demander de valider
        <Icone nom="arrow-right" />
      </button>
      {error ? <span className="erreur">{error}</span> : null}
    </section>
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

/** Le passage en définitif : une personne confirme la validation de l'expert-comptable, la ville et la date restent facultatives. */
function Valider({ dossierId, projet }: { dossierId: string; projet: ProjetStatuts }) {
  const { run, pending, error } = useAction();
  const { champs, reponses } = useSignature(projet);
  const [confirme, setConfirme] = useState(false);
  return (
    <form
      className={styles.formulaire}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => renseignerAction(dossierId, { statuts_valides: projet.aValider, ...reponses })).then((ok) => {
          if (ok) window.scrollTo(0, 0);
        });
      }}
    >
      <fieldset>
        <legend className="serif">Il a déjà donné son accord ?</legend>
        <p className={styles.explication}>Les mentions « projet » et « provisoire » disparaissent. Le reste du texte ne change pas.</p>
        <ChampsSignature {...champs} />
        <label className={styles.confirmer}>
          <input type="checkbox" checked={confirme} onChange={(event) => setConfirme(event.target.checked)} />
          L&apos;expert-comptable a relu et validé ce texte
        </label>
      </fieldset>
      {error ? (
        <p role="alert" className="avis rouge">
          <Icone nom="warning-circle" />
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn1" disabled={!confirme || pending} aria-busy={pending}>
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
export function StatutsPlein({ dossierId, cabinetId, nom, projet, existant, chezCabinet, signes, direct, capitalDepose }: Props) {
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
            {validation?.par === "cabinet"
              ? `Version définitive, validée par le cabinet le ${formatDate(validation.le)}.`
              : "Version définitive, accord de l'expert-comptable confirmé par l'équipe."}
          </p>
        ) : (
          <p className={styles.provisoire}>
            <Icone nom="seal-question" />
            Modèle provisoire : un professionnel doit encore le valider.
          </p>
        )}
        {signature.etat === "a_renvoyer" ? <EnvoiPerime dossierId={dossierId} lieu={signature.lieu} /> : null}
        {validation?.remarque && !chezCabinet ? (
          <p className={`avis ambre ${styles.blocage}`}>
            <Icone nom="chat-centered-text" />
            <span>
              <b>Le cabinet demande une correction, le {formatDate(validation.le)} :</b> {validation.remarque}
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
        {definitif ? (
          <>
            {signature.etat === "a_renvoyer" ? null : <SuiviSignature dossierId={dossierId} empreinte={empreinte} signature={signature} direct={direct} capitalDepose={capitalDepose} />}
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
            {chezCabinet ? (
              <p className={`avis ${styles.blocage}`} role="status">
                <Icone nom="hourglass" />
                Le cabinet doit relire ces statuts dans son espace. Aucun e-mail ne part : prévenez-le.
              </p>
            ) : (
              <DemanderRelecture dossierId={dossierId} projet={projet} />
            )}
            <Valider key={projet.aValider} dossierId={dossierId} projet={projet} />
          </>
        ) : null}
        {pret && !definitif && !existant ? (
          <p className={styles.conseil}>Une fois le projet ajouté au dossier, vous pourrez le passer en définitif ici.</p>
        ) : null}
        <Cases dossierId={dossierId} cases={cases} manquantes={manquantes} />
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
