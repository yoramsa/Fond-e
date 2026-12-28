"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import fiche from "@/components/dossier/fiche.module.css";
import { useAction } from "@/components/dossier/use-action";
import { titreCourt } from "@/components/demande/titres";
import { Icone } from "@/components/ui/icone";
import type { NomIcone } from "@/components/ui/noms";
import { Vide } from "@/components/ui/vide";
import { mettreEnPauseAction } from "@/components/courrier/actions";
import { SuiviCourrier } from "@/components/courrier/suivi";
import type { Courrier } from "@/lib/courriers";
import type { ElementSuivi } from "@/lib/engine/demandes";
import { formatDateTime, insecable } from "@/lib/format";
import { annulerDemandeAction } from "./actions";

const ETAT: Record<"attendu" | "recu" | "a_remplacer" | "accepte", { label: string; icone: NomIcone; style?: string }> = {
  attendu: { label: "Attendu", icone: "circle-dashed" },
  recu: { label: "Reçu, à contrôler", icone: "eye", style: fiche.alerte },
  a_remplacer: { label: "Ne convient pas, à redemander", icone: "arrow-counter-clockwise", style: fiche.mauvais },
  accepte: { label: "C'est bon", icone: "check-circle-fill", style: fiche.bon },
};

export type DemandeAffichee = {
  id: string;
  destinataire: "client" | "cabinet";
  created_at: string;
  elements: (Pick<ElementSuivi, "id" | "libelle" | "genre" | "code"> & { etat: keyof typeof ETAT })[];
};

export function DemandesEnCours({
  demandes,
  client,
  dossierId,
  courriers,
  enPause,
}: {
  demandes: readonly DemandeAffichee[];
  client: string;
  dossierId: string;
  /** Vide tant que les e-mails automatiques ne sont pas en service. */
  courriers: ReadonlyMap<string, Courrier>;
  enPause: boolean;
}) {
  const { run, pending, error } = useAction();
  const [confirme, setConfirme] = useState<string | null>(null);
  if (demandes.length === 0) {
    return (
      <Vide icone="paper-plane-tilt" titre="Rien n'a encore été demandé">
        <p>Légalgo prépare la liste. Rien ne part sans votre accord.</p>
        <Link href={`/equipe/dossiers/${dossierId}/demande` as Route} className="btn btn1">
          Relire la demande
        </Link>
      </Vide>
    );
  }
  return (
    <>
      {demandes.map((demande) => {
        const courrier = courriers.get(demande.id);
        const recus = demande.elements.filter(({ etat }) => etat !== "attendu").length;
        return (
          <details key={demande.id} className={fiche.groupe} open={demande.elements.some(({ etat }) => etat !== "accepte")}>
            <summary>
              {demande.destinataire === "client" ? client : "Le cabinet"}
              <span>
                {recus} sur {demande.elements.length} reçus
              </span>
              <Icone nom="caret-down" />
            </summary>
            <p>
              Demandé le {formatDateTime(demande.created_at)}.{" "}
              {demande.destinataire === "client" ? "Il répond avec son lien." : "Il répond dans son espace, sans lien."}
            </p>
            {courrier && courrier.relances !== "terminee" ? <SuiviCourrier dossierId={dossierId} courrier={courrier} /> : null}
            <ul>
              {demande.elements.map(({ etat, ...element }) => (
                <li key={element.id} className={fiche.ligne}>
                  <div>
                    <b>{insecable(titreCourt(element))}</b>
                    {titreCourt(element) === element.libelle ? null : <small>{insecable(element.libelle)}</small>}
                  </div>
                  <span className={`${fiche.etat} ${ETAT[etat].style ?? ""}`}>
                    <Icone nom={ETAT[etat].icone} />
                    {ETAT[etat].label}
                  </span>
                </li>
              ))}
            </ul>
            {demande.elements.some(({ etat }) => etat === "attendu") ? (
              confirme === demande.id ? (
                <p className={fiche.actions} role="alert">
                  Ce qui reste ne sera plus demandé.
                  <button type="button" className="btn btn2 btnp" disabled={pending} onClick={() => void run(() => annulerDemandeAction(demande.id))}>
                    Annuler la demande
                  </button>
                  <button type="button" className="lien" onClick={() => setConfirme(null)}>
                    La garder
                  </button>
                </p>
              ) : (
                <button type="button" className="lien" onClick={() => setConfirme(demande.id)}>
                  Annuler cette demande
                </button>
              )
            ) : null}
          </details>
        );
      })}
      {enPause || [...courriers.values()].filter(({ relances }) => ["attente", "active"].includes(relances)).length > 1 ? (
        <button type="button" className="lien" disabled={pending} onClick={() => void run(() => mettreEnPauseAction(dossierId, null, !enPause))}>
          {enPause ? "Reprendre les relances de ce dossier" : "Mettre en pause toutes les relances de ce dossier"}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </>
  );
}
