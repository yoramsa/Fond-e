import Link from "next/link";
import { notFound } from "next/navigation";
import { badge } from "@/components/dossier/badge";
import { Telecharger } from "@/components/dossier/document-actions";
import { DossierInfos } from "@/components/dossier/dossier-infos";
import { Etapes } from "@/components/dossier/etapes";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import styles from "@/components/dossier/dossier.module.css";
import { DepotMembre } from "@/components/upload/upload-widget";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { afficherElements, etapeActuelle, suivreElements } from "@/lib/engine/demandes";
import { formatDate } from "@/lib/format";
import { situation } from "../../situation";
import { ContactClient } from "./contact";
import { ReponsesCabinet } from "./reponses";

const PAR = { cabinet: "par vous", equipe: "par Légalgo", client: "par votre client" } as const;

/**
 * Le cabinet suit et n'intervient que si on le lui demande. Les doutes et les
 * contradictions sont traités par l'équipe Légalgo et ne s'affichent pas ici.
 */
export default async function DossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;
  const { data: cabinet } = await supabase.from("cabinets").select("interlocuteur").eq("id", cabinetId).single();
  const { data: interlocuteur } = cabinet?.interlocuteur
    ? await supabase.from("equipe_legalgo").select("nom").eq("user_id", cabinet.interlocuteur).maybeSingle()
    : { data: null };

  const { label, detail, style } = situation(suivi);
  const demandes = suivreElements(dossier, evaluation).filter(({ destinataire }) => destinataire === "cabinet");
  const enCours = demandes.some(({ etat }) => etat !== "accepte");
  const message = dossier.demandes
    .filter((demande) => demande.destinataire === "cabinet" && !demande.annulee_le && demande.message)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.message;

  return (
    <div>
      <Link href="/cabinet" className={styles.back}>
        ← Vos formalités
      </Link>
      <div className={styles.header}>
        <div className={styles.retrecit}>
          <div className={styles.ref}>{dossier.ref}</div>
          <h1 className={styles.client}>{dossier.client_full_name}</h1>
          <p className={styles.stateDescription}>{detail}</p>
        </div>
        <span className={`${badge.badge} ${style}`}>{label}</span>
      </div>
      <Etapes formalityType={dossier.formality_type} etape={etapeActuelle(dossier, evaluation)} />
      <SuiviLecture actif={evaluation.state.code === "lecture_en_cours"} />
      <ReprendreLectures documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((d) => d.id)} />

      <div className={styles.grid}>
        <div className={styles.column}>
          {dossier.demandes.length === 0 ? (
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Et maintenant ?</h2>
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
          {enCours ? (
            <section aria-label="À vous" className={styles.column}>
              {message ? <p className={styles.message}>{message}</p> : null}
              <ReponsesCabinet
                cabinetId={cabinetId}
                dossierId={id}
                elements={afficherElements(dossier.formality_type, demandes)}
              />
            </section>
          ) : null}
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Documents ({dossier.documents.length})</h2>
            {evaluation.documents.length === 0 ? (
              <p className={styles.docEmpty}>Aucun document pour l&apos;instant.</p>
            ) : (
              <ul className={styles.docList}>
                {evaluation.documents.map((document) => {
                  const fichier = dossier.documents.find((item) => item.id === document.id)!;
                  return (
                    <li key={document.id} className={`${styles.docRow} ${styles.docHead}`}>
                      <div className={styles.retrecit}>
                        <a href={`/fichiers/${document.id}`} target="_blank" rel="noreferrer" className={styles.docLink}>
                          {document.nom}
                        </a>
                        <div className={styles.docMeta}>
                          {document.pieces.length > 0 ? `${document.pieces.map((p) => p.label).join(", ")} · ` : ""}
                          Déposé {PAR[fichier.origine]} le {formatDate(fichier.created_at)}
                        </div>
                      </div>
                      <Telecharger documentId={document.id} nom={document.nom} />
                    </li>
                  );
                })}
              </ul>
            )}
            <h2 className={styles.cardTitle}>Ajouter des documents</h2>
            <DepotMembre cabinetId={cabinetId} dossierId={id} />
          </section>
        </div>
        <div className={styles.column}>
          <ContactClient dossierId={id} autorise={dossier.contact_autorise} />
          <DossierInfos dossier={dossier}>
            <p className={styles.responsable}>
              <span>Votre interlocuteur</span>
              <strong>{interlocuteur?.nom ?? "L'équipe Légalgo"}</strong>
            </p>
          </DossierInfos>
        </div>
      </div>
    </div>
  );
}
