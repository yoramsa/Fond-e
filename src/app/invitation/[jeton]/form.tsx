"use client";

import { useActionState } from "react";
import styles from "@/components/ui/formulaire.module.css";
import { Icone } from "@/components/ui/icone";
import { accepterInvitationAction } from "./actions";

export function InvitationForm({ invitation, email }: { invitation: string; email: string }) {
  const [state, formAction, pending] = useActionState(accepterInvitationAction, { error: null });
  return (
    <form action={formAction} className={styles.form}>
      <input type="hidden" name="invitation" value={invitation} />
      <div>
        <label className="etiquette" htmlFor="email">
          E-mail
        </label>
        <input id="email" type="email" className="champ" value={email} readOnly autoComplete="username" />
      </div>
      <div>
        <label className="etiquette" htmlFor="nom">
          Votre nom
        </label>
        <input id="nom" name="nom" className="champ" required maxLength={120} autoComplete="name" />
      </div>
      <div>
        <label className="etiquette" htmlFor="password">
          Choisissez un mot de passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="champ"
          required
          minLength={12}
          autoComplete="new-password"
          placeholder="12 caractères minimum"
        />
      </div>
      {state.error ? (
        <p role="alert" className="erreur">
          <Icone nom="warning-circle" />
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} aria-busy={pending} className="btn btn1">
        {pending ? "Création" : "Créer mon accès"}
      </button>
    </form>
  );
}
