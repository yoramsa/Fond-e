"use client";

import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import type { Alerte, Destinataire } from "@/lib/engine/demandes";
import { reglerAlertesAction, renvoyerAction } from "./actions";
import { CorrigerEmail } from "./corriger-email";
import styles from "./courrier.module.css";
import { MOTS_ALERTE } from "./mots";

/** Ce qui demande une personne : dit clairement, avec le geste qui le règle. */
export function AlertesCourrier({ dossierId, client, email, cabinet, alertes }: { dossierId: string; client: string; email: string; cabinet: string; alertes: readonly Alerte[] }) {
  const groupes = new Map<string, Alerte[]>();
  for (const alerte of alertes) {
    const cle = `${alerte.destinataire}|${alerte.genre}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), alerte]);
  }
  return [...groupes].map(([cle, groupe]) => (
    <UneAlerte key={cle} dossierId={dossierId} email={email} qui={groupe[0]!.destinataire === "client" ? client : cabinet} alertes={groupe} />
  ));
}

function UneAlerte({ dossierId, email, qui, alertes }: { dossierId: string; email: string; qui: string; alertes: readonly Alerte[] }) {
  const { run, pending, error } = useAction();
  const { genre, destinataire } = alertes[0]!;
  const { titre, texte, geste } = MOTS_ALERTE[genre];
  const envoyer = (vers: Destinataire) => () => void run(() => renvoyerAction(dossierId, vers));
  return (
    <section className="avis ambre" role="status">
      <Icone nom="warning-circle" />
      <div className={styles.alerte}>
        <b>{titre(qui)}</b>
        <p>{texte}</p>
        {genre === "adresse_refusee" && destinataire === "client" ? <CorrigerEmail dossierId={dossierId} email={email} ouvertDabord /> : null}
        <div className={styles.gestes}>
          {geste ? (
            <button type="button" className="btn btn2 btnp" disabled={pending} aria-busy={pending} onClick={envoyer(destinataire)}>
              {geste}
            </button>
          ) : null}
          <button type="button" className="lien" disabled={pending} onClick={() => void run(() => reglerAlertesAction(alertes.map(({ id }) => id)))}>
            C&apos;est réglé
          </button>
        </div>
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
