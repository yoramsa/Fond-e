import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccesDocuments } from "@/components/cabinet/acces";
import { Doublon } from "@/components/cabinet/doublon";
import { Echeances } from "@/components/cabinet/echeances";
import styles from "@/components/cabinet/fiche.module.css";
import { Identite, type Trait } from "@/components/cabinet/identite";
import { FormalitesFiche } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import { Personnes } from "@/components/cabinet/personnes";
import { SupprimerFiche } from "@/components/cabinet/supprimer";
import { RetourListe } from "@/components/espace/zones";
import Link from "@/components/ui/lien";
import type { Trait as TraitEtabli } from "@/lib/engine/classement";
import { isUuid } from "@/lib/engine/documents";
import { formatSiren } from "@/lib/format";
import { clientsDeSociete, doublonsSociete, identiteEtablie, lireEcheances, lireNotes, lireSociete } from "@/lib/repertoire";
import { cabinetAJour, lireFile } from "@/lib/suivi";

export const metadata: Metadata = { title: "Société" };
const FORMALITES = 20;
const PREMIER_EXERCICE = "Fin du premier exercice";

/** Quelle société, où en sont ses formalités, qui la porte, ses échéances et notes. Le détail est dans chaque formalité. */
export default async function SocietePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const personne = await cabinetAJour();
  const cible = { genre: "societe", id } as const;
  const [fiche, etablie, clients, formalites, notes, echeances, doublons] = await Promise.all([
    lireSociete(personne, id),
    identiteEtablie(personne, id),
    clientsDeSociete(personne, id),
    lireFile(personne, { cabinet: personne.cabinetId, societe: id, page: 1, taille: FORMALITES }, "cabinet"),
    lireNotes(personne.supabase, cible),
    lireEcheances(personne, id),
    doublonsSociete(personne, id),
  ]);
  if (!fiche) notFound();
  const doublon = doublons[0];

  // Ce que le cabinet a noté lui-même fait foi : une adresse change après la création. Une différence avec le dossier est dite.
  const trait = (label: string, dossier: TraitEtabli | undefined, saisie: string | null, ecrire = (valeur: string) => valeur): Trait[] => {
    if (!saisie) return dossier ? [{ label, valeur: ecrire(dossier.valeur), source: dossier.source }] : [];
    const pareil = (texte: string) => texte.toLowerCase().replace(/[\s.,€]/g, "");
    const autre = dossier && pareil(dossier.valeur) !== pareil(saisie);
    return [{ label, valeur: ecrire(saisie), source: dossier && !autre ? dossier.source : "Noté par votre cabinet", ...(autre ? { ecart: `${dossier.source} : ${ecrire(dossier.valeur)}` } : {}) }];
  };
  const essentiel = [
    ...trait("Forme", etablie.forme, fiche.forme),
    ...trait("SIREN", etablie.siren, fiche.siren, formatSiren),
    ...trait("Siège", etablie.siege, fiche.siege),
    ...trait("Président", etablie.president, null),
  ];
  const complement = [...trait("Capital", etablie.capital, fiche.capital), ...trait(PREMIER_EXERCICE, etablie.cloture, null)];
  const [jour, mois, annee] = etablie.cloture?.valeur.split("/") ?? [];
  const cloture = annee ? `${annee}-${mois}-${jour}` : null;
  const proposee = cloture && /^\d{4}-\d{2}-\d{2}$/.test(cloture) && !echeances.some(({ le }) => le === cloture) ? { libelle: PREMIER_EXERCICE, le: cloture, source: etablie.cloture!.source } : null;
  const nomRetenu = etablie.denomination && etablie.denomination.valeur.toLowerCase() !== fiche.denomination.toLowerCase() ? etablie.denomination : null;

  return (
    <>
      <RetourListe page="/cabinet/societes" label="Sociétés" />
      <div className={styles.tete}>
        <div>
          <h1>{fiche.denomination}</h1>
          {nomRetenu ? (
            <p>
              Nommée « {nomRetenu.valeur} » dans le dossier ({nomRetenu.source.toLowerCase()}).
            </p>
          ) : null}
        </div>
      </div>
      <Identite essentiel={essentiel} complement={complement}>
        <Link href={`/cabinet/societes/${id}/modifier`} className="lien">
          {essentiel.length > 0 ? "Modifier" : "Compléter la fiche"}
        </Link>
      </Identite>
      {doublon ? (
        <Doublon
          genre="societe"
          fiche={{ id, nom: fiche.denomination }}
          autre={{ id: doublon.id, nom: doublon.denomination, detail: [doublon.siren && formatSiren(doublon.siren), doublon.clients].filter(Boolean).join(", ") || null }}
          raison="Même nom."
        />
      ) : null}
      <div className={styles.corps}>
        <div>
          <section>
            <h2>Formalités</h2>
            <FormalitesFiche {...formalites} recherche={fiche.denomination} />
          </section>
          <Personnes societeId={id} personnes={clients} />
        </div>
        <aside>
          <Echeances societeId={id} echeances={echeances} proposee={proposee} aujourdhui={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })} />
          <Notes cible={cible} notes={notes} />
          {formalites.total > 0 ? <AccesDocuments societe={id} /> : <SupprimerFiche genre="societe" id={id} />}
        </aside>
      </div>
    </>
  );
}
