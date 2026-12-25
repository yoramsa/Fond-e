"use client";

import { badge } from "@/components/dossier/badge";
import { useAction } from "@/components/dossier/use-action";
import type { ElementSuivi } from "@/lib/engine/demandes";
import { formatDateTime, insecable } from "@/lib/format";
import { annulerDemandeAction } from "./actions";
import styles from "./equipe.module.css";

const ETAT = {
  attendu: { label: "Attendu", style: badge.neutre },
  recu: { label: "Reçu, à contrôler", style: badge.attention },
  a_remplacer: { label: "Ne convient pas, à redemander", style: badge.danger },
  accepte: { label: "C'est bon", style: badge.succes },
} as const;

export type DemandeAffichee = {
  id: string;
  destinataire: "client" | "cabinet";
  created_at: string;
  elements: (Pick<ElementSuivi, "id" | "libelle"> & { etat: keyof typeof ETAT })[];
};

const OU = {
  client: "Le client répond sur sa page, avec le lien que vous lui avez transmis.",
  cabinet: "Le cabinet répond dans son espace, sous «\u00a0À vous\u00a0».",
} as const;

export function DemandesEnCours({ demandes }: { demandes: readonly DemandeAffichee[] }) {
  const { run, pending, error } = useAction();
  if (demandes.length === 0) return null;
  return (
    <section className={styles.card}>
      <h2 className={styles.titre}>Demandes faites</h2>
      {demandes.map((demande) => (
        <details
          key={demande.id}
          className={styles.demande}
          open={demande.elements.some(({ etat }) => etat !== "accepte")}
        >
          <summary>
            Au {demande.destinataire}, le {formatDateTime(demande.created_at)} ·{" "}
            {demande.elements.filter(({ etat }) => etat !== "attendu").length} sur {demande.elements.length} reçus
          </summary>
          <p className={styles.texte}>{OU[demande.destinataire]}</p>
          <ul className={styles.elements}>
            {demande.elements.map(({ id, libelle, etat }) => (
              <li key={id} className={styles.element}>
                <span className={styles.libelle}>{insecable(libelle)}</span>
                <span className={`${badge.badge} ${ETAT[etat].style}`}>{ETAT[etat].label}</span>
              </li>
            ))}
          </ul>
          {demande.elements.some(({ etat }) => etat === "attendu") ? (
            <button
              type="button"
              className={styles.bouton}
              disabled={pending}
              onClick={() => void run(() => annulerDemandeAction(demande.id))}
            >
              Annuler cette demande
            </button>
          ) : null}
        </details>
      ))}
      {error ? (
        <p role="alert" className={styles.erreur}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
