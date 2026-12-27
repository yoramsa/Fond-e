import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { notFound } from "next/navigation";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import { titreCourt } from "@/components/demande/titres";
import { Avatar } from "@/components/ui/avatar";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import type { NomIcone } from "@/components/ui/noms";
import { Route } from "@/components/ui/route";
import { DepotMembre } from "@/components/upload/upload-widget";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { etapeActuelle, suivreElements } from "@/lib/engine/demandes";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { SIGNATURE_ATTENDUE } from "@/lib/engine/statuts/preparer";
import { formaliteLabel } from "@/lib/engine/formalites";
import { formatDate, insecable, jourRelatif, pluriel, prenomDe } from "@/lib/format";
import { livraison } from "@/lib/livraison";
import { situation } from "../../../situation";
import { ContactClient } from "./contact";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Suivi de la formalité" };

const PAR = { cabinet: "par vous", equipe: "par Légalgo", client: "par votre client" } as const;
const ICONE: Record<string, NomIcone> = { piece_identite: "identification-card", justificatif_domicile: "house-simple", justificatif_siege: "house-simple" };

/**
 * Le cabinet suit et n'intervient que si on le lui demande. Les doutes et les
 * contradictions sont traités par l'équipe Légalgo et ne s'affichent pas ici.
 */
