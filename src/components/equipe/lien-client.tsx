"use client";

import { useState } from "react";
import shared from "@/app/shared.module.css";
import { useAction } from "@/components/dossier/use-action";
import type { LienClient } from "@/lib/engine/demandes";
import { formatDate, formatDateTime } from "@/lib/format";
import { couperLienAction, creerLienAction } from "./actions";
import styles from "./equipe.module.css";
import { Copier, LienACopier } from "./lien-a-copier";
import { PREMIER, RAPPEL } from "./messages";

const petit = `${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`;

export function LienDuClient({
  dossierId,
  contactAutorise,
  lien,
  attendu,
}: {
  dossierId: string;
  contactAutorise: boolean | null;
  lien: LienClient | null;
  /** Le client a encore quelque chose à fournir. */
  attendu: boolean;
}) {
  const { run, pending, error } = useAction();
  const [jeton, setJeton] = useState<string | null>(null);

  if (!contactAutorise) {
    return (
      <section className={styles.card}>
        <h2 className={styles.titre}>Contact du client</h2>
        <p className={styles.texte}>
          {contactAutorise === false
            ? "Le cabinet demande que Légalgo passe par lui."
            : "Le cabinet n'a pas encore donné son autorisation."}
        </p>
      </section>
    );
  }
  const boutons = (
    <div className={styles.actions}>
      <button
        type="button"
        className={petit}
        disabled={pending}
        onClick={() =>
          void run(async () => {
            const resultat = await creerLienAction(dossierId);
            if ("error" in resultat) return { success: false, error: resultat.error };
            setJeton(resultat.jeton);
            return { success: true };
          })
        }
      >
        {lien ? "Créer un nouveau lien" : "Créer le lien"}
      </button>
      {lien ? (
        <button
          type="button"
          className={styles.bouton}
          disabled={pending}
          onClick={() =>
            void run(async () => {
              setJeton(null);
              return couperLienAction(dossierId);
            })
          }
        >
          Désactiver
        </button>
      ) : null}
    </div>
  );
  return (
    <section id="lien-client" className={styles.card}>
      <h2 className={styles.titre}>Lien sécurisé du client</h2>
      <p className={styles.texte}>
        {lien
          ? `Créé le ${formatDate(lien.created_at)}, valable jusqu'au ${formatDate(lien.expire_le)}. ${
              lien.premier_acces ? `Ouvert par le client le ${formatDateTime(lien.premier_acces)}.` : "Pas encore ouvert."
            }`
          : "Aucun lien valable. Le client ne peut pas encore répondre en ligne."}
      </p>
      {lien ? (
        <p className={styles.texte}>
          Il garde ce lien jusqu&apos;au bout : chaque nouvelle demande s&apos;y ajoute toute seule. Par sécurité,
          l&apos;adresse n&apos;est montrée qu&apos;à sa création.
        </p>
      ) : null}
      {jeton ? (
        <LienACopier
          key={jeton}
          chemin={`/portail/${jeton}`}
          consigne="Envoyez-lui ce lien vous-même : il n'est affiché qu'une fois. Tout lien précédent ne fonctionne plus."
          message={PREMIER}
        />
      ) : lien && attendu ? (
        <div className={styles.suite}>
          <p className={styles.modele}>{RAPPEL}</p>
          <Copier texte={RAPPEL} label="Copier ce rappel" principal />
        </div>
      ) : null}
      {lien ? (
        <details className={styles.demande}>
          <summary>Il a perdu son lien ?</summary>
          <p className={styles.texte}>Créez-en un nouveau et envoyez-le-lui : l&apos;ancien cessera de fonctionner.</p>
          {boutons}
        </details>
      ) : (
        boutons
      )}
      {error ? (
        <p role="alert" className={styles.erreur}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
