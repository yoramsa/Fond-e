"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import styles from "../shared.module.css";
import { signUpAction, type InscriptionFormState } from "./actions";

const initialState: InscriptionFormState = { error: null, checkEmail: false };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`}
      disabled={pending}
    >
      {pending ? "Création…" : "Créer mon cabinet"}
    </button>
  );
}

export function InscriptionForm() {
  const [state, formAction] = useActionState(signUpAction, initialState);

  if (state.checkEmail) {
    return (
      <p className={`${styles.alert} ${styles.alertSuccess}`}>
        Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse avant de vous
        connecter.
      </p>
    );
  }

  return (
    <form action={formAction} className={styles.form}>
      {state.error ? <p className={`${styles.alert} ${styles.alertError}`}>{state.error}</p> : null}
      <div className={styles.field}>
        <label className={styles.label} htmlFor="cabinet_name">
          Nom du cabinet
        </label>
        <input
          id="cabinet_name"
          name="cabinet_name"
          type="text"
          required
          className={styles.input}
          placeholder="Cabinet Dupont & Associés"
        />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="full_name">
          Votre nom
        </label>
        <input
          id="full_name"
          name="full_name"
          type="text"
          required
          autoComplete="name"
          className={styles.input}
          placeholder="Claire Dupont"
        />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="email">
          E-mail professionnel
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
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
          required
          minLength={8}
          autoComplete="new-password"
          className={styles.input}
          placeholder="8 caractères minimum"
        />
      </div>
      <SubmitButton />
    </form>
  );
}
