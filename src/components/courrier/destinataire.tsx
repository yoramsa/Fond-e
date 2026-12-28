"use client";

import { useAction } from "@/components/dossier/use-action";
import type { Collaborateur } from "@/lib/courriers";
import { designerCollaborateurAction } from "./actions";
import styles from "./courrier.module.css";

/** La personne du cabinet à qui Légalgo écrit pour cette formalité. Seule au cabinet : rien à choisir. */
export function DestinataireCabinet({ dossierId, collaborateurs, label }: { dossierId: string; collaborateurs: readonly Collaborateur[]; label: string }) {
  const { run, pending, error } = useAction();
  const choisi = collaborateurs.find((c) => c.choisi);
  if (collaborateurs.length === 0 || (choisi && collaborateurs.length === 1)) return null;
  return (
    <div className={styles.destinataire}>
      <label>
        <span>{label}</span>
        <select
          className="champ"
          disabled={pending}
          value={choisi?.user_id ?? ""}
          onChange={(event) => {
            const personne = event.target.value;
            void run(() => designerCollaborateurAction(dossierId, personne));
          }}
        >
          <option value="" disabled>
            À désigner
          </option>
          {collaborateurs.map(({ user_id, nom }) => (
            <option key={user_id} value={user_id}>
              {nom}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </div>
  );
}
