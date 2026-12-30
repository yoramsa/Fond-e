"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import { renseignerAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Feuille } from "@/components/ui/feuille";
import { Icone } from "@/components/ui/icone";
import { SANS_OBJET } from "@/lib/engine/informations";
import type { CodeActe, ProjetActe } from "@/lib/engine/statuts/actes";
import { adresseDossier } from "@/lib/adresses";
import { insecable, pluriel } from "@/lib/format";
import { Cases } from "./cases";
import { SuiviAnnonce, type Parution } from "./annonce";
import { Copier } from "./copier";
import { EnvoiPerime, SuiviSignature } from "./signature";
import styles from "./statuts.module.css";

type Textes = {
  titre: string;
  /** Une fois le texte prêt. */
  pret: string;
  /** Ce qu'il reste à faire hors de Légalgo, une fois le fichier téléchargé. */
  suite: string;
  deposer: string;
};
const TEXTES: Record<CodeActe, Textes> = {
  souscripteurs: {
    titre: "Liste des souscripteurs",
    pret: "La liste des souscripteurs est prête, relisez-la",
    suite: "Faites-la signer par l'associé. Il la remet à sa banque avec le projet de statuts.",
    deposer: "Déposer la liste signée",
  },
  nomination: {
    titre: "Acte de nomination du président",
    pret: "L'acte de nomination est prêt, relisez-le",
    suite: "Faites-le signer par l'associé et par le président. La ville et la date s'écrivent à la main ce jour-là.",
    deposer: "Déposer l'acte signé",
  },
  non_condamnation: {
    titre: "Déclaration de non-condamnation",
    pret: "La déclaration est prête, relisez-la",
    suite: "Faites-la signer par la personne qui déclare. La ville et la date s'écrivent à la main ce jour-là.",
    deposer: "Déposer la déclaration signée",
  },
  procuration: {
    titre: "Procuration",
    pret: "La procuration est prête, relisez-la",
    suite: "Faites-la signer par le client. La ville et la date s'écrivent à la main ce jour-là.",
    deposer: "Déposer la procuration signée",
  },
  annonce_legale: {
    titre: "Texte de l'annonce légale",
    pret: "Le texte de l'annonce est prêt, relisez-le",
    suite: "Envoyez-le à un support d'annonces légales. Il vous remet une attestation de parution.",
    deposer: "Déposer l'attestation",
  },
};

const A_SIGNER: Record<Exclude<CodeActe, "annonce_legale">, Omit<Parameters<typeof SuiviSignature>[0]["document"] & object, "code">> = {
  souscripteurs: { article: "la", nom: "liste", feminin: true },
  nomination: { article: "l'", nom: "acte", feminin: false },
  non_condamnation: { article: "la", nom: "déclaration", feminin: true },
  procuration: { article: "la", nom: "procuration", feminin: true },
};

type Props = {
  dossierId: string;
  nom: string;
  projet: ProjetActe;
  /** La page où déposer le document signé, ou l'attestation. */
  deposer: Route;
  /** Le document attendu est déjà dans le dossier. */
  recu: boolean;
  parution: Parution;
  /** Le cabinet accepte que Légalgo s'adresse directement au client. */
  direct: boolean;
};

/** Une personne confirme la validation de l'expert-comptable, pour ce texte exact. */
function Valider({ dossierId, projet: { code, aValider } }: { dossierId: string; projet: ProjetActe }) {
  const { run, pending, error } = useAction();
  const [confirme, setConfirme] = useState(false);
  return (
    <form
      className={styles.formulaire}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => renseignerAction(dossierId, { [`valide_${code}`]: aValider })).then((ok) => {
          if (ok) window.scrollTo(0, 0);
        });
      }}
    >
      <fieldset>
        <legend className="serif">L&apos;expert-comptable est d&apos;accord ?</legend>
        <p className={styles.explication}>La mention « modèle provisoire » disparaît. Le reste du texte ne change pas.</p>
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
      <button type="submit" className="btn btn2" disabled={!confirme || pending} aria-busy={pending}>
        Passer en définitif
        <Icone nom="seal-check" />
      </button>
    </form>
  );
}

function RevenirAuProvisoire({ dossierId, code }: { dossierId: string; code: CodeActe }) {
  const { run, pending, error } = useAction();
  return (
    <p className={styles.revenir}>
      <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renseignerAction(dossierId, { [`valide_${code}`]: SANS_OBJET }))}>
        Revenir au texte provisoire
      </button>
      {error ? <span className="erreur">{error}</span> : null}
    </p>
  );
}

