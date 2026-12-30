"use client";

import { useState } from "react";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import formulaire from "@/components/ui/formulaire.module.css";
import { formatDate } from "@/lib/format";
import { annulerInvitationAction, inviterAction } from "./actions";
import { LienUnique } from "./lien-unique";
import carte from "./lien-client.module.css";

export type InvitationEnAttente = { id: string; type: keyof typeof TEXTES; email: string; cabinet_nom: string | null; role: "admin" | "agent" | null; expire_le: string };

const TEXTES = {
  cabinet: { titre: "Inviter un cabinet", email: "E-mail du responsable du cabinet" },
  equipe: { titre: "Inviter un membre de l'équipe", email: "E-mail du membre" },
  collaborateur: { titre: "Inviter un collaborateur", email: "Son e-mail professionnel" },
} as const;

/** Crée une invitation et montre son lien une seule fois. Aucun e-mail n'est envoyé. */
export function Inviter({ type, enAttente }: { type: InvitationEnAttente["type"]; enAttente: readonly InvitationEnAttente[] }) {
  const { run, pending, error } = useAction();
  const [jeton, setJeton] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [cabinet, setCabinet] = useState("");
  const [role, setRole] = useState<"admin" | "agent">("agent");

  return (
    <section className={fiche.section}>
      <h2>{TEXTES[type].titre}</h2>
      <div className={carte.carte}>
        {jeton ? (
          <>
            <LienUnique
              key={jeton}
              chemin={`/invitation/${jeton}`}
              consigne="Invitation créée. Transmettez ce lien vous-même : il n'est affiché qu'une fois, ne sert qu'une fois et expire dans 14 jours."
            />
            <button type="button" className="lien" onClick={() => setJeton(null)}>
              Faire une autre invitation
            </button>
          </>
        ) : (
          <form
            className={`${formulaire.form} ${carte.form}`}
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const resultat = await inviterAction(type, email, type === "collaborateur" ? role : cabinet);
                if ("error" in resultat) return { success: false, error: resultat.error };
                setJeton(resultat.jeton);
                setEmail("");
                setCabinet("");
                return { success: true };
              });
            }}
          >
            {type === "cabinet" ? (
              <div>
                <label className="etiquette" htmlFor="cabinet">
                  Nom du cabinet
                </label>
                <input id="cabinet" className="champ" required maxLength={200} value={cabinet} onChange={(event) => setCabinet(event.target.value)} />
              </div>
            ) : null}
            <div>
              <label className="etiquette" htmlFor="email">
                {TEXTES[type].email}
              </label>
              <input id="email" type="email" className="champ" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            {type === "collaborateur" ? (
              <div>
                <label className="etiquette" htmlFor="role">
                  Son rôle
                </label>
                <select id="role" className="champ" value={role} onChange={(event) => setRole(event.target.value === "admin" ? "admin" : "agent")}>
                  <option value="agent">Collaborateur : suit toutes les formalités du cabinet</option>
                  <option value="admin">Responsable : gère aussi les accès</option>
                </select>
              </div>
            ) : null}
            <button type="submit" disabled={pending} aria-busy={pending} className="btn btn1">
              Créer l&apos;invitation
            </button>
          </form>
        )}
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
      {enAttente.length > 0 ? (
        <details className={fiche.groupe} open>
          <summary>
            Invitations en attente<span>{enAttente.length}</span>
          </summary>
          <ul>
            {enAttente.map(({ id, email: adresse, cabinet_nom, role: prevu, expire_le }) => (
              <li key={id} className={fiche.ligne}>
                <div>
                  <b>{cabinet_nom ?? adresse}</b>
                  <small>
                    {cabinet_nom ? `${adresse}, ` : prevu === "admin" ? "Responsable, " : ""}valable jusqu&apos;au {formatDate(expire_le)}
                  </small>
                </div>
                <button
                  type="button"
                  className="lien"
                  disabled={pending}
                  aria-label={`Annuler l'invitation de ${adresse}`}
                  onClick={() => void run(() => annulerInvitationAction(type, id))}
                >
                  Annuler
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
