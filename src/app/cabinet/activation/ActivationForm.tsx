"use client";

import { useActionState } from "react";
import { activateAction, type ActivationState } from "./actions";

export default function ActivationForm({ tokenHash, type }: { tokenHash: string; type: string }) {
  const [state, action, pending] = useActionState<ActivationState, FormData>(activateAction, { error: null });
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <div className="f">
        <label htmlFor="password">Mot de passe (12 caractères minimum)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      <div className="f">
        <label htmlFor="confirm">Confirmez le mot de passe</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      {state.error && (
        <p className="cab-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
        {pending ? "Activation en cours…" : "Activer mon accès"}
      </button>
    </form>
  );
}
