"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { reussirAJour } from "@/lib/a-jour";
import { requireCabinetMember, requireEquipe, requirePlatformAdmin, type Personne } from "@/lib/auth/guards";
import type { Route } from "next";
import { adresseDossier } from "@/lib/adresses";
import { lireReglagesCourrier, type ReglagesCourrier } from "@/lib/courriers";
import { chargerDossier } from "@/lib/dossiers";
import { planifierCorrection, sourcesComparees } from "@/lib/engine/correction";
import { lienActif, lireReponses, proposerDemande, type Destinataire } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import { CIBLE_HORS_SUJET, lireCible } from "@/lib/engine/evaluation";
import { codeEnvoi, codeLieu, CONFORMITE_STATUTS, formalite } from "@/lib/engine/formalites";
import { SANS_OBJET } from "@/lib/engine/informations";
import { champDefinition } from "@/lib/engine/pieces";
import { estActe, preparerActe } from "@/lib/engine/statuts/actes";
import { preparerStatuts } from "@/lib/engine/statuts/preparer";
import type { Paragraphe } from "@/lib/engine/statuts/recueil";
import { signaturePossible } from "@/lib/engine/statuts/signature";
import { forme } from "@/lib/engine/valeurs";
import { livraison } from "@/lib/livraison";
import { signerOrdre } from "@/lib/ordre";
import { pointsDuDossier } from "@/lib/points";

/* Actions de l'équipe Légalgo et de l'administration. La base revérifie chaque droit. */

const REESSAYER = "Modification non enregistrée. Réessayez.";
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;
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

const CHANGE = "Le dossier a changé entre-temps. Relisez le texte.";
const enTexte = (paragraphes: readonly Paragraphe[]) => paragraphes.map(({ fragments }) => fragments.map(({ texte }) => texte).join("")).join("\n\n");

/** Garde le texte tel qu'il est soumis, accepté ou envoyé. Le même texte n'est gardé qu'une fois. */
async function garderVersion({ supabase, user }: Pick<Personne, "supabase" | "user">, dossierId: string, code: string, empreinte: string, paragraphes: readonly Paragraphe[]) {
  return supabase.rpc("garder_version", signerOrdre("garder_version", user.id, { dossier_id: dossierId, code, empreinte, texte: enTexte(paragraphes) }));
}

/** Demande au cabinet, ou au client s'il est joignable, de relire les statuts. `empreinte` : le texte que l'équipe a sous les yeux. */
export async function demanderRelectureAction(dossierId: string, demandeId: string, empreinte: string, chez: Destinataire): Promise<DocumentActionResult> {
  const personne = await requireEquipe();
  const { supabase } = personne;
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge || !isUuid(String(demandeId)) || !DESTINATAIRES.includes(chez)) return { success: false, error: "Demande invalide." };
  if (chez === "client" && !charge.dossier.contact_autorise) return { success: false, error: "Le cabinet n'a pas autorisé le contact direct avec son client." };
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.pret || projet.version === "definitif" || projet.aValider !== empreinte) return { success: false, error: CHANGE };
  const version = await garderVersion(personne, charge.dossier.id, "statuts", projet.aValider, projet.paragraphes);
  if (version.error) return enregistrer(version);
  const regle = formalite(charge.dossier.formality_type)?.informations.find(({ code }) => code === "statuts_valides")?.id;
  return enregistrer(
    await supabase.rpc("creer_demande", {
      p_id: demandeId,
      p_dossier_id: dossierId,
      p_destinataire: chez,
      p_message: "",
      p_elements: [{ genre: "information", code: "statuts_valides", libelle: "Relire et valider les statuts", regle, provisoire: false }],
    })
  );
}

/** L'accord a été donné hors de Légalgo : l'équipe dit par qui et comment, et il ne vaut que pour ce texte. */
export async function noterAccordAction(dossierId: string, empreinte: string, recuDe: string, signature: { ville: string; date: string }): Promise<DocumentActionResult> {
  const personne = await requireEquipe();
  const { supabase } = personne;
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge) return { success: false, error: "Dossier introuvable." };
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.pret || projet.version === "definitif" || projet.aValider !== empreinte) return { success: false, error: CHANGE };
  if (String(recuDe).trim().length < 5) return { success: false, error: "Dites qui a donné son accord, et comment." };
  const lues = lireReponses(charge.dossier.formality_type, {
    statuts_valides: empreinte, accord_recu_de: String(recuDe).slice(0, 300),
    signature_ville: signature.ville || SANS_OBJET, signature_date: signature.date || SANS_OBJET,
  });
  if ("erreurs" in lues) return { success: false, error: "La ville ou la date de signature n'est pas valable." };
  const version = await garderVersion(personne, charge.dossier.id, "statuts", projet.aValider, projet.paragraphes);
  if (version.error) return enregistrer(version);
  return enregistrer(await supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: lues.valeurs }));
}

