import type { Metadata, Route as Adresse } from "next";
import Link from "@/components/ui/lien";
import { notFound } from "next/navigation";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import { enumerer, titreCourt } from "@/components/demande/titres";
import { Avatar } from "@/components/ui/avatar";
import { rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import { Historique } from "@/components/cabinet/historique";
import { EtatDuDocument } from "@/components/cabinet/lignes";
import { Notes } from "@/components/cabinet/notes";
import fiche from "@/components/cabinet/fiche.module.css";
import { Onglets } from "@/components/ui/onglets";
import { Route } from "@/components/ui/route";
import { Badge, Panneau } from "@/components/ui/signature";
import { DepotMembre } from "@/components/upload/upload-widget";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { classerDocuments, identiteSociete } from "@/lib/engine/classement";
import { etapeActuelle, suivreElements } from "@/lib/engine/demandes";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { SIGNATURE_ATTENDUE } from "@/lib/engine/statuts/preparer";
import { formaliteLabel } from "@/lib/engine/formalites";
import { formatDate, formatSiren, insecable, pluriel } from "@/lib/format";
import { livraison } from "@/lib/livraison";
import { lireHistorique, lireNotes } from "@/lib/repertoire";
import { situation } from "../../../situation";
import { ContactClient } from "./contact";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Suivi de la formalité" };

const PAR = { cabinet: "par vous", equipe: "par Légalgo", client: "par votre client" } as const;

/** Documents montrés dans la vue d'ensemble ; l'onglet les montre tous. */
const APERCU = 5;
const TRAITS = [
  ["denomination", "Nom"],
  ["forme", "Forme"],
  ["siren", "SIREN"],
  ["siege", "Siège"],
  ["capital", "Capital"],
  ["president", "Président"],
  ["cloture", "Fin du premier exercice"],
] as const;

/**
 * Le cabinet suit et n'intervient que si on le lui demande. Les doutes et les
 * contradictions sont traités par l'équipe Légalgo et ne s'affichent pas ici.
 */
export default async function SuiviPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ avant?: string }> }) {
  const { id } = await params;
  const { avant } = await searchParams;
  const personne = await requireCabinetMember();
  const { supabase, cabinetId } = personne;
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;
  const { data: cabinet } = await supabase.from("cabinets").select("interlocuteur").eq("id", cabinetId).single();
  const { data: interlocuteur } = cabinet?.interlocuteur
    ? await supabase.from("equipe_legalgo").select("nom").eq("user_id", cabinet.interlocuteur).maybeSingle()
    : { data: null };

  const { ton, label, titre, detail, motif } = situation(suivi);
  const remis = ton === "termine" ? livraison(evaluation) : null;
  const signature = suivi.libelle === SIGNATURE_ATTENDUE;
  const etape = etapeActuelle(dossier, evaluation);
  const rang = rangEtape(dossier.formality_type, etape.label);
  const lecture = evaluation.state.code === "lecture_en_cours";
  const elements = suivreElements(dossier, evaluation);
  const aVous = elements.filter(({ destinataire, etat }) => destinataire === "cabinet" && etat === "attendu");
  const chezClient = elements.filter(({ destinataire, etat }) => destinataire === "client" && etat === "attendu");
  const client = dossier.client_full_name;
  const demandeLe =
    dossier.demandes
      .filter(({ destinataire, annulee_le }) => destinataire === "client" && !annulee_le)
      .map(({ created_at }) => created_at)
      .sort()
      .at(-1) ?? dossier.created_at;

  const cible = { genre: "dossier", id } as const;
  const [historique, notes, { data: fiches }] = await Promise.all([
    lireHistorique(personne, cible, avant),
    lireNotes(personne, cible),
    supabase.from("dossiers").select("client_id, societe:societes(id, denomination)").eq("id", id).maybeSingle<{ client_id: string | null; societe: { id: string; denomination: string } | null }>(),
  ]);
  const etats = classerDocuments(dossier.formality_type, evaluation);

  const identite = identiteSociete(dossier, evaluation);
  const contact = interlocuteur?.nom ?? "L'équipe Légalgo";

  return (
    <div className={styles.page}>
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <ReprendreLectures documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((d) => d.id)} />
      <Link href="/cabinet/formalites" className={styles.retour}>
        <Icone nom="arrow-left" />
        Formalités
      </Link>
      <div className={fiche.tete}>
        <div>
          <h1>{nomDossier(dossier)}</h1>
          <p>
            {formaliteLabel(dossier.formality_type)}, {dossier.ref}
          </p>
        </div>
        <Badge ton={ton}>{label}</Badge>
      </div>

      <div className={styles.appel}>
        <Panneau
          key={ton}
          nom="En ce moment"
          etiquette="En ce moment"
          calme={ton !== "vous" && !remis}
          large
          titre={insecable(remis ? `La société ${nomDossier(dossier)} est créée` : lecture ? "Légalgo lit les documents. Vous n'avez rien à faire." : signature ? "Les statuts sont à la signature" : titre)}
          gestes={
            ton === "vous" ? (
              <Link href={`/cabinet/dossiers/${id}/repondre`} className="btn btna">
                Répondre maintenant
                <Icone nom="arrow-right" />
              </Link>
            ) : remis ? (
              remis.fichiers.map(({ id: fichier, label: nom }, i) => (
                <a key={fichier} href={`/fichiers/${fichier}?telecharger`} className={`btn ${i === 0 ? "btna" : "btn2"}`}>
                  <Icone nom="download-simple" />
                  Télécharger {nom}
                </a>
              ))
            ) : null
          }
        >
          <div role="status">
            {remis ? (
              <p>{remis.siren ? `Elle est immatriculée sous le numéro ${remis.siren}. ` : ""}Vos documents sont prêts. Il reste la livraison et la facturation.</p>
            ) : ton === "vous" ? (
              <>
                <p>
                  {enumerer(aVous.slice(0, 3))}
                  {aVous.length > 3 ? ` et ${pluriel(aVous.length - 3, "autre", "autres")}` : ""}.
                </p>
                <p>{detail}</p>
              </>
            ) : signature ? (
              <p>{client} a reçu les statuts. Légalgo attend la version signée, puis reprend la suite.</p>
            ) : ton === "client" ? (
              <p>
                {client} doit encore donner : {enumerer(chezClient.slice(0, 3), true)}
                {chezClient.length > 3 ? ` et ${pluriel(chezClient.length - 3, "autre", "autres")}` : ""}. Demande faite le {formatDate(demandeLe)}.
              </p>
            ) : lecture ? (
              <p>Cette page se met à jour toute seule.</p>
            ) : ton === "termine" ? (
              <p>{detail}</p>
            ) : (
              <p>
                {detail}
                {motif ? ` En cours : ${motif.charAt(0).toLowerCase()}${motif.slice(1)}.` : ""}
              </p>
            )}
          </div>
        </Panneau>
      </div>

      <section className={styles.parcours} aria-label="Avancement">
        <Route rang={rang} />
      </section>

      <Onglets
        onglets={[
          { bloc: "documents", label: "Documents", nombre: evaluation.documents.length },
          ...(elements.length > 0 ? [{ bloc: "demandes", label: "Demandes", nombre: elements.length } as const] : []),
          { bloc: "informations", label: "Informations" },
          { bloc: "historique", label: "Historique" },
        ]}
      >
        <div className={fiche.corps}>
          <div>
            {dossier.demandes.length === 0 && ton === "legalgo" ? (
              <section data-ensemble>
                <h2>La suite</h2>
                <ol className={styles.suite}>
                  <li>Légalgo vérifie ce que vous avez déposé et prépare la liste de ce qui manque.</li>
                  <li>
                    {dossier.contact_autorise
                      ? "Légalgo demande directement à votre client ce que lui seul possède."
                      : "Légalgo vous adresse la liste ici : vous voyez avec votre client."}
                  </li>
                  <li>Si une réponse doit venir de vous, la question s&apos;affiche ici.</li>
                </ol>
              </section>
            ) : null}
            {elements.length > 0 ? (
              <section data-bloc="demandes" data-reserve>
                <h2>Demandes</h2>
                <ul className={fiche.liens}>
                  {elements.map((element) => (
                    <li key={element.id}>
                      <span>
                        <b>{titreCourt(element)}</b>
                        <small>{element.destinataire === "cabinet" ? "Demandé à votre cabinet" : `Demandé à ${client}`}</small>
                      </span>
                      {element.etat === "attendu" ? (
                        <Badge ton={element.destinataire === "cabinet" ? "vous" : "client"}>{element.destinataire === "cabinet" ? "À vous" : "Attendu"}</Badge>
                      ) : (
                        <Badge ton={element.etat === "accepte" ? "termine" : "neutre"}>{element.etat === "accepte" ? "Accepté" : "Reçu, en vérification"}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <Historique {...historique} page={`/cabinet/dossiers/${id}` as Adresse} avance={Boolean(avant)} />
          </div>

          <aside>
            <section data-ensemble>
              <h2>Votre contact</h2>
              <p className={styles.contact}>
                <Avatar nom={interlocuteur?.nom ?? "Équipe Légalgo"} />
                <span>
                  <b>{contact}</b>
                  {interlocuteur ? <small>Équipe Légalgo</small> : null}
                </span>
              </p>
            </section>
            <section id="documents" data-bloc="documents">
              <h2>Documents</h2>
              <p className="doux">
                {evaluation.documents.length === 0 ? "Aucun document pour l'instant" : `${pluriel(evaluation.documents.length, "document", "documents")} dans le dossier`}
              </p>
              <ul className={styles.documents}>
                {evaluation.documents.map((document) => {
                  const fichier = dossier.documents.find((item) => item.id === document.id)!;
                  return (
                    <li key={document.id} className={styles.docRow}>
                      <a href={`/fichiers/${document.id}`} target="_blank" rel="noreferrer">
                        <b>{document.nom}</b>
                        <small>
                          {document.pieces.length > 0 ? `${document.pieces.map((p) => p.label).join(", ")}, ` : ""}
                          déposé {PAR[fichier.origine]} le {formatDate(fichier.created_at)}
                        </small>
                        <EtatDuDocument etat={etats[document.id]!.etat} />
                      </a>
                      <a href={`/fichiers/${document.id}?telecharger`} aria-label={`Télécharger ${document.nom}`}>
                        <Icone nom="download-simple" />
                      </a>
                    </li>
                  );
                })}
              </ul>
              {evaluation.documents.length > APERCU ? (
                <a href="#documents" className="lien" data-ensemble>
                  Voir les {evaluation.documents.length} documents
                </a>
              ) : null}
              <details className={styles.ajouter}>
                <summary className="lien">
                  <Icone nom="plus" />
                  Ajouter un document
                </summary>
                <DepotMembre cabinetId={cabinetId} dossierId={id} />
              </details>
            </section>
            {Object.keys(identite).length > 0 ? (
              <section data-bloc="informations" data-reserve>
                <h2>La société</h2>
                <dl className={fiche.identite}>
                  {TRAITS.map(([cle, nom]) => {
                    const trait = identite[cle];
                    return trait ? (
                      <div key={cle}>
                        <dt>{nom}</dt>
                        <dd>
                          {cle === "siren" ? formatSiren(trait.valeur) : trait.valeur}
                          <small>{trait.source}</small>
                        </dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              </section>
            ) : null}
            <section data-bloc="informations">
              <h2>Dossier</h2>
              <dl className={fiche.identite}>
                <div>
                  <dt>Client</dt>
                  <dd>
                    {fiches?.client_id ? <Link href={`/cabinet/clients/${fiches.client_id}`}>{client}</Link> : client}
                    <small>{dossier.client_email}</small>
                  </dd>
                </div>
                {fiches?.societe ? (
                  <div>
                    <dt>Société</dt>
                    <dd>
                      <Link href={`/cabinet/societes/${fiches.societe.id}`}>{fiches.societe.denomination}</Link>
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt>Confié le</dt>
                  <dd>{formatDate(dossier.created_at)}</dd>
                </div>
              </dl>
            </section>
            <ContactClient dossierId={id} client={client} autorise={dossier.contact_autorise} />
            <Notes cible={cible} notes={notes} />
          </aside>
        </div>
      </Onglets>
    </div>
  );
}
