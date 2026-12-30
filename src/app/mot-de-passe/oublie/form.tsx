"use client";

import { useActionState } from "react";
import styles from "@/components/ui/formulaire.module.css";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { demanderMotDePasseAction } from "./actions";

export function OublieForm() {
  const [state, formAction, pending] = useActionState(demanderMotDePasseAction, { envoye: false, error: null });
  if (state.envoye) {
    return (
      <>
        <p role="status">Si cette adresse a un accès, un e-mail arrive dans quelques minutes. Son lien est valable une heure.</p>
        <p className="petit">Rien reçu ? Regardez dans les indésirables, puis écrivez à votre interlocuteur Légalgo.</p>
        <Link href="/connexion" className="btn btn1">
          Revenir à la connexion
        </Link>
      </>
    );
  }
  return (
    <>
      <p>Indiquez votre adresse. Vous recevrez un lien pour choisir un nouveau mot de passe.</p>
      <form action={formAction} className={styles.form}>
        <div>
          <label className="etiquette" htmlFor="email">
            E-mail professionnel
          </label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={320} className="champ" />
        </div>
        {state.error ? (
          <p role="alert" className="erreur">
            <Icone nom="warning-circle" />
            {state.error}
          </p>
        ) : null}
        <button type="submit" className="btn btn1" disabled={pending} aria-busy={pending}>
          {pending ? "Envoi" : "Recevoir le lien"}
        </button>
        <Link href="/connexion" className="lien">
          Revenir à la connexion
        </Link>
      </form>
    </>
  );
}
