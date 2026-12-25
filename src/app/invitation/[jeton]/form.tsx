"use client";

import { useActionState } from "react";
import styles from "../../shared.module.css";
import { accepterInvitationAction } from "./actions";

export function InvitationForm({ invitation, email }: { invitation: string; email: string }) {
  const [state, formAction, pending] = useActionState(accepterInvitationAction, { error: null });
  return (
    <form action={formAction} className={styles.form}>
      <input type="hidden" name="invitation" value={invitation} />
      {state.error ? (
        <p role="alert" className={`${styles.alert} ${styles.alertError}`}>
          {state.error}
        </p>
      ) : null}
      <div className={styles.field}>
        <label className={styles.label} htmlFor="email">
          E-mail
        </label>
        <input id="email" type="email" className={styles.input} value={email} readOnly autoComplete="username" />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="nom">
          Votre nom
        </label>
        <input id="nom" name="nom" className={styles.input} required maxLength={120} autoComplete="name" />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="password">
          Choisissez un mot de passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className={styles.input}
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="8 caractères minimum"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`}
      >
        {pending ? "Création…" : "Créer mon accès"}
      </button>
    </form>
  );
}
