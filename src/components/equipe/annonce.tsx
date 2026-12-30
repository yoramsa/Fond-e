"use client";

import type { Route } from "next";
import { useState } from "react";
import { Champ } from "@/components/demande/champ";
import { renseignerAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { codeEnvoi } from "@/lib/engine/formalites";
import { SANS_OBJET } from "@/lib/engine/informations";
import type { Envoi } from "@/lib/engine/statuts/signature";
import { formatDate, insecable } from "@/lib/format";
import { noterEnvoiAction } from "./actions";
import styles from "./signature.module.css";

export type Parution = { support: string; date: string; reference: string };

/** L'annonce part à la main chez un support habilité. Ici, on note où elle paraît, quand, et sa référence. */
export function SuiviAnnonce({ dossierId, empreinte, envoi, parution, deposer }: { dossierId: string; empreinte: string; envoi: Envoi; parution: Parution; deposer: Route }) {
  const { run, pending, error } = useAction();
  const [support, setSupport] = useState(parution.support);
  const [date, setDate] = useState(parution.date.split("/").reverse().join("-"));
  const [reference, setReference] = useState(parution.reference);
  const envoyee = envoi.etat === "envoyee";
  return (
    <section className={styles.signature} aria-label="Parution">
      <h2>Parution</h2>
      {envoyee ? (
        <>
          <p role="status">
            <b>{parution.support}</b>, envoi noté le {envoi.envoyeeLe ? formatDate(envoi.envoyeeLe) : ""}. {insecable("Le journal remet une attestation : déposez-la dès que vous l'avez.")}
          </p>
          <Link href={deposer} className="btn btn1">
            <Icone nom="upload-simple" />
            Déposer l&apos;attestation
          </Link>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => renseignerAction(dossierId, { annonce_parution: date || SANS_OBJET, annonce_reference: reference.trim() || SANS_OBJET }));
            }}
          >
            <div>
              <label className="etiquette" htmlFor="annonce-date">
                Date de parution
              </label>
              <Champ id="annonce-date" type="date" valeur={date} onChange={setDate} />
            </div>
            <div>
              <label className="etiquette" htmlFor="annonce-reference">
                Référence de l&apos;annonce
              </label>
              <Champ id="annonce-reference" type="texte" valeur={reference} onChange={setReference} />
            </div>
            <button type="submit" className="btn btn2" disabled={pending} aria-busy={pending}>
              Enregistrer la parution
            </button>
          </form>
          <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renseignerAction(dossierId, { [codeEnvoi("annonce_legale")]: SANS_OBJET }))}>
            Annuler cet envoi
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => noterEnvoiAction(dossierId, "annonce_legale", empreinte, support));
          }}
        >
          <p>{insecable("Copiez le texte, commandez l'annonce sur le site d'un support habilité, puis notez-le ici. Légalgo n'envoie rien.")}</p>
          <div>
            <label className="etiquette" htmlFor="annonce-support">
              À quel journal ou à quel site ?
            </label>
            <Champ id="annonce-support" type="texte" valeur={support} onChange={setSupport} />
          </div>
          <button type="submit" className="btn btn1" disabled={!support.trim() || pending} aria-busy={pending}>
            Je l&apos;ai envoyée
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
