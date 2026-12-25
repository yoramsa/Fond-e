"use client";

import { useState } from "react";
import shared from "@/app/shared.module.css";
import { useAction } from "@/components/dossier/use-action";
import { formatDate } from "@/lib/format";
import { annulerInvitationAction, inviterAction } from "./actions";
import styles from "./equipe.module.css";
import { LienACopier } from "./lien-a-copier";

export type InvitationEnAttente = { id: string; email: string; cabinet_nom: string | null; expire_le: string };

const TEXTES = {
  cabinet: { titre: "Inviter un cabinet", email: "E-mail du responsable du cabinet" },
  equipe: { titre: "Inviter un membre de l'équipe", email: "E-mail du membre" },
} as const;

/** Crée une invitation et montre son lien une seule fois. Aucun e-mail n'est envoyé. */
export function Inviter({
  type,
  enAttente,
}: {
  type: "cabinet" | "equipe";
  enAttente: readonly InvitationEnAttente[];
}) {
  const { run, pending, error } = useAction();
  const [jeton, setJeton] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [cabinet, setCabinet] = useState("");

  return (
    <section className={styles.card}>
      <h2 className={styles.titre}>{TEXTES[type].titre}</h2>
      <form
        className={shared.form}
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const resultat = await inviterAction(type, email, cabinet);
            if ("error" in resultat) return { success: false, error: resultat.error };
            setJeton(resultat.jeton);
            setEmail("");
            setCabinet("");
            return { success: true };
          });
        }}
      >
        {type === "cabinet" ? (
          <div className={shared.field}>
            <label className={shared.label} htmlFor="cabinet">
              Nom du cabinet
            </label>
            <input
              id="cabinet"
              className={shared.input}
              required
              maxLength={200}
              value={cabinet}
              onChange={(event) => setCabinet(event.target.value)}
            />
          </div>
        ) : null}
        <div className={shared.field}>
          <label className={shared.label} htmlFor="email">
            {TEXTES[type].email}
          </label>
          <input
            id="email"
            type="email"
            className={shared.input}
            required
            maxLength={320}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <button type="submit" disabled={pending} className={`${shared.button} ${shared.buttonPrimary}`}>
          Créer l&apos;invitation
        </button>
      </form>
      {error ? (
        <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
          {error}
        </p>
      ) : null}
      {jeton ? (
        <LienACopier
          key={jeton}
          chemin={`/invitation/${jeton}`}
          consigne="Invitation créée. Transmettez ce lien vous-même : il n'est affiché qu'une fois, ne sert qu'une fois et expire dans 14 jours."
        />
      ) : null}
      {enAttente.length > 0 ? (
        <>
          <h3 className={styles.titre}>Invitations en attente</h3>
          <ul className={styles.elements}>
            {enAttente.map(({ id, email: adresse, cabinet_nom, expire_le }) => (
              <li key={id} className={styles.element}>
                <span className={styles.corps}>
                  <span className={styles.libelle}>{cabinet_nom ?? adresse}</span>
                  <span className={styles.texte}>
                    {cabinet_nom ? `${adresse} · ` : ""}valable jusqu&apos;au {formatDate(expire_le)}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.bouton}
                  disabled={pending}
                  aria-label={`Annuler l'invitation de ${adresse}`}
                  onClick={() => void run(() => annulerInvitationAction(type, id))}
                >
                  Annuler
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
