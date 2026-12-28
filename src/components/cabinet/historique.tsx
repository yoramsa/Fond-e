"use client";

import { useState } from "react";
import { Icone } from "@/components/ui/icone";
import { formatHeure, jourRelatif } from "@/lib/format";
import type { Fait, SuiteHistorique } from "@/lib/historique";
import styles from "./historique.module.css";

async function demander(id: string, avant?: string): Promise<SuiteHistorique> {
  const reponse = await fetch(`/cabinet/historique?${new URLSearchParams({ id, ...(avant ? { avant } : {}) })}`);
  // Une session fermée renvoie vers la page de connexion : ce n'est pas un historique.
  if (!reponse.ok || reponse.redirected) throw new Error("historique");
  return (await reponse.json()) as SuiteHistorique;
}

const minuscule = (texte: string) => texte.charAt(0).toLowerCase() + texte.slice(1);

/** Un événement. `bref` : ce qui s'est passé et quand ; sinon, aussi son auteur et son détail à déplier. */
export function Evenement({ fait, quand, bref }: { fait: Fait; quand: string; bref?: boolean }) {
  const { icone, texte, auteur, suite, details, documents, travaux } = fait;
  const seul = documents.length === 1 && !travaux ? documents[0]! : null;
  // Que l'équipe Légalgo tienne le dossier est l'ordinaire : seuls le client et le cabinet se nomment.
  const qui = auteur && !(bref && /Légalgo/.test(auteur)) && !texte.startsWith(auteur) ? auteur : null;
  const elements = travaux
    ? travaux.map((travail) => ({ cle: travail.id, texte: `${formatHeure(travail.a)}, ${minuscule(travail.texte)}`, documents: travail.documents, details: travail.details }))
    : seul || details.length + documents.length === 0
      ? []
      : [{ cle: fait.id, texte: null, documents, details }];
  const titre = seul ? (
    <a href={`/fichiers/${seul.id}`} target="_blank" rel="noreferrer">
      {texte}
    </a>
  ) : (
    texte
  );
  const precisions = [quand, qui, suite?.replace(/\.$/, "")].filter(Boolean).join(". ");
  return (
    <li>
      <Icone nom={icone} />
      {bref || elements.length === 0 ? (
        <div>
          <b>{titre}</b>
          <small>{precisions}</small>
        </div>
      ) : (
        <details>
          <summary>
            <b>{titre}</b>
            <small>{precisions}</small>
          </summary>
          <ul>
            {elements.map(({ cle, texte: ligne, documents: fichiers, details: precisees }) => (
              <li key={cle}>
                {ligne}
                {fichiers.map(({ id, nom }) => (
                  <a key={id} href={`/fichiers/${id}`} target="_blank" rel="noreferrer">
                    {nom}
                  </a>
                ))}
                {precisees.map((detail, i) => (
                  <small key={i}>{detail}</small>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** Les événements récents, puis tout l'historique, jour par jour, quand on le demande. */
export function Historique({ dossierId, complet, children }: { dossierId: string; /** Tout est déjà montré. */ complet: boolean; children: React.ReactNode }) {
  const [lu, setLu] = useState<SuiteHistorique | null>(null);
  const [etat, setEtat] = useState<"pret" | "attente" | "erreur">("pret");

  async function continuer() {
    setEtat("attente");
    try {
      const recu = await demander(dossierId, lu?.suite ?? undefined);
      setLu({ faits: [...(lu?.faits ?? []), ...recu.faits], suite: recu.suite });
      setEtat("pret");
    } catch {
      setEtat("erreur");
    }
  }

  const jours = new Map<string, Fait[]>();
  for (const fait of lu?.faits ?? []) jours.set(jourRelatif(fait.a), [...(jours.get(jourRelatif(fait.a)) ?? []), fait]);
  return (
    <section aria-busy={etat === "attente"}>
      {lu
        ? [...jours].map(([jour, faits]) => (
            <div key={jour}>
              <h2 className={styles.jour}>{jour}</h2>
              <ol className={styles.faits}>
                {faits.map((fait) => (
                  <Evenement key={fait.id} fait={fait} quand={formatHeure(fait.a)} />
                ))}
              </ol>
            </div>
          ))
        : children}
      {etat === "erreur" ? (
        <p role="alert" className="erreur">
          L&apos;historique n&apos;a pas pu être lu.
        </p>
      ) : null}
      {(lu ? lu.suite : !complet) || etat === "erreur" ? (
        <button type="button" className={`lien ${styles.suite}`} disabled={etat === "attente"} onClick={() => void continuer()}>
          {etat === "erreur" ? "Réessayer" : lu ? "Voir plus ancien" : "Afficher l'historique complet"}
        </button>
      ) : null}
      {lu && etat === "pret" ? (
        <button type="button" className={`lien ${styles.suite}`} onClick={() => setLu(null)}>
          Revenir à l&apos;essentiel
        </button>
      ) : null}
    </section>
  );
}
