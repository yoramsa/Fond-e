"use client";

import { useActionState } from "react";
import { inviteDemoAction, type InviteState } from "../dossiers/importer/actions";

export default function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteDemoAction, { message: null, error: null, link: null });
  return (
    <form action={action} className="stack">
      <div className="f">
        <label htmlFor="name">Nom (facultatif)</label>
        <input id="name" name="name" autoComplete="off" />
      </div>
      <div className="f">
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" required autoComplete="off" />
      </div>
      <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
        {pending ? "Envoi de l'invitation…" : "Envoyer l'invitation"}
      </button>
      {state.error && (
        <p className="cab-error" role="alert">
          {state.error}
        </p>
      )}
      {state.message && <p className="cab-ok">{state.message}</p>}
      {state.link && <input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} aria-label="Lien d'activation" />}
    </form>
  );
}
