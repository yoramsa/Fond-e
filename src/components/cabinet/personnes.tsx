"use client";

import { useRef, useState } from "react";
import { chercherClientsAction, delierClientAction, lierClientAction, type ClientTrouve } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import type { FicheClient, LienFiche } from "@/lib/repertoire";
import styles from "./fiche.module.css";

/** Les clients liés à une société, et en quelle qualité. */
export function Personnes({ societeId, personnes }: { societeId: string; personnes: readonly LienFiche<Pick<FicheClient, "id" | "nom" | "email" | "telephone">>[] }) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(false);
  const [trouves, setTrouves] = useState<ClientTrouve[]>([]);
  const [qualite, setQualite] = useState("");
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  const derniere = useRef("");
  const fermer = () => {
    setOuvert(false);
    setTrouves([]);
    setQualite("");
  };
  return (
    <section>
      <div className={styles.titre}>
        <h2>Clients</h2>
        {ouvert ? null : (
          <button type="button" className="lien" aria-label="Lier un client" onClick={() => setOuvert(true)}>
            <Icone nom="plus" />
            Lier
          </button>
        )}
      </div>
      <ul className={styles.liens}>
        {personnes.map(({ qualite: titre, fiche }) => (
          <li key={fiche.id}>
            <Link href={`/cabinet/clients/${fiche.id}`}>
              <b>{fiche.nom}</b>
              <small>{[titre, fiche.email ?? fiche.telephone].filter(Boolean).join(", ")}</small>
            </Link>
            <button type="button" className={styles.retirer} disabled={pending} aria-label={`Ne plus lier ${fiche.nom}`} onClick={() => void run(() => delierClientAction(societeId, fiche.id))}>
              <Icone nom="link-break" />
            </button>
          </li>
        ))}
      </ul>
      {ouvert ? (
        <div className={styles.saisie}>
          <input className="champ" aria-label="Qualité" placeholder="Qualité, par exemple associé" maxLength={80} value={qualite} onChange={(event) => setQualite(event.target.value)} />
          <input
            className="champ"
            type="search"
            aria-label="Chercher un client"
            placeholder="Nom du client"
            autoFocus
            onChange={(event) => {
              const recherche = (derniere.current = event.target.value);
              clearTimeout(attente.current);
              attente.current = setTimeout(() => {
                void chercherClientsAction(recherche).then((liste) => {
                  if (derniere.current === recherche) setTrouves(liste);
                }, () => setTrouves([]));
              }, 250);
            }}
          />
          <ul className={styles.liens}>
            {trouves
              .filter(({ id }) => !personnes.some(({ fiche }) => fiche.id === id))
              .map(({ id, nom, email }) => (
                <li key={id}>
                  <span>
                    <b>{nom}</b>
                    <small>{email}</small>
                  </span>
                  <button type="button" className="btn btn2 btnp" disabled={pending} onClick={() => void run(() => lierClientAction(societeId, id, qualite)).then((ok) => ok && ensuite(fermer))}>
                    Lier
                  </button>
                </li>
              ))}
          </ul>
          <button type="button" className="lien" onClick={fermer}>
            Annuler
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