/**
 * Note que l'équipe a envoyé un document à la signature, ou l'annonce au journal. Légalgo n'envoie rien.
 * `empreinte` : le texte téléchargé. `lieu` : le prestataire de signature, ou le support d'annonces.
 */
export async function noterEnvoiAction(dossierId: string, code: string, empreinte: string, lieu: string): Promise<DocumentActionResult> {
  const personne = await requireEquipe();
  const { supabase } = personne;
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge || (code !== "statuts_signes" && !estActe(code))) return { success: false, error: "Demande invalide." };
  const { dossier, evaluation } = charge;
  const projet = code === "statuts_signes" ? preparerStatuts(dossier, evaluation) : preparerActe(code, dossier, evaluation);
  if (projet.version !== "definitif" || projet.empreinte !== empreinte) {
    return { success: false, error: "Le texte a changé entre-temps. Téléchargez-le de nouveau avant de l'envoyer." };
  }
  const annonce = code === "annonce_legale";
  const lues = lireReponses(dossier.formality_type, { [annonce ? "annonce_support" : codeLieu(code)]: lieu, [codeEnvoi(code)]: empreinte });
  if ("erreurs" in lues) return { success: false, error: annonce ? "Dites à quel support vous l'avez envoyée." : "Dites où vous faites signer ce document." };
  if ("signature" in projet && !signaturePossible(lieu, projet.signature)) return { success: false, error: "Remplissez d'abord la ville et la date de signature." };
  const version = await garderVersion(personne, dossier.id, code, empreinte, projet.paragraphes);
  if (version.error) return enregistrer(version);
  return enregistrer(await supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: lues.valeurs }));
}

/** Une personne a comparé le fichier signé au texte accepté. Sans accord sur ce texte, rien n'est confirmé. */
export async function confirmerStatutsSignesAction(dossierId: string, documentId: string, empreinte: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(dossierId));
  const attente = charge?.evaluation.attentes.find(({ code }) => code === "statuts_signes");
  if (!charge || !attente?.aComparer || attente.aComparer !== documentId) return { success: false, error: "Le dossier a changé entre-temps. Relisez les statuts signés." };
  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.accord || projet.aValider !== empreinte) return { success: false, error: "Le cabinet ou le client doit d'abord accepter ce texte." };
  return enregistrer(await supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: { [CONFORMITE_STATUTS]: documentId } }));
}

/** Note un dépôt fait sur le Guichet unique. Toutes les pièces doivent être réunies, et sa preuve dans le dossier. */
export async function noterDepotAction(dossierId: string, id: string, reference: string, deposeLe: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge || !isUuid(String(id)) || !JOUR_ISO.test(String(deposeLe))) return { success: false, error: "Indiquez la date du dépôt." };
  const preuve = charge.evaluation.attentes.find(({ code }) => code === "preuve_depot");
  if (!preuve?.ouverte) return { success: false, error: "Il manque encore une pièce pour ce dépôt." };
  if (!preuve.documentId) return { success: false, error: "Ajoutez d'abord la preuve du dépôt." };
  if (String(reference).trim().length < 2) return { success: false, error: "Indiquez la référence du dépôt." };
  return enregistrer(
    await supabase.rpc("noter_depot", {
      p_id: id, p_dossier_id: dossierId, p_reference: String(reference).slice(0, 100), p_depose_le: deposeLe, p_document_id: preuve.documentId,
    })
  );
}

export async function noterDemandeGreffeAction(depotId: string, id: string, recueLe: string, motif: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  if (!isUuid(String(depotId)) || !isUuid(String(id)) || Number.isNaN(Date.parse(recueLe))) return { success: false, error: "Indiquez quand la demande est arrivée." };
  if (!String(motif).trim()) return { success: false, error: "Recopiez ce que le greffe demande." };
  return enregistrer(await supabase.rpc("noter_regularisation", { p_id: id, p_depot_id: depotId, p_recue_le: recueLe, p_motif: String(motif).slice(0, 1000) }));
}

export async function repondreGreffeAction(id: string, reponse: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("repondre_regularisation", { p_id: String(id), p_reponse: String(reponse).slice(0, 1000) }));
}

