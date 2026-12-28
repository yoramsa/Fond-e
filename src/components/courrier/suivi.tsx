"use client";

import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { direEnvoi, direSuite, type Courrier } from "@/lib/courriers";
import { mettreEnPauseAction, noterReponseAction, renvoyerAction } from "./actions";
import styles from "./courrier.module.css";

/** L'e-mail d'une demande, sa prochaine relance, et les deux gestes de l'équipe. */
export function SuiviCourrier({ dossierId, courrier }: { dossierId: string; courrier: Courrier }) {
  const { run, pending, error } = useAction();
  const { relances, demande_id, destinataire, motif_relances, adresse } = courrier;
  const enCours = relances === "active" || relances === "attente";
  return (
    <div className={styles.suivi}>
      <Icone nom="envelope-simple" />
      <div>
        <p>
          {direEnvoi(courrier)} {direSuite(courrier)}
          {adresse ? <small>{adresse}</small> : null}
        </p>
        <div className={styles.gestes}>
          {enCours ? (
            <>
              <button type="button" className="lien" disabled={pending} onClick={() => void run(() => mettreEnPauseAction(dossierId, demande_id, true))}>
                Mettre les relances en pause
              </button>
              <button type="button" className="lien" disabled={pending} onClick={() => void run(() => noterReponseAction(demande_id))}>
                A répondu par e-mail
              </button>
            </>
          ) : null}
          {relances === "pause" ? (
            <button type="button" className="lien" disabled={pending} onClick={() => void run(() => mettreEnPauseAction(dossierId, demande_id, false))}>
              Reprendre les relances
            </button>
          ) : null}
          {relances === "arretee" && motif_relances === "lien_ferme" ? (
            <button type="button" className="lien" disabled={pending} onClick={() => void run(() => renvoyerAction(dossierId, destinataire, true))}>
              Envoyer un nouveau lien
            </button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
