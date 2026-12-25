import Link from "next/link";
import { notFound } from "next/navigation";
import { badge } from "@/components/dossier/badge";
import { Comparaisons } from "@/components/dossier/controles";
import { DocumentList } from "@/components/dossier/document-list";
import { DossierInfos } from "@/components/dossier/dossier-infos";
import { Etapes } from "@/components/dossier/etapes";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import styles from "@/components/dossier/dossier.module.css";
import { Affecter } from "@/components/equipe/affecter";
import { Composeur } from "@/components/equipe/composeur";
import { DemandesEnCours, type DemandeAffichee } from "@/components/equipe/demandes-en-cours";
import { Informations, type InformationAffichee } from "@/components/equipe/informations";
import { ProchaineAction } from "@/components/equipe/prochaine-action";
import { LienDuClient } from "@/components/equipe/lien-client";
import { DepotMembre } from "@/components/upload/upload-widget";
import { requireEquipe } from "@/lib/auth/guards";
import { chargerDossier, type DossierEvalue } from "@/lib/dossiers";
import { etapeActuelle, lienActif, proposerDemande, suivreElements } from "@/lib/engine/demandes";
import { cibleReponseLue } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { dejaLue } from "@/lib/engine/informations";

function lireInformations({ dossier, evaluation }: DossierEvalue): InformationAffichee[] {
  const reponse = (code: string) => dossier.informations.find((information) => information.code === code) ?? null;
  const lues = new Map(dossier.verifications.map(({ cible, empreinte }) => [cible, empreinte]));
  const libres = suivreElements(dossier, evaluation).filter(({ genre }) => genre === "question");
  return [
    ...libres.map(({ code, libelle }): InformationAffichee => {
      const donnee = reponse(code);
      const cible = cibleReponseLue(code);
      const aLire = donnee !== null && donnee.origine !== "equipe" && lues.get(cible) !== donnee.updated_at;
      return {
        code, question: libelle, type: "texte_long", facultative: false, reponse: donnee, lue: null,
        aLire: aLire ? { cible } : null,
      };
    }),
    ...(formalite(dossier.formality_type)?.informations ?? []).map(
      (definition): InformationAffichee => ({
        code: definition.code,
        question: definition.question,
        type: definition.type,
        choix: definition.choix,
        facultative: definition.facultative === true,
        reponse: reponse(definition.code),
        lue: dejaLue(definition, evaluation.faits),
        aLire: null,
      })
    ),
  ];
}

function lireDemandes({ dossier, evaluation }: DossierEvalue): DemandeAffichee[] {
  const refuse = (code: string) => evaluation.attentes.some((a) => a.code === code && a.statut === "a_remplacer");
  const suivis = suivreElements(dossier, evaluation).map(({ id, libelle, code, genre, etat }) => ({
    id, libelle, etat: genre === "document" && etat === "recu" && refuse(code) ? ("a_remplacer" as const) : etat,
  }));
  return dossier.demandes
    .filter(({ annulee_le }) => !annulee_le)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ id, destinataire, created_at, demande_elements }) => ({
      id, destinataire, created_at,
      // Un élément redemandé depuis n'est suivi que dans la demande la plus récente.
      elements: suivis.filter((suivi) => demande_elements.some((element) => element.id === suivi.id)),
    }))
    .filter(({ elements }) => elements.length > 0);
}

export default async function DossierEquipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;
  const [cabinet, membres] = await Promise.all([
    supabase.from("cabinets").select("name").eq("id", dossier.cabinet_id).maybeSingle(),
    supabase.from("equipe_legalgo").select("user_id, nom").eq("actif", true).order("nom"),
  ]);
  const etape = etapeActuelle(dossier, evaluation);
  const urgence = suivi.priorite === 1 ? badge.danger : suivi.attendu === "equipe" ? badge.attention : badge.neutre;
  // En haut quand il y a quelque chose à trancher, plus bas quand tout concorde.
  const incoherent = evaluation.comparaisons.some(({ statut, leve }) => statut !== "conforme" && !leve);
  const comparaisons = <Comparaisons comparaisons={evaluation.comparaisons} edition={{ dossierId: id }} />;

  return (
    <div>
      <Link href="/equipe" className={styles.back}>
        ← Dossiers
      </Link>
      <div className={styles.header}>
        <div className={styles.retrecit}>
          <div className={styles.ref}>
            {dossier.ref} · {cabinet.data?.name}
          </div>
          <h1 className={styles.client}>{dossier.client_full_name}</h1>
        </div>
        <span className={`${badge.badge} ${urgence}`}>{suivi.libelle}</span>
      </div>
      <Etapes formalityType={dossier.formality_type} etape={etape} />
      <SuiviLecture actif={evaluation.state.code === "lecture_en_cours"} />
      <ReprendreLectures
        documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((document) => document.id)}
      />

      <ProchaineAction charge={charge} />

      <div className={styles.grid}>
        <div className={styles.column}>
          {incoherent ? comparaisons : null}
          <Composeur
            dossierId={id}
            etape={etape.label}
            proposes={proposerDemande(dossier, evaluation)}
            contactAutorise={dossier.contact_autorise === true}
          />
          <DemandesEnCours demandes={lireDemandes(charge)} />
          <div id="documents" className={styles.card}>
            <h2 className={styles.cardTitle}>Documents reçus ({dossier.documents.length})</h2>
            <DocumentList dossier={dossier} documents={evaluation.documents} edition />
            <h2 className={styles.cardTitle}>Ajouter des documents</h2>
            <DepotMembre cabinetId={dossier.cabinet_id} dossierId={id} />
          </div>
          {incoherent ? null : comparaisons}
          <Informations dossierId={id} informations={lireInformations(charge)} />
          <PiecesAttendues evaluation={evaluation} dossierId={id} />
        </div>
        <div className={styles.column}>
          <LienDuClient
            dossierId={id}
            contactAutorise={dossier.contact_autorise}
            lien={lienActif(dossier)}
            attendu={suivreElements(dossier, evaluation).some(
              ({ destinataire, etat }) => destinataire === "client" && etat === "attendu"
            )}
          />
          <DossierInfos dossier={dossier} cabinetName={cabinet.data?.name}>
            <div className={styles.responsable}>
              <span>Responsable</span>
              <Affecter
                sujet="dossier"
                id={id}
                valeur={dossier.responsable}
                membres={membres.data ?? []}
                label="Responsable du dossier"
              />
            </div>
          </DossierInfos>
        </div>
      </div>
    </div>
  );
}