export default async function SuiviPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;
  const { data: cabinet } = await supabase.from("cabinets").select("interlocuteur").eq("id", cabinetId).single();
  const { data: interlocuteur } = cabinet?.interlocuteur
    ? await supabase.from("equipe_legalgo").select("nom").eq("user_id", cabinet.interlocuteur).maybeSingle()
    : { data: null };

  const { ton, label, titre, detail } = situation(suivi);
  const remis = ton === "termine" ? livraison(evaluation) : null;
  const signature = suivi.libelle === SIGNATURE_ATTENDUE;
  const etape = etapeActuelle(dossier, evaluation);
  const rang = rangEtape(dossier.formality_type, etape.label);
  const lecture = evaluation.state.code === "lecture_en_cours";
  const elements = suivreElements(dossier, evaluation);
  const chezClient = elements.filter(({ destinataire, etat }) => destinataire === "client" && etat === "attendu");
  const client = dossier.client_full_name;
  const demandeLe =
    dossier.demandes
      .filter(({ destinataire, annulee_le }) => destinataire === "client" && !annulee_le)
      .map(({ created_at }) => created_at)
      .sort()
      .at(-1) ?? dossier.created_at;
  const formalite = formaliteLabel(dossier.formality_type);

  // Seulement ce qui a eu lieu, à sa vraie date.
  const recues = dossier.informations.filter(({ origine }) => origine === "client").map(({ updated_at }) => updated_at).sort().at(-1);
  const faits: { icone: NomIcone; texte: string; date: string }[] = [
    { icone: "folder" as const, texte: "Formalité confiée à Légalgo", date: dossier.created_at },
    ...evaluation.documents
      .filter(({ pieces, ecarte }) => pieces.length > 0 && !ecarte)
      .map((document) => ({
        icone: ICONE[document.pieces[0]!.type] ?? ("file-text" as const),
        texte: `${document.pieces.map((piece) => piece.label).join(", ")} : document reçu et lu`,
        date: dossier.documents.find((fichier) => fichier.id === document.id)!.created_at,
      })),
    ...(recues ? [{ icone: "chat-centered-text" as const, texte: `Réponses de ${prenomDe(client)} reçues`, date: recues }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <>
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <ReprendreLectures documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((d) => d.id)} />
      <section className={styles.tete}>
        <Link href="/cabinet/formalites" className={styles.retour}>
          <Icone nom="arrow-left" />
          <span className="coupe">
            {nomDossier(dossier)}, {formalite.charAt(0).toLowerCase()}
            {formalite.slice(1)}
          </span>
        </Link>
        <div key={ton} className="entre">
          <h1>{insecable(remis ? `La société ${nomDossier(dossier)} est créée` : titre)}</h1>
          <p>
            {signature
              ? "Les statuts lui ont été envoyés pour signature."
              : remis
                ? `${remis.siren ? `Elle est immatriculée sous le numéro ${remis.siren}. ` : ""}Vos documents sont prêts.`
                : detail}
          </p>
          {remis ? (
            <div className={styles.remis}>
              {remis.fichiers.map(({ id: fichier, label }, i) => (
                <a key={fichier} href={`/fichiers/${fichier}?telecharger`} className={`btn ${i === 0 ? "btna" : "btn2"}`}>
                  <Icone nom="download-simple" />
                  Télécharger {label}
                </a>
              ))}
            </div>
          ) : null}
          {ton === "vous" ? (
            <Link href={`/cabinet/dossiers/${id}/repondre`} className="btn btna">
              Répondre maintenant
              <Icone nom="arrow-right" />
            </Link>
          ) : null}
        </div>
        <Route rang={rang} terminee={etape.terminee} clair />
      </section>

      <div className={styles.corps}>
        <div>
          <section>
            <h2>En ce moment</h2>
            <div className={styles.moment} role="status">
              <span className={lecture ? styles.lit : undefined}>
                <Icone nom={lecture ? "waveform" : ton === "client" ? "hourglass" : ton === "termine" ? "seal-check" : ton === "vous" ? "chat-centered-text" : "gear-six"} />
              </span>
              <div>
                <h3>{lecture ? "Légalgo lit les documents" : signature ? "Les statuts sont à la signature" : ton === "client" ? `${client} répond à la demande` : label}</h3>
                {signature ? (
                  <p>Légalgo attend la version signée, puis reprend la suite.</p>
                ) : ton === "client" ? (
                  <p>
                    {chezClient.slice(0, 3).map(titreCourt).join(", ")}
                    {chezClient.length > 3 ? ` et ${pluriel(chezClient.length - 3, "autre", "autres")}` : ""}. Demande faite le {formatDate(demandeLe)}.
                  </p>
                ) : lecture ? (
                  <p>Cette page se met à jour toute seule.</p>
                ) : ton === "termine" ? (
                  <p>Tout ce que Légalgo suit dans cette formalité est fait.</p>
                ) : (
                  <p>
                    Étape {rang} sur {ETAPES.length}, {etape.label.toLowerCase()}.
                  </p>
                )}
              </div>
            </div>
            {dossier.demandes.length === 0 && ton === "legalgo" ? (
              <ol className={styles.suite}>
                <li>Légalgo vérifie ce que vous avez déposé et prépare la liste de ce qui manque.</li>
                <li>
                  {dossier.contact_autorise
                    ? "Légalgo demande directement à votre client ce que lui seul possède."
                    : "Légalgo vous adresse la liste ici : vous voyez avec votre client."}
                </li>
                <li>Si une réponse doit venir de vous, la question s&apos;affiche ici.</li>
              </ol>
            ) : null}
          </section>
          <section>
            <h2>Déjà fait</h2>
            <ul className={styles.fait}>
              {faits.map(({ icone, texte, date }, i) => (
                <li key={i}>
                  <Icone nom={icone} />
                  <span>{texte}</span>
                  <small>{jourRelatif(date)}</small>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className={styles.cote}>
          <section>
            <h3>Votre contact chez Légalgo</h3>
            <p className={styles.contact}>
              <Avatar nom={interlocuteur?.nom ?? "Équipe Légalgo"} />
              <b>{interlocuteur?.nom ?? "L'équipe Légalgo"}</b>
            </p>
          </section>
          <section id="documents">
            <h3>Documents</h3>
            <details className={styles.documents}>
              <summary>
                {evaluation.documents.length === 0
                  ? "Aucun document pour l'instant"
                  : `${pluriel(evaluation.documents.length, "document", "documents")} dans le dossier`}
                {evaluation.documents.length > 0 ? <Icone nom="caret-down" /> : null}
              </summary>
              <ul>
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
                      </a>
                      <a href={`/fichiers/${document.id}?telecharger`} aria-label={`Télécharger ${document.nom}`}>
                        <Icone nom="download-simple" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </details>
            <details className={styles.ajouter}>
              <summary className="lien">
                <Icone nom="plus" />
                Ajouter un document
              </summary>
              <DepotMembre cabinetId={cabinetId} dossierId={id} />
            </details>
          </section>
          <ContactClient dossierId={id} client={client} autorise={dossier.contact_autorise} />
          <section>
            <h3>Dossier</h3>
            <p className="doux">
              {dossier.ref}, confié le {formatDate(dossier.created_at)}
              <br />
              {client}, {dossier.client_email}
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