export async function noterDecisionAction(depotId: string, etat: "accepte" | "rejete", decideLe: string, motif: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  if (!JOUR_ISO.test(String(decideLe))) return { success: false, error: "Indiquez la date de la décision." };
  return enregistrer(
    await supabase.rpc("decider_depot", { p_id: String(depotId), p_etat: etat, p_decide_le: decideLe, p_motif: etat === "rejete" ? String(motif).slice(0, 1000) : null })
  );
}

/** Remet le dossier au cabinet et le clôt. Tout est revérifié ici, puis par la base : un clic ne suffit jamais. */
export async function cloturerAction(dossierId: string): Promise<DocumentActionResult> {
  const { supabase, user } = await requireEquipe();
  // Lue avant les faits : si l'un d'eux change entre-temps, la base refuse.
  const { data: suivi } = await supabase.from("suivi_dossiers").select("revision").eq("dossier_id", String(dossierId)).maybeSingle();
  const charge = await chargerDossier(supabase, String(dossierId));
  if (!charge || !suivi) return { success: false, error: "Dossier introuvable." };
  const remis = livraison(charge.evaluation);
  if (charge.suivi.action !== "cloturer" || !remis) return { success: false, error: "Il manque encore un élément avant de remettre ce dossier." };
  return enregistrer(
    await supabase.rpc("cloturer_dossier", signerOrdre("cloturer", user.id, { dossier_id: charge.dossier.id, revision: suivi.revision, documents: remis.fichiers.map(({ id }) => id) }))
  );
}

export async function rouvrirAction(dossierId: string, motif: string): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  return enregistrer(await supabase.rpc("rouvrir_dossier", { p_dossier_id: String(dossierId), p_motif: String(motif).slice(0, 500) }));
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

type TypeInvitation = "cabinet" | "equipe" | "collaborateur";
/** L'équipe invite les cabinets, l'administration l'équipe, un cabinet ses collaborateurs. La base revérifie. */
const inviteur = (type: TypeInvitation) => (type === "equipe" ? requirePlatformAdmin() : type === "cabinet" ? requireEquipe() : requireCabinetMember());

export async function inviterAction(
  type: TypeInvitation,
  email: string,
  /** Le nom du cabinet invité, ou le rôle du collaborateur. */
  precision: string
): Promise<{ jeton: string } | { error: string }> {
  const { supabase } = await inviteur(type);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return { error: "Adresse e-mail non valable." };
  if (type === "cabinet" && !precision.trim()) return { error: "Indiquez le nom du cabinet." };
  const { data, error } =
    type === "collaborateur"
      ? await supabase.rpc("inviter_collaborateur", { p_email: email, p_role: precision === "admin" ? "admin" : "agent" })
      : await supabase.rpc("inviter", { p_type: type, p_email: email, p_cabinet_nom: type === "cabinet" ? precision.slice(0, 200) : null });
  if (error) {
    console.error("[invitations] création échouée", error);
    if (error.code === "P0001") return { error: error.message };
    return { error: error.code === "23505" ? "Cette adresse a déjà un compte, ou une invitation en attente." : "Invitation non créée. Réessayez." };
  }
  return { jeton: data };
}

export async function annulerInvitationAction(type: TypeInvitation, id: string): Promise<DocumentActionResult> {
  const { supabase } = await inviteur(type);
  return enregistrer(await supabase.rpc("revoquer_invitation", { p_id: id }));
}

export async function activerMembreAction(userId: string, actif: boolean): Promise<DocumentActionResult> {
  const { supabase } = await requirePlatformAdmin();
  return enregistrer(await supabase.rpc("activer_membre_equipe", { p_user_id: userId, p_actif: actif }));
}

export async function debloquerSecondFacteurAction(userId: string): Promise<DocumentActionResult> {
  const { supabase } = await requirePlatformAdmin();
  return enregistrer(await supabase.rpc("debloquer_second_facteur", { p_user_id: userId }));
}

export async function modifierCollaborateurAction(userId: string, role: "admin" | "agent", actif: boolean): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  return enregistrer(await supabase.rpc("modifier_collaborateur", { p_user_id: userId, p_role: role, p_actif: actif }));
}

/** Un refus de la base (P0001) est écrit pour la personne ; toute autre erreur reste dans le journal du serveur. */
function enregistrer({ error }: { error: { message: string; code?: string } | null }): DocumentActionResult {
  if (!error) return reussirAJour();
  console.error("[équipe]", error.message);
  return { success: false, error: error.code === "P0001" ? error.message : REESSAYER };
}
