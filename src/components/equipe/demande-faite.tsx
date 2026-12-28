"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Coche } from "@/components/ui/coche";
import { Icone } from "@/components/ui/icone";
import { pluriel } from "@/lib/format";
import type { DemandeFaite as Resultat } from "./actions";
import { Copier } from "./copier";
import styles from "./demande-faite.module.css";
import { COMPLEMENT, PREMIER } from "./messages";

/** Après la validation : qui reçoit quoi, et le seul geste qui reste à l'équipe. */
export function DemandeFaite({
  client,
  cabinet,
  courrier,
  dossierId,
  prenom,
  cabinetNom,
}: Resultat & { dossierId: string; prenom: string; cabinetNom: string }) {
  const nouveau = client?.lien === "nouveau" ? client.jeton : null;
  const [vu, setVu] = useState(false);
  const texte = nouveau ? PREMIER(`${window.location.origin}/portail#${nouveau}`) : client?.lien === "inchange" ? COMPLEMENT : null;
  const parLegalgo = courrier !== "manuel";
  const retour = `/equipe/dossiers/${dossierId}` as Route;

  const phrase = (() => {
    if (courrier === "actif") return "Légalgo s'occupe de l'envoi et des relances. L'heure exacte s'affichera dans l'onglet Demandes.";
    if (courrier === "suspendu") return "Les e-mails automatiques sont suspendus : celui-ci partira à la reprise.";
    if (nouveau) return "La demande est enregistrée. Il ne manque que ce geste.";
    if (client?.lien === "inchange") return `Il garde le même lien : la nouvelle demande y est déjà affichée. Prévenez simplement ${prenom}.`;
    if (client) return "Le lien du client n'a pas pu être créé. Créez-le depuis l'onglet Demandes.";
    return "La demande est enregistrée, et le cabinet la voit déjà.";
  })();

  // Le lien ne s'affiche qu'une fois : on prévient avant de perdre la page sans l'avoir copié.
  useEffect(() => {
    if (!nouveau || vu) return;
    const prevenir = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [nouveau, vu]);

  const copier = (
    <div className={styles.action} onClick={() => setVu(true)}>
      {texte ? <Copier texte={texte} label="Copier ce message" className="btn btn1" /> : null}
      <p>
        {nouveau
          ? `Copiez-le maintenant : le lien ne s'affiche qu'une fois. ${prenom} gardera le même pour la suite.`
          : "Aucun e-mail ne part d'ici : envoyez-le vous-même."}
      </p>
    </div>
  );
  return (
    <main className={styles.page} role="status">
      <div className={styles.cadre}>
        <div>
          <Coche />
          <h1>{texte ? `Envoyez ce message à ${prenom}` : courrier === "actif" ? `${client ? prenom : cabinetNom} va recevoir un e-mail` : client || parLegalgo ? "La demande est enregistrée" : "Rien à envoyer"}</h1>
          <p className={styles.phrase}>{phrase}</p>
          {texte ? <div className="ordi">{copier}</div> : null}
          <Link href={client?.lien === "echec" ? (`${retour}/demandes` as Route) : retour} className={texte ? "lien" : "btn btn1"}>
            {client?.lien === "echec" ? "Créer le lien" : "Revenir au dossier"}
          </Link>
        </div>
        <div>
          {texte ? <p className={styles.message}>{texte}</p> : null}
          {texte ? <div className="tel">{copier}</div> : null}
          {cabinet > 0 && (client || !parLegalgo) ? (
            <div className={styles.cabinet}>
              <Avatar nom={cabinetNom} ton="societe" />
              <div>
                <b>{courrier === "actif" ? `${cabinetNom} reçoit aussi un e-mail` : `${cabinetNom} : rien à envoyer`}</b>
                <p>{pluriel(cabinet, "élément est déjà dans son espace", "éléments sont déjà dans son espace")}.</p>
              </div>
              <Icone nom="check-circle-fill" />
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
