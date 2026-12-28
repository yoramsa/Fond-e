"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { requireEquipe, requirePlatformAdmin } from "@/lib/auth/guards";
import type { Route } from "next";
import { adresseDossier } from "@/lib/adresses";
import { lireReglagesCourrier, type ReglagesCourrier } from "@/lib/courriers";
import { chargerDossier } from "@/lib/dossiers";
import { planifierCorrection, sourcesComparees } from "@/lib/engine/correction";
import { lienActif, lireReponses, proposerDemande, type Destinataire } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import { CIBLE_HORS_SUJET, lireCible } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { champDefinition } from "@/lib/engine/pieces";
import { preparerStatuts } from "@/lib/engine/statuts/preparer";
import { signaturePossible } from "@/lib/engine/statuts/signature";
import { forme } from "@/lib/engine/valeurs";
import { pointsDuDossier } from "@/lib/points";

/* Actions de l'équipe Légalgo et de l'administration. La base revérifie chaque droit. */

const REESSAYER = "Modification non enregistrée. Réessayez.";
const DESTINATAIRES: readonly Destinataire[] = ["client", "cabinet"];

export type DemandeSaisie = {
  dossierId: string;
  /** Identifiants choisis par la page : la même demande ne peut pas être créée deux fois. */
  ids: Record<Destinataire, string>;
  message: string;
  elements: { code: string; destinataire: Destinataire }[];
  questions: { texte: string; destinataire: Destinataire }[];
};
/** `courrier` : hors « manuel », Légalgo écrit lui-même. `client` : comment le client trouve la demande ; `inchange` : elle est déjà dans le lien qu'il possède. */
export type DemandeFaite = {
  client: { lien: "nouveau"; jeton: string } | { lien: "inchange" | "echec" | "courriel" } | null;
  cabinet: number;
  courrier: ReglagesCourrier["mode"];
};
export type ResultatDemande = ({ success: true } & DemandeFaite) | { success: false; error: string };

/**
 * Une personne valide une demande préparée par le moteur. Les éléments sont relus ici
 * d'après l'état réel du dossier : la page ne donne que ses choix, jamais les textes.
 */
export async function creerDemandeAction(saisie: DemandeSaisie): Promise<ResultatDemande> {
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(saisie.dossierId));
  if (!charge || !DESTINATAIRES.every((d) => isUuid(String(saisie.ids?.[d])))) {
    return { success: false, error: "Demande invalide." };
  }
  const { dossier, evaluation } = charge;
  const proposes = proposerDemande(dossier, evaluation);
  const questions = saisie.questions.filter(({ texte }) => texte.trim());
  if (saisie.elements.length + questions.length === 0) {
    return { success: false, error: "Choisissez au moins un élément à demander." };
  }
  if (saisie.elements.some(({ code }) => !proposes.some((propose) => propose.code === code))) {
    return { success: false, error: "Le dossier a changé entre-temps. Relisez la demande avant de la valider." };
  }
  if (questions.some(({ texte }) => texte.trim().length > 300)) {
    return { success: false, error: "Une question ne peut pas dépasser 300 caractères." };
  }

  const nombre = { client: 0, cabinet: 0 };
  for (const destinataire of DESTINATAIRES) {
    const elements = [
      ...proposes
        .filter(({ code }) => saisie.elements.some((e) => e.code === code && e.destinataire === destinataire))
        .map(({ genre, code, libelle, aide, regle, provisoire }) => ({ genre, code, libelle, aide, regle, provisoire })),
      ...questions
        .filter((question) => question.destinataire === destinataire)
        .map(({ texte }) => ({ genre: "question", libelle: texte.trim(), provisoire: false })),
    ];
    if (elements.length === 0) continue;
    const { error } = await supabase.rpc("creer_demande", {
      p_id: saisie.ids[destinataire],
      p_dossier_id: dossier.id,
      p_destinataire: destinataire,
      p_message: saisie.message.slice(0, 1000),
      p_elements: elements,
    });
    if (error) {
      console.error("[demandes] création échouée", error);
      return { success: false, error: error.code === "P0001" ? error.message : "Demande non enregistrée. Réessayez." };
    }
    nombre[destinataire] = elements.length;
  }

  const { cabinet } = nombre;
  const { mode: courrier } = await lireReglagesCourrier(supabase);
  if (nombre.client === 0) return { success: true, cabinet, courrier, client: null };
  // Envois en service : la base a préparé l'e-mail et son lien avec la demande.
  if (courrier !== "manuel") return { success: true, cabinet, courrier, client: { lien: "courriel" } };
  // Le client a déjà un lien valable : il y trouvera cette demande.
  if (lienActif(dossier)) return { success: true, cabinet, courrier, client: { lien: "inchange" } };
  const lien = await creerLienAction(dossier.id);
  return { success: true, cabinet, courrier, client: "jeton" in lien ? { lien: "nouveau", jeton: lien.jeton } : { lien: "echec" } };
}

