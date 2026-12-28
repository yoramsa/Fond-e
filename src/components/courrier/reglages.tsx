"use client";

import { useState } from "react";
import { useAction } from "@/components/dossier/use-action";
import { ETATS_ENVOIS, type ReglagesCourrier } from "@/lib/courriers";
import { reglerCourrierAction, reglerRelancesAction } from "./actions";
import styles from "./courrier.module.css";

/** L'interrupteur général et les délais. `administration` : elle seule met en service. */
export function ReglagesEnvois({ reglages, administration = false }: { reglages: ReglagesCourrier; administration?: boolean }) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(false);
  const [client, setClient] = useState(reglages.relances_client.join(", "));
  const [cabinet, setCabinet] = useState(reglages.relances_cabinet.join(", "));
  const { mode } = reglages;
  const { titre, texte } = ETATS_ENVOIS[mode];
  const bouton = (vers: ReglagesCourrier["mode"], label: string, style: string) => (
    <button type="button" className={style} disabled={pending} aria-busy={pending} onClick={() => void run(() => reglerCourrierAction(vers))}>
      {label}
    </button>
  );
  const jours = (delais: readonly number[]) => delais.map((n) => `${n}`).join(", ").replace(/, (\d+)$/, " et $1");
  return (
    <section id="envois" className={styles.reglages} aria-label="E-mails automatiques">
      <h2>E-mails automatiques</h2>
      <p>
        <b>{titre}.</b> {texte}
      </p>
      {mode === "manuel" ? null : (
        <p className="doux">
          Relances du client après {jours(reglages.relances_client)} jours, du cabinet après {jours(reglages.relances_cabinet)} jours. Les jours ouvrés, de 9 h à 18 h.
        </p>
      )}
      {ouvert ? (
        <form
          className={styles.formulaire}
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => reglerRelancesAction(client, cabinet)).then((ok) => {
              if (ok) ensuite(() => setOuvert(false));
            });
          }}
        >
          <label>
            Relancer le client après (en jours)
            <input className="champ" inputMode="numeric" value={client} onChange={(event) => setClient(event.target.value)} />
          </label>
          <label>
            Relancer le cabinet après (en jours)
            <input className="champ" inputMode="numeric" value={cabinet} onChange={(event) => setCabinet(event.target.value)} />
          </label>
          <div className={styles.gestes}>
            <button type="submit" className="btn btn1 btnp" disabled={pending} aria-busy={pending}>
              Enregistrer
            </button>
            <button type="button" className="lien" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <div className={styles.gestes}>
          {mode === "actif" ? bouton("suspendu", "Suspendre tous les envois", "btn btn2 btnp") : null}
          {mode === "suspendu" ? bouton("actif", "Reprendre les envois", "btn btn1 btnp") : null}
          {mode === "manuel" && administration ? bouton("actif", "Mettre en service", "btn btn1 btnp") : null}
          {mode === "suspendu" && administration ? bouton("manuel", "Revenir aux messages copiés à la main", "lien") : null}
          {mode === "manuel" || administration ? null : (
            <button type="button" className="lien" onClick={() => setOuvert(true)}>
              Changer les délais
            </button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
