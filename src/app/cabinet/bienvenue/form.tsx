"use client";

import { useActionState, useEffect, useRef } from "react";
import shared from "../../shared.module.css";
import { ensureCabinetBootstrapAction, type BienvenueState } from "./actions";

const initialState: BienvenueState = { error: null };

/** Une création reste un POST, même déclenchée automatiquement, jamais l'effet d'un simple affichage. */
export function BienvenueForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(ensureCabinetBootstrapAction, initialState);

  useEffect(() => {
    formRef.current?.requestSubmit();
  }, []);

  return (
    <form ref={formRef} action={formAction} className={shared.form}>
      {state.error && !pending ? (
        <>
          <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
            {state.error}
          </p>
          <button type="submit" className={`${shared.button} ${shared.buttonPrimary}`}>
            Réessayer
          </button>
        </>
      ) : null}
      <noscript>
        <button type="submit">Continuer</button>
      </noscript>
    </form>
  );
}
