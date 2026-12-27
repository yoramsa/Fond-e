import type { Route } from "next";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { formatHeure, jourRelatif } from "@/lib/format";
import { raconterHistorique } from "@/lib/historique";
import type { LigneHistorique } from "@/lib/repertoire";
import styles from "./fiche.module.css";

/** Ce qui s'est réellement passé, du plus récent au plus ancien. `nommer` : plusieurs formalités se mêlent. */
export function Historique({ faits, suite, page, avance, nommer }: { faits: readonly LigneHistorique[]; suite: string | null; page: Route; avance: boolean; nommer?: boolean }) {
  const jours = new Map<string, ReturnType<typeof raconterHistorique>>();
  for (const fait of raconterHistorique(faits)) jours.set(jourRelatif(fait.a), [...(jours.get(jourRelatif(fait.a)) ?? []), fait]);
  return (
    <section id="historique" data-bloc="historique">
      <h2>Historique</h2>
      {faits.length === 0 ? <p className="doux">Rien à signaler pour l&apos;instant.</p> : null}
      {[...jours].map(([jour, liste]) => (
        <div key={jour}>
          <h3 className={styles.jour}>{jour}</h3>
          <ol className={styles.faits}>
            {liste.map(({ id, dossierId, nom, icone, de, a, texte, auteur, suite: consequence, details, documents }) => (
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
                        , <Link href={`/cabinet/dossiers/${dossierId}`}>{nom}</Link>
                      </>
                    ) : null}
                    {consequence ? `. ${consequence}` : ""}
                  </small>
                  {documents.length === 1 ? (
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
      {suite ? (
        <Link href={`${page}?avant=${encodeURIComponent(suite)}#historique` as Route} className="lien">
          Voir plus ancien
        </Link>
      ) : null}
      {avance ? (
        <Link href={`${page}#historique` as Route} className="lien">
          Revenir au plus récent
        </Link>
      ) : null}
    </section>
  );
}
