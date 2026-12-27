"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { SANS_OBJET } from "@/lib/engine/informations";
import { LIEUX_DE_SIGNATURE, signaturePossible, type Signature } from "@/lib/engine/statuts/signature";
import { formatDate, insecable } from "@/lib/format";
import { noterEnvoiAction } from "./actions";
import styles from "./signature.module.css";


/** Où en est la signature : seulement ce que l'équipe a noté. */
function EtapesSignature({ etat }: Pick<Signature, "etat">) {
  const envoyee = etat === "envoyee";
  const rang = envoyee ? 1 : 0;
  return (
    <ol className={styles.etapes} aria-label="Signature des statuts">
      {[envoyee ? "Envoyés" : "À envoyer", "En attente", "Signés"].map((label, i) => {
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
  empreinte,
  signature,
  direct,
  capitalDepose,
}: {
  dossierId: string;
  empreinte: string;
  signature: Signature;
  /** Le cabinet accepte que Légalgo s'adresse directement au client. */
  direct: boolean;
  capitalDepose: boolean;
}) {
  const { run, pending, error } = useAction();
  const [lieu, setLieu] = useState("");
  const { etat, envoyeeLe } = signature;
  const incomplete = lieu !== "" && !signaturePossible(lieu, signature);
  const annuler = () => void run(() => renseignerAction(dossierId, { signature_envoi: SANS_OBJET }));

  return (
    <section className={styles.signature} aria-label="Signature">
      <h2>Signature</h2>
      <EtapesSignature etat={etat} />
      {etat === "envoyee" ? (
        <>
          <p role="status">
            <b>{signature.lieu}</b>, envoi noté le {envoyeeLe ? formatDate(envoyeeLe) : ""}. {insecable("Quand les statuts sont signés, déposez le fichier ici : Légalgo ne le reçoit pas tout seul.")}
          </p>
          <Link href={`/equipe/dossiers/${dossierId}/deposer/statuts_signes` as Route} className="btn btn1">
            <Icone nom="upload-simple" />
            Déposer les statuts signés
          </Link>
          <button type="button" className="lien" disabled={pending} onClick={annuler}>
            Annuler cet envoi
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => noterEnvoiAction(dossierId, empreinte, lieu));
          }}
        >
          <ol className={styles.consigne}>
            <li>Téléchargez les statuts, en bas de page.</li>
            <li>Envoyez-les au signataire depuis le site du prestataire, en signature « avancée ».</li>
            <li>Notez-le ici.</li>
          </ol>
          <p>{insecable("Légalgo n'envoie rien : aucun prestataire n'est encore relié.")}</p>
          {direct ? null : (
            <p className="avis ambre">
              <Icone nom="warning-circle" />
              Le cabinet n&apos;a pas autorisé le contact direct avec son client. Voyez avec lui avant d&apos;envoyer les statuts.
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
            Je les ai envoyés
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
export function EnvoiPerime({ dossierId, lieu }: { dossierId: string; lieu: string | null }) {
  const { run, pending, error } = useAction();
  return (
    <div className={`avis rouge ${styles.perime}`} role="alert">
      <Icone nom="warning-circle" />
      <div>
        <b>Le texte a changé depuis l&apos;envoi à la signature.</b> Annulez la signature en cours{lieu ? ` (${lieu.toLowerCase().startsWith("à la main") ? "sur papier" : lieu})` : ""}, puis envoyez la
        nouvelle version.
        <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renseignerAction(dossierId, { signature_envoi: SANS_OBJET }))}>
          C&apos;est annulé
        </button>
        {error ? <span className="erreur">{error}</span> : null}
      </div>
    </div>
  );
}
