import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { Doublon } from "@/components/cabinet/doublon";
import styles from "@/components/cabinet/fiche.module.css";
import { Historique } from "@/components/cabinet/historique";
import { LignesDocuments, LignesFormalites } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import { SupprimerFiche } from "@/components/cabinet/supprimer";
import { adresse } from "@/components/espace/pagination";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { requireCabinetMember } from "@/lib/auth/guards";
import { formatSiren } from "@/lib/format";
import { doublonsClient, lireClient, lireDocuments, lireHistorique, lireNotes, societesDuClient } from "@/lib/repertoire";
import { lireFile, rafraichirSuivi } from "@/lib/suivi";

export const metadata: Metadata = { title: "Client" };
const DOCUMENTS = 5;

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ avant?: string }> }) {
  const { id } = await params;
  const { avant } = await searchParams;
  const personne = await requireCabinetMember();
  const fiche = await lireClient(personne, id);
  if (!fiche) notFound();
  await rafraichirSuivi(personne);
  const cible = { genre: "client", id } as const;
  const [societes, formalites, documents, historique, notes, doublons] = await Promise.all([
    societesDuClient(personne, id),
    lireFile(personne, { cabinet: personne.cabinetId, client: id, page: 1 }, "cabinet"),
    lireDocuments(personne, { client: id }, 1, DOCUMENTS),
    lireHistorique(personne, cible, avant, 20),
    lireNotes(personne, cible),
    doublonsClient(personne, id),
  ]);
  const doublon = doublons[0];
  const coordonnees = [
    ["Personne à contacter", fiche.interlocuteur],
    ["E-mail", fiche.email],
    ["Téléphone", fiche.telephone],
    ["Adresse", fiche.adresse],
  ].filter(([, valeur]) => valeur);

  return (
    <div className={styles.page}>
      <Link href="/cabinet/clients" className={styles.retour}>
        <Icone nom="arrow-left" />
        Clients
      </Link>
      <div className={styles.tete}>
        <h1>{fiche.nom}</h1>
        <Link href={adresse("/cabinet/dossiers/nouveau", { client: id })} className="btn btn1">
          <Icone nom="plus" />
          Confier une formalité
        </Link>
      </div>
      {doublon ? (
        <Doublon
          genre="client"
          fiche={{ id, nom: fiche.nom }}
          autre={{ id: doublon.id, nom: doublon.nom, detail: [doublon.email, doublon.societes].filter(Boolean).join(", ") || null }}
          raison={doublon.meme_nom && doublon.meme_email ? "Même nom et même e-mail." : doublon.meme_nom ? "Même nom." : "Même adresse e-mail."}
        />
      ) : null}
      <div className={styles.corps}>
        <div>
          <section>
            <h2>Formalités</h2>
            {formalites.total === 0 ? <p className="doux">Aucune formalité pour ce client.</p> : <LignesFormalites lignes={formalites.lignes} interne />}
          </section>
          {documents.total > 0 ? (
            <section>
              <h2>Documents</h2>
              <LignesDocuments lignes={documents.lignes} interne />
              {documents.total > DOCUMENTS ? (
                <Link href={adresse("/cabinet/documents", { client: id })} className="lien">
                  Voir les {documents.total} documents
                </Link>
              ) : null}
            </section>
          ) : null}
          {formalites.total > 0 ? <Historique {...historique} page={`/cabinet/clients/${id}` as Route} avance={Boolean(avant)} nommer={formalites.total > 1} /> : null}
        </div>
        <aside className={styles.cote}>
          <section>
            <div className={styles.titre}>
              <h3>Coordonnées</h3>
              <Link href={`/cabinet/clients/${id}/modifier`} className="lien">
                Modifier
              </Link>
            </div>
            {coordonnees.length === 0 ? <p className="doux">Aucune coordonnée notée.</p> : null}
            <dl className={styles.identite}>
              {coordonnees.map(([label, valeur]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{valeur}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h3>Sociétés</h3>
            <ul className={styles.liens}>
              {societes.map(({ qualite, fiche: societe }) => (
                <li key={societe.id}>
                  <Link href={`/cabinet/societes/${societe.id}`}>
                    <b>{societe.denomination}</b>
                    <small>{[qualite, societe.forme, societe.siren ? formatSiren(societe.siren) : null].filter(Boolean).join(", ")}</small>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href={adresse("/cabinet/societes/nouveau", { client: id })} className="lien">
              <Icone nom="plus" />
              Ajouter une société
            </Link>
          </section>
          <Notes cible={cible} notes={notes} />
          {formalites.total === 0 ? <SupprimerFiche genre="client" id={id} /> : null}
        </aside>
      </div>
    </div>
  );
}
