import { notFound } from "next/navigation";
import styles from "@/components/dossier/fiche.module.css";
import { InfosDossier, type FicheConfiee } from "@/components/dossier/infos";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { Informations, type InformationAffichee } from "@/components/equipe/informations";
import { avec } from "@/lib/auth/guards";
import { dossierEquipe, type DossierEvalue } from "@/lib/dossiers";
import { suivreElements } from "@/lib/engine/demandes";
import { cibleReponseLue } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { dejaLue } from "@/lib/engine/informations";
import { createClient } from "@/lib/supabase/server";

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
    // Celles que l'équipe remplit en préparant les statuts se voient et se corrigent sur leur page.
    ...(formalite(dossier.formality_type)?.informations ?? []).filter(({ qui }) => qui !== "equipe").map(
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

export default async function InformationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [[charge], fiche] = await avec(
    dossierEquipe(id),
    (async () => supabase.rpc("fiche_confiee", { p_dossier_id: id }).maybeSingle<FicheConfiee>())()
  );
  if (!charge) notFound();
  const decider = charge.suivi.action === "decider";
  const pieces = <PiecesAttendues evaluation={charge.evaluation} dossierId={id} />;
  return (
    <div className={styles.page}>
      {decider ? pieces : null}
      <Informations dossierId={id} informations={lireInformations(charge)} />
      {decider ? null : pieces}
      <InfosDossier dossier={charge.dossier} cabinet={charge.dossier.cabinet?.name ?? null} fiche={fiche.data} />
    </div>
  );
}