/** Demande au cabinet de relire les statuts dans son espace. `empreinte` : le texte que l'équipe a sous les yeux. */
export async function demanderRelectureAction(dossierId: string, demandeId: string, empreinte: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge || !isUuid(String(demandeId))) return { success: false, error: "Demande invalide." };
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.pret || projet.aValider !== empreinte) return { success: false, error: "Le dossier a changé entre-temps. Relisez les statuts." };
  const regle = formalite(charge.dossier.formality_type)?.informations.find(({ code }) => code === "statuts_valides")?.id;
  return enregistrer(
    await supabase.rpc("creer_demande", {
      p_id: demandeId,
      p_dossier_id: dossierId,
      p_destinataire: "cabinet",
      p_message: "",
      p_elements: [{ genre: "information", code: "statuts_valides", libelle: "Relire et valider les statuts", regle, provisoire: false }],
    })
  );
}

/** Note que l'équipe a envoyé les statuts à la signature. Légalgo n'envoie rien. `empreinte` : le texte téléchargé. */
export async function noterEnvoiAction(dossierId: string, empreinte: string, lieu: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge) return { success: false, error: "Dossier introuvable." };
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (projet.version !== "definitif" || projet.empreinte !== empreinte) {
    return { success: false, error: "Le texte a changé entre-temps. Téléchargez-le de nouveau avant de l'envoyer." };
  }
  const lues = lireReponses(charge.dossier.formality_type, { signature_lieu: lieu, signature_envoi: empreinte });
  if ("erreurs" in lues) return { success: false, error: "Dites où vous faites signer les statuts." };
  if (!signaturePossible(lieu, projet.signature)) return { success: false, error: "Remplissez d'abord la ville et la date de signature." };
  return enregistrer(await supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: lues.valeurs }));
}

export type ResultatCorrection = { success: true; suite: { href: Route; label: string }; refaire: boolean } | { success: false; error: string };

/**
 * Garde la valeur d'un côté et corrige partout où l'autre apparaît. Le plan est refait ici d'après l'état réel
 * du dossier. `empreinte` : les deux valeurs que la personne avait sous les yeux.
 */
export async function corrigerAction(dossierId: string, cible: string, empreinte: string, cote: number): Promise<ResultatCorrection> {
  const { supabase, user } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(dossierId));
  const affichee = charge?.evaluation.comparaisons.find((comparaison) => comparaison.cible === cible);
  const plan = charge && (cote === 0 || cote === 1) ? planifierCorrection(charge.dossier, charge.evaluation, cible, cote) : null;
  if (!charge || !affichee || affichee.empreinte !== empreinte || !plan) {
    return { success: false, error: "Le dossier a changé entre-temps. Revenez au dossier pour voir où il en est." };
  }
  const { dossier } = charge;
  const { valeur } = plan;
  const refuse = plan.lectures.find(({ cible: lecture }) => {
    const champ = lireCible(lecture).champ;
    return !champ || valeur.length > 300 || forme(champDefinition(champ).type, valeur) === null;
  });
  const lues = lireReponses(dossier.formality_type, Object.fromEntries(plan.reponses.map((code) => [code, valeur])));
  if (refuse || "erreurs" in lues) return { success: false, error: "Cette valeur ne peut pas être reprise telle quelle. Rien n'a été corrigé : corrigez à la main." };

  const verifier = (lignes: { document_id: string | null; cible: string; valeur?: string; empreinte?: string }[]) =>
    supabase.from("verifications").upsert(
      lignes.map((ligne) => ({ valeur: null, empreinte: null, ...ligne, cabinet_id: dossier.cabinet_id, dossier_id: dossier.id, created_by: user.id })),
      { onConflict: "dossier_id,document_id,cible" }
    );
  const echec = (error: unknown): ResultatCorrection => {
    console.error("[correction] non enregistrée", error);
    return { success: false, error: "La correction n'a pas pu être enregistrée en entier. Réessayez." };
  };

  // Les réponses d'abord : si la suite échoue, la comparaison existe encore et la correction se rejoue.
  if (plan.reponses.length > 0) {
    const { error } = await supabase.rpc("renseigner", { p_dossier_id: dossier.id, p_reponses: lues.valeurs });
    if (error) return echec(error);
  }
  const lignes = [
    ...plan.lectures.map((lecture) => ({ document_id: lecture.documentId, cible: lecture.cible, valeur })),
    ...plan.statuts.map((id) => ({ document_id: id, cible: CIBLE_HORS_SUJET })),
  ];
  if (lignes.length > 0) {
    const { error } = await verifier(lignes);
    if (error) return echec(error);
  }

  const lire = async () => (await chargerDossier(supabase, dossier.id))!;
  let apres = await lire();
  const ouvertes = () => apres.evaluation.comparaisons.filter(({ regle, statut, leve }) => regle.id === affichee.regle.id && statut !== "conforme" && !leve);
  // Une différence déjà acceptée le reste, même si la valeur d'en face vient de changer.
  const acceptees = ouvertes().filter((c) => sourcesComparees(c.cible).some((source) => plan.acceptees.includes(source)));
  if (acceptees.length > 0) {
    const { error } = await verifier(acceptees.map((c) => ({ document_id: null, cible: c.cible, empreinte: c.empreinte })));
    if (error) return echec(error);
    apres = await lire();
  }
  if (ouvertes().some((comparaison) => comparaison.cible === cible)) return echec("contradiction toujours présente");

  const refaire = plan.statuts.length > 0;
  const [point] = pointsDuDossier(apres);
  return {
    success: true,
    refaire,
    suite: point
      ? { href: point.href, label: "Voir le point suivant" }
      : refaire
        ? { href: adresseDossier(dossier.id, "/statuts"), label: "Refaire les statuts" }
        : { href: adresseDossier(dossier.id), label: "Revenir au dossier" },
  };
}

