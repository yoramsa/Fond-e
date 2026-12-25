"use client";

import { useActionState } from "react";
import { Icone } from "@/components/ui/icone";
import { signInAction, type AuthFormState } from "./actions";
import styles from "@/components/ui/formulaire.module.css";

const initialState: AuthFormState = { error: null };

export function ConnexionForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(signInAction, initialState);

  return (
    <form action={formAction} className={styles.form}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div>
        <label className="etiquette" htmlFor="email">
          E-mail professionnel
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required className="champ" />
      </div>
      <div>
        <label className="etiquette" htmlFor="password">
          Mot de passe
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="champ" />
      </div>
      {state.error ? (
        <p className="erreur" role="alert">
          <Icone nom="warning-circle" />
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn1" disabled={pending} aria-busy={pending}>
        {pending ? "Connexion" : "Se connecter"}
      </button>
    </form>
  );
}
