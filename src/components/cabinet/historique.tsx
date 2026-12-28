"use client";

import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { formatHeure, jourRelatif } from "@/lib/format";
import type { Fait, SuiteHistorique } from "@/lib/historique";
import type { Cible } from "@/lib/repertoire";
import styles from "./fiche.module.css";

async function demander({ genre, id }: Cible, avant?: string): Promise<SuiteHistorique> {
  const reponse = await fetch(`/cabinet/historique?${new URLSearchParams({ genre, id, ...(avant ? { avant } : {}) })}`);
  // Une session fermée renvoie vers la page de connexion : ce n'est pas un historique.
  if (!reponse.ok || reponse.redirected) throw new Error("historique");
  return (await reponse.json()) as SuiteHistorique;
}

/**
 * Ce qui s'est réellement passé, du plus récent au plus ancien. Il n'est demandé que lorsqu'il arrive à l'écran :
 * ouvrir une fiche ne l'attend pas. `nommer` : plusieurs formalités se mêlent.
 */
export function Historique({ cible, nommer, sansTitre }: { cible: Cible; nommer?: boolean; /** La page porte déjà le titre. */ sansTitre?: boolean }) {
  const section = useRef<HTMLElement>(null);
  const [vu, setVu] = useState(false);
  const [lu, setLu] = useState<SuiteHistorique | null>(null);
  const [etat, setEtat] = useState<"attente" | "pret" | "erreur">("attente");

  useEffect(() => {
    const observateur = new IntersectionObserver(([entree]) => entree?.isIntersecting && setVu(true), { rootMargin: "200px" });
    observateur.observe(section.current!);
    return () => observateur.disconnect();
  }, []);

  // La page remise à jour après une action donne une nouvelle cible : l'historique la suit.
  useEffect(() => {
    if (!vu) return;
    let ignore = false;
    demander(cible).then(
      (recu) => {
        if (ignore) return;
        setLu(recu);
        setEtat("pret");
      },
      () => ignore || setEtat("erreur")
    );
    return () => {
      ignore = true;
    };
  }, [vu, cible]);

  async function continuer() {
    if (etat === "attente") return;
    setEtat("attente");
    try {
      const recu = await demander(cible, lu?.suite ?? undefined);
      setLu({ faits: [...(lu?.faits ?? []), ...recu.faits], suite: recu.suite });
      setEtat("pret");
    } catch {
      setEtat("erreur");
    }
  }

  const jours = new Map<string, Fait[]>();
  for (const fait of lu?.faits ?? []) jours.set(jourRelatif(fait.a), [...(jours.get(jourRelatif(fait.a)) ?? []), fait]);
  return (
    <section ref={section} id="historique" data-bloc="historique" aria-busy={vu && etat === "attente"}>
      <h2 className={sansTitre ? "masque" : undefined}>Historique</h2>
      {lu?.faits.length === 0 ? <p className="doux">Rien à signaler pour l&apos;instant.</p> : null}
      {!lu && etat === "attente" ? <p className="doux">Lecture de l&apos;historique</p> : null}
      {[...jours].map(([jour, liste]) => (
        <div key={jour}>
          <h3 className={styles.jour}>{jour}</h3>
          <ol className={styles.faits}>
            {liste.map(({ id, dossierId, nom, icone, de, a, texte, auteur, suite: consequence, details, documents, travaux }) => (
              <li key={id}>
                <span>
                  <Icone nom={icone} />
                </span>
                <div>
                  <b>{texte}</b>
                  <small>
                    {auteur}
                    {nommer ? (
                      <>
                        {auteur ? ", " : ""}
                        <Link href={`/cabinet/dossiers/${dossierId}`}>{nom}</Link>
                      </>
                    ) : null}
                    {consequence ? `. ${consequence}` : ""}
                  </small>
                  {travaux ? (
                    <details>
                      <summary>Voir le détail</summary>
                      <ul>
                        {travaux.map((fait) => (
                          <li key={fait.id}>
                            {formatHeure(fait.a)}, {fait.texte.charAt(0).toLowerCase() + fait.texte.slice(1)}
                            {fait.documents.map((document) => (
                              <a key={document.id} href={`/fichiers/${document.id}`} target="_blank" rel="noreferrer">
                                {document.nom}
                              </a>
                            ))}
                            {fait.details.map((detail, i) => (
                              <small key={i}>{detail}</small>
                            ))}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : documents.length === 1 ? (
                    <a href={`/fichiers/${documents[0]!.id}`} target="_blank" rel="noreferrer" className={styles.fichier}>
                      {documents[0]!.nom}
                    </a>
                  ) : details.length + documents.length > 0 ? (
                    <details>
                      <summary>{documents.length > 0 ? "Voir les documents" : details.length > 1 ? "Voir les éléments" : "Voir l'élément"}</summary>
                      <ul>
                        {documents.map((document) => (
                          <li key={document.id}>
                            <a href={`/fichiers/${document.id}`} target="_blank" rel="noreferrer">
                              {document.nom}
                            </a>
                          </li>
                        ))}
                        {details.map((detail, i) => (
                          <li key={i}>{detail}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </div>
                <time dateTime={a}>{formatHeure(de) === formatHeure(a) ? formatHeure(a) : `${formatHeure(de)} à ${formatHeure(a)}`}</time>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {etat === "erreur" ? (
        <p role="alert" className="erreur">
          L&apos;historique n&apos;a pas pu être lu.
        </p>
      ) : null}
      {lu?.suite || etat === "erreur" ? (
        <button type="button" className="lien" disabled={etat === "attente"} onClick={() => void continuer()}>
          {etat === "erreur" ? "Réessayer" : "Voir plus ancien"}
        </button>
      ) : null}
    </section>
  );
}