export async function annulerDemandeAction(id: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("annuler_demande", { p_id: id }));
}

/** Le lien n'est montré qu'une fois : la base n'en garde que l'empreinte. */
export async function creerLienAction(dossierId: string): Promise<{ jeton: string } | { error: string }> {
  const { supabase } = await requireEquipe();
  const { data, error } = await supabase.rpc("creer_lien_client", { p_dossier_id: dossierId });
  if (error) {
    console.error("[lien client] création échouée", error);
    return { error: error.code === "P0001" ? error.message : "Lien non créé. Réessayez." };
  }
  return { jeton: data };
}

export async function couperLienAction(dossierId: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("revoquer_lien_client", { p_dossier_id: dossierId }));
}

export async function affecterDossierAction(dossierId: string, userId: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("affecter_dossier", { p_dossier_id: dossierId, p_user_id: userId }));
}

export async function affecterCabinetAction(cabinetId: string, userId: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("affecter_interlocuteur", { p_cabinet_id: cabinetId, p_user_id: userId }));
}

/** L'équipe invite les cabinets ; l'administration invite l'équipe. */
export async function inviterAction(
  type: "cabinet" | "equipe",
  email: string,
  cabinet: string
): Promise<{ jeton: string } | { error: string }> {
  const { supabase } = type === "equipe" ? await requirePlatformAdmin() : await requireEquipe();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return { error: "Adresse e-mail non valable." };
  if (type === "cabinet" && !cabinet.trim()) return { error: "Indiquez le nom du cabinet." };
  const { data, error } = await supabase.rpc("inviter", {
    p_type: type,
    p_email: email,
    p_cabinet_nom: type === "cabinet" ? cabinet.slice(0, 200) : null,
  });
  if (error) {
    console.error("[invitations] création échouée", error);
    return { error: error.code === "23505" ? "Un compte existe déjà avec cette adresse." : "Invitation non créée. Réessayez." };
  }
  return { jeton: data };
}

export async function annulerInvitationAction(type: "cabinet" | "equipe", id: string): Promise<DocumentActionResult> {
  const { supabase } = type === "equipe" ? await requirePlatformAdmin() : await requireEquipe();
  return enregistrer(await supabase.rpc("revoquer_invitation", { p_id: id }));
}

export async function activerMembreAction(userId: string, actif: boolean): Promise<DocumentActionResult> {
  const { supabase } = await requirePlatformAdmin();
  return enregistrer(await supabase.rpc("activer_membre_equipe", { p_user_id: userId, p_actif: actif }));
}

function enregistrer({ error }: { error: { message: string } | null }): DocumentActionResult {
  if (!error) return reussirAJour();
  console.error("[équipe]", error.message);
  return { success: false, error: REESSAYER };
}
