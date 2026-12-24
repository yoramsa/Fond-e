"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import styles from "../shared.module.css";
import { signInAction, type AuthFormState } from "./actions";

const initialState: AuthFormState = { error: null };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`}
      disabled={pending}
    >
      {pending ? "Connexion…" : "Se connecter"}
    </button>
  );
}

export function ConnexionForm({ next }: { next?: string }) {
  const [state, formAction] = useActionState(signInAction, initialState);

  return (
    <form action={formAction} className={styles.form}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.error ? <p className={`${styles.alert} ${styles.alertError}`}>{state.error}</p> : null}
      <div className={styles.field}>
        <label className={styles.label} htmlFor="email">
          E-mail professionnel
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={styles.input}
          placeholder="vous@cabinet.fr"
        />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="password">
          Mot de passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={styles.input}
          placeholder="••••••••"
        />
      </div>
      <SubmitButton />
    </form>
  );
}
