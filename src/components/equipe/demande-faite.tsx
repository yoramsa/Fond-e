"use client";

import shared from "@/app/shared.module.css";
import type { DemandeFaite as Resultat } from "./actions";
import styles from "./equipe.module.css";
import { Copier, LienACopier } from "./lien-a-copier";

const PREMIER = (lien: string) =>
  `Bonjour,\n\nPour avancer sur votre formalité, il nous manque quelques éléments. Vous pouvez répondre ici, sans créer de compte :\n${lien}\n\nCe lien est personnel, merci de ne pas le transmettre.`;
const COMPLEMENT =
  "Bonjour,\n\nIl nous manque encore un complément pour votre formalité. Rouvrez le lien que nous vous avons déjà envoyé : la nouvelle demande y est affichée.";

/** Après la validation : qui reçoit quoi, où, et ce que l'équipe doit encore faire elle-même. */
export function DemandeFaite({ client, cabinet }: Resultat) {
  return (
    <div role="status" className={styles.fait}>
      <p className={`${shared.alert} ${shared.alertSuccess}`}>
        Demande validée et enregistrée. Aucun e-mail n&apos;est parti : voici ce qu&apos;il vous reste à faire.
      </p>
      {client ? (
        <div className={styles.suite}>
          <h3 className={styles.titre}>Client</h3>
          {client.lien === "nouveau" ? (
            <LienACopier
              chemin={`/portail/${client.jeton}`}
              consigne="Envoyez-lui ce lien vous-même : il y trouvera la demande. Il n'est affiché qu'une fois et reste valable 30 jours."
              message={PREMIER}
            />
          ) : client.lien === "inchange" ? (
            <>
              <p className={styles.texte}>
                <strong>Il garde le même lien.</strong> La nouvelle demande y est déjà affichée : prévenez-le simplement,
                par exemple avec ce message.
              </p>
              <p className={styles.modele}>{COMPLEMENT}</p>
              <Copier texte={COMPLEMENT} label="Copier ce message" principal />
              <a href="#lien-client" className={styles.bouton}>
                Il a perdu son lien ?
              </a>
            </>
          ) : (
            <p className={styles.texte}>
              La demande est enregistrée, mais son lien n&apos;a pas pu être créé.{" "}
              <a href="#lien-client">Créez-le ici</a>.
            </p>
          )}
        </div>
      ) : null}
      {cabinet > 0 ? (
        <div className={styles.suite}>
          <h3 className={styles.titre}>Cabinet</h3>
          <p className={styles.texte}>
            <strong>Aucun lien à lui envoyer.</strong>{" "}
            {cabinet > 1 ? `Les ${cabinet} éléments sont affichés` : "L'élément est affiché"} dans son espace, sous «&nbsp;À&nbsp;vous&nbsp;». Prévenez-le si c&apos;est urgent.
          </p>
        </div>
      ) : null}
    </div>
  );
}
