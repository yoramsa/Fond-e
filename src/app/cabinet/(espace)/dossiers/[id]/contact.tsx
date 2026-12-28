"use client";

import { useState } from "react";
import { CorrigerEmail } from "@/components/courrier/corriger-email";
import { useAction } from "@/components/dossier/use-action";
import choix from "@/components/ui/choix.module.css";
import { autoriserContactAction } from "./actions";

/** Le cabinet peut changer d'avis à tout moment ; le lien du client est alors suspendu. */
export function ContactClient({ dossierId, client, autorise, email }: { dossierId: string; client: string; autorise: boolean | null; email: string | null }) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(autorise === null);
  const choisir = (valeur: boolean) =>
    void run(() => autoriserContactAction(dossierId, valeur)).then((ok) => {
      if (ok) ensuite(() => setOuvert(false));
    });
  return (
    <section>
      <h2>Contact avec votre client</h2>
      {ouvert ? (
        <fieldset className={choix.petits} disabled={pending} aria-busy={pending}>
          <legend className="masque">Contact avec votre client</legend>
          <label>
            <input type="radio" name="contact" checked={autorise === true} onChange={() => choisir(true)} />
            Légalgo le contacte directement
          </label>
          <label>
            <input type="radio" name="contact" checked={autorise === false} onChange={() => choisir(false)} />
            Légalgo passe par nous
          </label>
        </fieldset>
      ) : (
        <>
          <p className="doux">{autorise ? `Légalgo s'adresse directement à ${client}.` : "Légalgo passe par votre cabinet."}</p>
          <button type="button" className="lien" onClick={() => setOuvert(true)}>
            Changer
          </button>
          {autorise && email ? <CorrigerEmail key={email} dossierId={dossierId} email={email} /> : null}
        </>
      )}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
