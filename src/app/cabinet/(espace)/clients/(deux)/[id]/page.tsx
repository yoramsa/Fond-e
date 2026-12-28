import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccesDocuments } from "@/components/cabinet/acces";
import { Courte } from "@/components/cabinet/courte";
import { Doublon } from "@/components/cabinet/doublon";
import styles from "@/components/cabinet/fiche.module.css";
import { Identite, type Trait } from "@/components/cabinet/identite";
import { FormalitesFiche } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import { SupprimerFiche } from "@/components/cabinet/supprimer";
import { adresse } from "@/components/espace/pagination";
import { RetourListe } from "@/components/espace/zones";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { isUuid } from "@/lib/engine/documents";
import { formatSiren } from "@/lib/format";
import { doublonsClient, lireClient, lireNotes, societesDuClient } from "@/lib/repertoire";
import { cabinetAJour, lireFile } from "@/lib/suivi";

export const metadata: Metadata = { title: "Client" };
const FORMALITES = 20;

/** Qui est ce client, où en sont ses formalités, quelles sociétés, quelles notes. Le détail est dans chaque formalité. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const personne = await cabinetAJour();
  const cible = { genre: "client", id } as const;
  const [fiche, societes, formalites, notes, doublons] = await Promise.all([
    lireClient(personne, id),
    societesDuClient(personne, id),
    lireFile(personne, { cabinet: personne.cabinetId, client: id, page: 1, taille: FORMALITES }, "cabinet"),
    lireNotes(personne.supabase, cible),
    doublonsClient(personne, id),
  ]);
  if (!fiche) notFound();
  const doublon = doublons[0];
  const { interlocuteur, email, telephone } = fiche;
  const essentiel: Trait[] = [
    ...(interlocuteur ? [{ label: "Contact", valeur: interlocuteur }] : []),
    ...(email ? [{ label: "E-mail", valeur: email, lien: `mailto:${email}` }] : []),
    ...(telephone ? [{ label: "Téléphone", valeur: telephone, lien: `tel:${telephone.replace(/[^+\d]/g, "")}` }] : []),
  ];

  return (
    <>
      <RetourListe page="/cabinet/clients" label="Clients" />
      <div className={styles.tete}>
        <div>
          <h1>{fiche.nom}</h1>
          {fiche.nature === "morale" ? <p>Personne morale</p> : null}
        </div>
        <Link href={adresse("/cabinet/dossiers/nouveau", { client: id })} className="btn btna">
          <Icone nom="plus" />
          Confier une formalité
        </Link>
      </div>
      <Identite essentiel={essentiel} complement={fiche.adresse ? [{ label: "Adresse", valeur: fiche.adresse }] : []}>
        <Link href={`/cabinet/clients/${id}/modifier`} className="lien">
          {essentiel.length > 0 ? "Modifier" : "Compléter la fiche"}
        </Link>
      </Identite>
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
            <FormalitesFiche {...formalites} nommer recherche={fiche.nom} />
          </section>
          <section>
            <div className={styles.titre}>
              <h2>Sociétés</h2>
              <Link href={adresse("/cabinet/societes/nouveau", { client: id })} className="lien" aria-label="Ajouter une société">
                <Icone nom="plus" />
                Ajouter
              </Link>
            </div>
            <Courte
              className={styles.liens}
              lignes={societes.map(({ qualite, fiche: societe }) => (
                <li key={societe.id}>
                  <Link href={`/cabinet/societes/${societe.id}`}>
                    <b>{societe.denomination}</b>
                    <small>{[qualite, societe.forme, societe.siren ? formatSiren(societe.siren) : null].filter(Boolean).join(", ")}</small>
                  </Link>
                  <Icone nom="arrow-right" />
                </li>
              ))}
            />
          </section>
        </div>
        <aside>
          <Notes cible={cible} notes={notes} />
          {formalites.total > 0 ? <AccesDocuments client={id} /> : <SupprimerFiche genre="client" id={id} />}
        </aside>
      </div>
    </>
  );
}
