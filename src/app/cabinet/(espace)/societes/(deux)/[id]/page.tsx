import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { Doublon } from "@/components/cabinet/doublon";
import { Echeances } from "@/components/cabinet/echeances";
import styles from "@/components/cabinet/fiche.module.css";
import { Historique } from "@/components/cabinet/historique";
import { FormalitesFiche, LignesDocuments } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import { Personnes } from "@/components/cabinet/personnes";
import { SupprimerFiche } from "@/components/cabinet/supprimer";
import { adresse } from "@/components/espace/pagination";
import { RetourListe } from "@/components/espace/zones";
import Link from "@/components/ui/lien";
import { Onglets } from "@/components/ui/onglets";
import { Etiquette } from "@/components/ui/signature";
import { requireCabinetMember } from "@/lib/auth/guards";
import type { Trait } from "@/lib/engine/classement";
import { formatSiren } from "@/lib/format";
import { clientsDeSociete, doublonsSociete, identiteEtablie, lireDocuments, lireEcheances, lireHistorique, lireNotes, lireSociete } from "@/lib/repertoire";
import { lireFile, rafraichirSuivi } from "@/lib/suivi";

export const metadata: Metadata = { title: "Société" };
const DOCUMENTS = 5;
const PREMIER_EXERCICE = "Fin du premier exercice";

export default async function SocietePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ avant?: string }> }) {
  const { id } = await params;
  const { avant } = await searchParams;
  const personne = await requireCabinetMember();
  await rafraichirSuivi(personne);
  const fiche = await lireSociete(personne, id);
  if (!fiche) notFound();
  const cible = { genre: "societe", id } as const;
  const [etablie, clients, formalites, documents, historique, notes, echeances, doublons] = await Promise.all([
    identiteEtablie(personne, id),
    clientsDeSociete(personne, id),
    lireFile(personne, { cabinet: personne.cabinetId, societe: id, page: 1 }, "cabinet"),
    lireDocuments(personne, { societe: id }, 1, DOCUMENTS),
    lireHistorique(personne, cible, avant, 20),
    lireNotes(personne, cible),
    lireEcheances(personne, id),
    doublonsSociete(personne, id),
  ]);
  const doublon = doublons[0];

  // Ce que le cabinet a noté lui-même fait foi : une adresse change après la création. Une différence avec le dossier est dite.
  const trait = (label: string, dossier: Trait | undefined, saisie: string | null): [string, Trait] | null => {
    if (!saisie) return dossier ? [label, dossier] : null;
    const pareil = (texte: string) => texte.toLowerCase().replace(/[\s.,€]/g, "");
    const autre = dossier && pareil(dossier.valeur) !== pareil(saisie) ? `. ${dossier.source} : ${dossier.valeur}` : "";
    return [label, { valeur: saisie, source: dossier && !autre ? dossier.source : `Noté par votre cabinet${autre}` }];
  };
  const siren = trait("SIREN", etablie.siren, fiche.siren);
  const identite = [
    trait("Forme", etablie.forme, fiche.forme),
    siren && ([siren[0], { ...siren[1], valeur: formatSiren(siren[1].valeur) }] as [string, Trait]),
    trait("Siège", etablie.siege, fiche.siege),
    trait("Capital", etablie.capital, fiche.capital),
    trait("Président", etablie.president, null),
    trait("Fin du premier exercice", etablie.cloture, null),
  ].filter((ligne) => ligne !== null);
  const [jour, mois, annee] = etablie.cloture?.valeur.split("/") ?? [];
  const cloture = annee ? `${annee}-${mois}-${jour}` : null;
  const proposee = cloture && /^\d{4}-\d{2}-\d{2}$/.test(cloture) && !echeances.some(({ le }) => le === cloture) ? { libelle: PREMIER_EXERCICE, le: cloture, source: etablie.cloture!.source } : null;
  const nomRetenu = etablie.denomination && etablie.denomination.valeur.toLowerCase() !== fiche.denomination.toLowerCase() ? etablie.denomination : null;

  return (
    <>
      <RetourListe page="/cabinet/societes" label="Sociétés" />
      <div className={styles.tete}>
        <div>
          <Etiquette>Société</Etiquette>
          <h1>{fiche.denomination}</h1>
          {nomRetenu ? (
            <p>
              Nommée « {nomRetenu.valeur} » dans le dossier ({nomRetenu.source.toLowerCase()}).
            </p>
          ) : null}
        </div>
      </div>
      {doublon ? (
        <Doublon
          genre="societe"
          fiche={{ id, nom: fiche.denomination }}
          autre={{ id: doublon.id, nom: doublon.denomination, detail: [doublon.siren && formatSiren(doublon.siren), doublon.clients].filter(Boolean).join(", ") || null }}
          raison="Même nom."
        />
      ) : null}
      <Onglets
        onglets={[
          { bloc: "informations", label: "Informations" },
          { bloc: "clients", label: "Clients", nombre: clients.length },
          { bloc: "formalites", label: "Formalités", nombre: formalites.total },
          ...(documents.total > 0 ? [{ bloc: "documents", label: "Documents", nombre: documents.total } as const] : []),
          ...(formalites.total > 0 ? [{ bloc: "historique", label: "Historique" } as const] : []),
        ]}
      >
      <div className={styles.corps}>
        <div>
          <section data-bloc="formalites">
            <h2>Formalités</h2>
            {formalites.total === 0 ? <p className="doux">Aucune formalité pour cette société.</p> : <FormalitesFiche lignes={formalites.lignes} />}
          </section>
          {documents.total > 0 ? (
            <section data-bloc="documents">
              <h2>Documents</h2>
              <LignesDocuments lignes={documents.lignes} interne />
              {documents.total > DOCUMENTS ? (
                <Link href={adresse("/cabinet/documents", { societe: id })} className="lien">
                  Voir les {documents.total} documents
                </Link>
              ) : null}
            </section>
          ) : null}
          {formalites.total > 0 ? <Historique {...historique} page={`/cabinet/societes/${id}` as Route} avance={Boolean(avant)} nommer={formalites.total > 1} /> : null}
        </div>
        <aside>
          <section data-bloc="informations">
            <div className={styles.titre}>
              <h2>Identité</h2>
              <Link href={`/cabinet/societes/${id}/modifier`} className="lien">
                Modifier
              </Link>
            </div>
            {identite.length === 0 ? <p className="doux">Rien de connu pour l&apos;instant.</p> : null}
            <dl className={styles.identite}>
              {identite.map(([label, { valeur, source }]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {valeur}
                    <small>{source}</small>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <Personnes societeId={id} personnes={clients} />
          <Echeances societeId={id} echeances={echeances} proposee={proposee} aujourdhui={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })} />
          <Notes cible={cible} notes={notes} />
          {formalites.total === 0 ? <SupprimerFiche genre="societe" id={id} /> : null}
        </aside>
      </div>
      </Onglets>
    </>
  );
}
