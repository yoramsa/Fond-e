"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { codeEnvoi } from "@/lib/engine/formalites";
import { SANS_OBJET } from "@/lib/engine/informations";
import { LIEUX_DE_SIGNATURE, signaturePossible, type Envoi, type Signature } from "@/lib/engine/statuts/signature";
import { formatDate, insecable } from "@/lib/format";
import { noterEnvoiAction } from "./actions";
import styles from "./signature.module.css";


/** Le document à faire signer, dans une phrase. */
type Document = { code: string; article: "les" | "la" | "l'"; nom: string; feminin: boolean; pluriel?: true };
const STATUTS: Document = { code: "statuts_signes", article: "les", nom: "statuts", feminin: false, pluriel: true };
const accorde = ({ feminin, pluriel }: Document, mot: string) => `${mot}${feminin ? "e" : ""}${pluriel ? "s" : ""}`;
const nommer = ({ article, nom }: Document) => (article === "l'" ? `l'${nom}` : `${article} ${nom}`);

/** Où en est la signature : seulement ce que l'équipe a noté. */
function EtapesSignature({ etat, document }: Pick<Envoi, "etat"> & { document: Document }) {
  const envoyee = etat === "envoyee";
  const rang = envoyee ? 1 : 0;
  return (
    <ol className={styles.etapes} aria-label="Signature">
      {[envoyee ? accorde(document, "Envoyé") : "À envoyer", "En attente", accorde(document, "Signé")].map((label, i) => {
        const faite = i < rang;
        return (
          <li key={label} data-etat={faite ? "faite" : i === rang ? "actuelle" : "a_venir"} aria-current={i === rang ? "step" : undefined}>
            <Icone nom={faite ? "check-circle-fill" : i === rang ? "circle-fill" : "circle"} />
            {label}
          </li>
        );
      })}
    </ol>
  );
}

/** L'envoi se fait à la main chez le prestataire. Ici, on le note et on suit. */
export function SuiviSignature({
  dossierId,
  document = STATUTS,
  empreinte,
  signature,
  direct,
  capitalDepose,
}: {
  dossierId: string;
  document?: Document;
  empreinte: string;
  signature: Envoi & Partial<Signature>;
  /** Le cabinet accepte que Légalgo s'adresse directement au client. */
  direct: boolean;
  capitalDepose: boolean;
}) {
  const { run, pending, error } = useAction();
  const [lieu, setLieu] = useState("");
  const { etat, envoyeeLe } = signature;
  const nom = nommer(document);
  // Dans les autres actes, la ville et la date s'écrivent le jour de la signature.
  const incomplete = document.code === "statuts_signes" && lieu !== "" && !signaturePossible(lieu, { ville: signature.ville ?? "", date: signature.date ?? "" });
  const annuler = () => void run(() => renseignerAction(dossierId, { [codeEnvoi(document.code)]: SANS_OBJET }));

  return (
    <section className={styles.signature} aria-label="Signature">
      <h2>Signature</h2>
      <EtapesSignature etat={etat} document={document} />
      {etat === "envoyee" ? (
        <>
          <p role="status">
            <b>{signature.lieu}</b>, envoi noté le {envoyeeLe ? formatDate(envoyeeLe) : ""}. {insecable("Une fois signé, déposez le fichier ici : Légalgo ne le reçoit pas tout seul.")}
          </p>
          <Link href={`/equipe/dossiers/${dossierId}/deposer/${document.code}` as Route} className="btn btn1">
            <Icone nom="upload-simple" />
            Déposer {nom} {accorde(document, "signé")}
          </Link>
          <button type="button" className="lien" disabled={pending} onClick={annuler}>
            Annuler cet envoi
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => noterEnvoiAction(dossierId, document.code, empreinte, lieu));
          }}
        >
          <ol className={styles.consigne}>
            <li>Téléchargez {nom}, en bas de page.</li>
            <li>Envoyez ce fichier au signataire depuis le site du prestataire, en signature « avancée ».</li>
            <li>Notez-le ici.</li>
          </ol>
          <p>{insecable("Légalgo n'envoie rien : aucun prestataire n'est encore relié.")}</p>
          {direct ? null : (
            <p className="avis ambre">
              <Icone nom="warning-circle" />
              Le cabinet n&apos;a pas autorisé le contact direct avec son client. Voyez avec lui avant d&apos;envoyer ce document.
            </p>
          )}
          {capitalDepose ? null : (
            <p className="avis ambre">
              <Icone nom="info" />
              Le dépôt du capital n&apos;est pas encore dans le dossier. En principe, on signe les statuts après.
            </p>
          )}
          <div>
            <label className="etiquette" htmlFor="signature-lieu">
              Où faites-vous signer ?
            </label>
            <Champ id="signature-lieu" type="choix" choix={LIEUX_DE_SIGNATURE} valeur={lieu} onChange={setLieu} />
          </div>
          {incomplete ? (
            <p className="avis ambre" role="status">
              <Icone nom="warning-circle" />
              Remplissez d&apos;abord la ville et la date, juste en dessous, puis téléchargez de nouveau. Un document signé en ligne ne se complète plus à la main.
            </p>
          ) : null}
          <button type="submit" className="btn btn1" disabled={!lieu || incomplete || pending} aria-busy={pending}>
            {document.pluriel ? "Je les ai envoyés" : document.feminin ? "Je l'ai envoyée" : "Je l'ai envoyé"}
            <Icone nom="check" />
          </button>
        </form>
      )}
      {error ? (
        <p role="alert" className="avis rouge">
          <Icone nom="warning-circle" />
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** Le texte a changé alors qu'une signature est en cours : deux versions circuleraient. */
export function EnvoiPerime({ dossierId, code = "statuts_signes", lieu }: { dossierId: string; code?: string; lieu: string | null }) {
  const { run, pending, error } = useAction();
  return (
    <div className={`avis rouge ${styles.perime}`} role="alert">
      <Icone nom="warning-circle" />
      <div>
        <b>Le texte a changé depuis l&apos;envoi.</b> Annulez cet envoi{lieu ? ` (${lieu.toLowerCase().startsWith("à la main") ? "sur papier" : lieu})` : ""}, puis envoyez la
        nouvelle version.
        <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renseignerAction(dossierId, { [codeEnvoi(code)]: SANS_OBJET }))}>
          C&apos;est annulé
        </button>
        {error ? <span className="erreur">{error}</span> : null}
      </div>
    </div>
  );
}
