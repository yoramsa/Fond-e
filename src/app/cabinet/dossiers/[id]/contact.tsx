"use client";

import shared from "@/app/shared.module.css";
import dossier from "@/components/dossier/dossier.module.css";
import { useAction } from "@/components/dossier/use-action";
import { autoriserContactAction } from "./actions";

/** Le cabinet peut changer d'avis à tout moment ; le lien du client est alors suspendu. */
export function ContactClient({ dossierId, autorise }: { dossierId: string; autorise: boolean | null }) {
  const { run, pending, error } = useAction();
  const choisir = (valeur: boolean) => void run(() => autoriserContactAction(dossierId, valeur));
  return (
    <section className={dossier.card}>
      <fieldset className={shared.choixGroupe} disabled={pending}>
        <legend className={dossier.cardTitle}>Contact avec votre client</legend>
        <label className={shared.choix}>
          <input type="radio" name="contact" checked={autorise === true} onChange={() => choisir(true)} />
          <span>Légalgo le contacte directement</span>
        </label>
        <label className={shared.choix}>
          <input type="radio" name="contact" checked={autorise === false} onChange={() => choisir(false)} />
          <span>Légalgo passe par nous</span>
        </label>
      </fieldset>
      {error ? (
        <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
