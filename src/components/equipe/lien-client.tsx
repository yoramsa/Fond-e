"use client";

import { useState } from "react";
import fiche from "@/components/dossier/fiche.module.css";
import { renvoyerAction } from "@/components/courrier/actions";
import { CorrigerEmail } from "@/components/courrier/corriger-email";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import type { LienClient } from "@/lib/engine/demandes";
import { formatDate, formatDateTime } from "@/lib/format";
import { couperLienAction, creerLienAction } from "./actions";
import { Copier } from "./copier";
import { LienUnique } from "./lien-unique";
import { PREMIER, RAPPEL } from "./messages";
import styles from "./lien-client.module.css";

export function LienDuClient({
  dossierId,
  client,
  email,
  automatique,
  contactAutorise,
  lien,
  attendu,
}: {
  dossierId: string;
  client: string;
  email: string;
  /** Légalgo lui écrit lui-même. */
  automatique: boolean;
  contactAutorise: boolean | null;
  lien: LienClient | null;
  /** Le client a encore quelque chose à fournir. */
  attendu: boolean;
}) {
  const { run, pending, error } = useAction();
  const [jeton, setJeton] = useState<string | null>(null);

  if (!contactAutorise) {
    return (
      <section className={fiche.section}>
        <h2>Contact de {client}</h2>
        <p className="doux">
          {contactAutorise === false
            ? "Le cabinet demande que Légalgo passe par lui."
            : "Le cabinet n'a pas encore donné son autorisation."}
        </p>
      </section>
    );
  }
  const envoyer = (
    <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={() => void run(() => renvoyerAction(dossierId, "client", true))}>
      <Icone nom="envelope-simple" />
      Envoyer un nouveau lien par e-mail
    </button>
  );
  const creer = (
    <button
      type="button"
      className={lien || automatique ? "btn btn2" : "btn btn1"}
      disabled={pending}
      aria-busy={pending}
      onClick={() =>
        void run(async () => {
          const resultat = await creerLienAction(dossierId);
          if ("error" in resultat) return { success: false, error: resultat.error };
          setJeton(resultat.jeton);
          return { success: true };
        })
      }
    >
      <Icone nom="link-simple" />
      {lien ? "Créer un nouveau lien" : "Créer le lien"}
    </button>
  );
  return (
    <section id="lien-client" className={fiche.section}>
      <h2>Lien de {client}</h2>
      <div className={styles.carte}>
        {jeton ? (
          <LienUnique
            key={jeton}
            chemin={`/portail#${jeton}`}
            consigne="Envoyez-lui ce message vous-même. Le lien n'est affiché qu'une fois, et tout lien précédent ne fonctionne plus."
            message={PREMIER}
          />
        ) : lien ? (
          <>
            <p>
              <b>{lien.premier_acces ? `Ouvert le ${formatDateTime(lien.premier_acces)}` : "Pas encore ouvert"}</b>
              <br />
              <span className="doux">
                Créé le {formatDate(lien.created_at)}, valable jusqu&apos;au {formatDate(lien.expire_le)}. Il garde le même lien
                à chaque demande.
              </span>
            </p>
            {attendu && !automatique ? <Copier texte={RAPPEL} label="Copier un rappel" className="btn btn1" /> : null}
            <details className={styles.perdu}>
              <summary>Il a perdu son lien ?</summary>
              <p className="doux">Créez-en un nouveau et envoyez-le-lui : l&apos;ancien cessera de fonctionner.</p>
              <div className={fiche.actions}>
                {automatique && attendu ? envoyer : null}
                {creer}
                <button
                  type="button"
                  className="lien"
                  disabled={pending}
                  onClick={() =>
                    void run(async () => {
                      setJeton(null);
                      return couperLienAction(dossierId);
                    })
                  }
                >
                  Désactiver le lien
                </button>
              </div>
            </details>
          </>
        ) : (
          <>
            <p>
              <b>Aucun lien valable</b>
              <br />
              <span className="doux">Le client ne peut pas encore répondre en ligne.</span>
            </p>
            {automatique && attendu ? envoyer : null}
            {creer}
          </>
        )}
        <CorrigerEmail key={email} dossierId={dossierId} email={email} />
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
