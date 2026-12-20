"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "./actions";

export default function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { done: false, error: null });
  if (state.done) {
    return (
      <p className="muted" role="status">
        Si cette adresse correspond à un compte du cabinet, un e-mail vient d&apos;être envoyé avec un lien pour choisir un nouveau mot de passe.
      </p>
    );
  }
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      <div className="f">
        <label htmlFor="email">E-mail professionnel</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      {state.error && (
        <p className="cab-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
        {pending ? "Envoi…" : "Recevoir le lien"}
      </button>
    </form>
  );
}