/** Légalgo remplit le modèle d'un acte, une personne complète, relit et télécharge. Rien n'est envoyé d'ici. */
export function Acte({ dossierId, nom, projet, deposer, recu, parution, direct }: Props) {
  const { code, cases, manquantes, blocages, paragraphes, empreinte, pret, version, envoi } = projet;
  const textes = TEXTES[code];
  const definitif = version === "definitif";
  const fichier = `${adresseDossier(dossierId, `/actes/${code}`)}/fichier?${new URLSearchParams({ empreinte })}`;
  return (
    <div className={styles.page}>
      <main className={styles.liste}>
        <Link href={deposer} className={styles.retour}>
          <Icone nom="x" />
          {nom}
        </Link>
        <h1>{pret ? insecable(textes.pret) : textes.titre}</h1>
        {definitif ? (
          <p className={styles.definitif}>
            <Icone nom="seal-check" />
            Version définitive, accord de l&apos;expert-comptable confirmé par l&apos;équipe.
          </p>
        ) : (
          <p className={styles.provisoire}>
            <Icone nom="seal-question" />
            Modèle provisoire : votre expert-comptable doit encore le valider.
          </p>
        )}
        {recu ? (
          <p className={`avis ${styles.blocage}`}>
            <Icone nom="info" />
            <span>Ce document est déjà dans le dossier. Vous n&apos;avez rien à refaire.</span>
          </p>
        ) : null}
        {version === "perimee" ? (
          <p className={`avis ambre ${styles.blocage}`}>
            <Icone nom="warning-circle" />
            Le dossier a changé depuis la validation. Le texte est redevenu provisoire, à relire et à valider de nouveau.
          </p>
        ) : null}
        {envoi.etat === "a_renvoyer" ? <EnvoiPerime dossierId={dossierId} code={code} lieu={code === "annonce_legale" ? parution.support || null : envoi.lieu} /> : null}
        {blocages.map(({ texte, suite, label }) => (
          <p key={texte} className={`avis ambre ${styles.blocage}`}>
            <Icone nom="warning-circle" />
            <span>
              {insecable(texte)} <Link href={adresseDossier(dossierId, suite)}>{label}</Link>
            </span>
          </p>
        ))}
        {manquantes.length > 0 && blocages.length === 0 ? (
          <p className={styles.conseil}>
            {manquantes.length > 1 ? `Il manque ${pluriel(manquantes.length, "information", "informations")}. Remplissez-les` : "Il manque une information. Remplissez-la"} et le texte se
            complète.
          </p>
        ) : null}
        {pret ? (
          <>
            <p className={styles.conseil}>{insecable(textes.suite)}</p>
            {/* Une fois l'envoi noté, le suivi juste en dessous porte déjà ce bouton. */}
            {definitif && !recu && envoi.etat === "envoyee" ? null : (
              <p className={styles.revenir}>
                <Link href={deposer} className="lien">
                  {textes.deposer}
                </Link>
              </p>
            )}
          </>
        ) : null}
        {definitif && !recu && envoi.etat !== "a_renvoyer" ? (
          code === "annonce_legale" ? (
            <SuiviAnnonce dossierId={dossierId} empreinte={empreinte} envoi={envoi} parution={parution} deposer={deposer} />
          ) : (
            <SuiviSignature dossierId={dossierId} document={{ code, ...A_SIGNER[code] }} empreinte={empreinte} signature={envoi} direct={direct} capitalDepose />
          )
        ) : null}
        {definitif ? <RevenirAuProvisoire dossierId={dossierId} code={code} /> : pret ? <Valider key={projet.aValider} dossierId={dossierId} projet={projet} /> : null}
        <Cases dossierId={dossierId} cases={cases} manquantes={manquantes} />
      </main>

      <section className={styles.papier} aria-label={textes.titre} tabIndex={0}>
        <Feuille paragraphes={paragraphes} />
      </section>

      {pret ? (
        <footer className={styles.bas}>
          {code === "annonce_legale" && definitif ? (
            <Copier
              texte={paragraphes.map(({ fragments }) => fragments.map(({ texte }) => texte).join("")).join("\n")}
              label="Copier le texte"
              className="lien"
            />
          ) : null}
          <a href={fichier} className="btn btn1" download>
            <Icone nom="download-simple" />
            {definitif ? "Télécharger en Word" : "Télécharger le provisoire"}
          </a>
        </footer>
      ) : null}
    </div>
  );
}
