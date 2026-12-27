import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { Doublon } from "@/components/cabinet/doublon";
import styles from "@/components/cabinet/fiche.module.css";
import { Historique } from "@/components/cabinet/historique";
import { FormalitesFiche, LignesDocuments } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import { SupprimerFiche } from "@/components/cabinet/supprimer";
import { adresse } from "@/components/espace/pagination";
import { RetourListe } from "@/components/espace/zones";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Onglets } from "@/components/ui/onglets";
import { Etiquette } from "@/components/ui/signature";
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
    { label: "Personne à contacter", valeur: fiche.interlocuteur },
    { label: "E-mail", valeur: fiche.email, lien: `mailto:${fiche.email}` },
    { label: "Téléphone", valeur: fiche.telephone, lien: `tel:${fiche.telephone?.replace(/[^+\d]/g, "")}` },
    { label: "Adresse", valeur: fiche.adresse },
  ].filter(({ valeur }) => valeur);

  return (
    <>
      <RetourListe page="/cabinet/clients" label="Clients" />
      <div className={styles.tete}>
        <div>
          <Etiquette>{fiche.nature === "morale" ? "Client, personne morale" : "Client du cabinet"}</Etiquette>
          <h1>{fiche.nom}</h1>
        </div>
        <Link href={adresse("/cabinet/dossiers/nouveau", { client: id })} className="btn btna">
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
      <Onglets
        onglets={[
          { bloc: "informations", label: "Informations" },
          { bloc: "societes", label: "Sociétés", nombre: societes.length },
          { bloc: "formalites", label: "Formalités", nombre: formalites.total },
          ...(documents.total > 0 ? [{ bloc: "documents", label: "Documents", nombre: documents.total } as const] : []),
          ...(formalites.total > 0 ? [{ bloc: "historique", label: "Historique" } as const] : []),
        ]}
      >
        <div className={styles.corps}>
          <div>
            <section data-bloc="formalites">
              <h2>Formalités</h2>
              {formalites.total === 0 ? <p className="doux">Aucune formalité pour ce client.</p> : <FormalitesFiche lignes={formalites.lignes} />}
            </section>
            {documents.total > 0 ? (
              <section data-bloc="documents">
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
          <aside>
            <section data-bloc="informations">
              <div className={styles.titre}>
                <h2>Coordonnées</h2>
                <Link href={`/cabinet/clients/${id}/modifier`} className="lien">
                  Modifier
                </Link>
              </div>
              {coordonnees.length === 0 ? <p className="doux">Aucune coordonnée notée.</p> : null}
              <dl className={styles.identite}>
                {coordonnees.map(({ label, valeur, lien }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{lien ? <a href={lien}>{valeur}</a> : valeur}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section data-bloc="societes">
              <h2>Sociétés</h2>
              <ul className={styles.liens}>
                {societes.map(({ qualite, fiche: societe }) => (
                  <li key={societe.id}>
                    <Link href={`/cabinet/societes/${societe.id}`}>
                      <b>{societe.denomination}</b>
                      <small>{[qualite, societe.forme, societe.siren ? formatSiren(societe.siren) : null].filter(Boolean).join(", ")}</small>
                    </Link>
                    <Icone nom="arrow-right" />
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
      </Onglets>
    </>
  );
}
