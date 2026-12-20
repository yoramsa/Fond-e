export type Nature = "reel" | "simule" | "indisponible";
export type SituationState = "action" | "analyse" | "attente" | "termine";

export type Situation = {
  state: SituationState;
  short: string;
  headline: string;
  detail: string;
  actor: string;
  expected: string;
  next: string;
  nature: Nature;
  natureNote: string | null;
};

export type OpenTask = { code: string; status: string; kind: string };

export type SituationInput = {
  done: boolean;
  reading: { read: number; total: number } | null;
  actions: { kind: string; title: string }[];
  missingDocs: { title: string; kind: string }[];
  openTasks: OpenTask[];
  running: string | null;
  presentation: (code: string) => { actor: string; todo: string; done: string; reality: string };
};

const SIMULE = "Étape simulée : aucune démarche réelle n'a été effectuée et aucun message n'a été envoyé.";
const HORS = "Cette étape n'est pas encore prise en charge par Légalgo : le cabinet la réalise en dehors de l'outil.";

type Wait = { actor: string; headline: string; expected: string; next: string; nature: Nature; note: string | null };

/** Attentes dont l'acteur n'est pas le cabinet dans Légalgo, ou que le cabinet réalise hors de l'outil. */
export const WAITS: Record<string, Wait> = {
  t3_suivi_ouverture_compte: { actor: "La banque", headline: "En attente de l'ouverture du compte bancaire de la société", expected: "Confirmation de l'ouverture du compte", next: "Le client dépose le capital.", nature: "simule", note: SIMULE },
  t3_suivi_depot_capital: { actor: "Le client", headline: "En attente du dépôt du capital", expected: "Dépôt du capital à la banque et remise de l'attestation de dépôt des fonds", next: "Vous contrôlez l'attestation de dépôt des fonds.", nature: "simule", note: SIMULE },
  t4_gestion_dates: { actor: "Le cabinet, hors Légalgo", headline: "Dates de signature à fixer par le cabinet", expected: "Les dates de signature sont fixées par le cabinet", next: "Légalgo prépare la signature électronique (simulée).", nature: "indisponible", note: HORS },
  t4_preparation_pouvoir_mandataire: { actor: "Le cabinet, hors Légalgo", headline: "Pouvoir du mandataire à rédiger par le cabinet", expected: "Le pouvoir est rédigé par le cabinet", next: "Vous vérifiez les signatures.", nature: "indisponible", note: HORS },
  t4_controle_signatures: { actor: "Le client", headline: "En attente de la signature des statuts par le client", expected: "Réception des statuts signés", next: "Vous confirmez la réception dans l'onglet Actions, puis Légalgo prépare l'annonce légale (simulée).", nature: "indisponible", note: "Légalgo n'envoie pas les statuts au client et n'obtient aucune signature électronique réelle : le cabinet les transmet lui-même." },
  t5_preparation_annonce_legale: { actor: "Le cabinet, hors Légalgo", headline: "Texte de l'annonce légale à rédiger par le cabinet", expected: "Le texte est rédigé par le cabinet", next: "Publication de l'annonce légale (simulée).", nature: "indisponible", note: HORS },
  t5_preparation_guichet_unique: { actor: "Le cabinet, hors Légalgo", headline: "Formalité du Guichet unique à préparer par le cabinet", expected: "La formalité est préparée par le cabinet", next: "Vous autorisez le dépôt et le paiement.", nature: "indisponible", note: HORS },
  t5_publication_annonce: { actor: "Le journal d'annonces légales", headline: "En attente de la publication de l'annonce légale", expected: "Publication de l'annonce légale", next: "Récupération de l'attestation de parution.", nature: "simule", note: SIMULE },
  t5_recuperation_attestation_parution: { actor: "Le journal d'annonces légales", headline: "En attente de l'attestation de parution", expected: "Réception de l'attestation de parution", next: "Vous autorisez le dépôt du dossier.", nature: "simule", note: SIMULE },
  t5_transmission_dossier: { actor: "Le Guichet unique (INPI)", headline: "Transmission du dossier au Guichet unique", expected: "Accusé de réception du Guichet unique", next: "Le greffe instruit le dossier.", nature: "simule", note: SIMULE },
  t6_suivi_instruction_greffe: { actor: "Le greffe", headline: "En attente de l'instruction du greffe", expected: "Décision du greffe (immatriculation ou demande de pièces)", next: "Récupération du Kbis.", nature: "simule", note: SIMULE },
  t7_recuperation_kbis: { actor: "Le greffe", headline: "En attente du Kbis", expected: "Délivrance du Kbis", next: "Mise à disposition des documents.", nature: "simule", note: SIMULE },
  t7_constitution_dossier_final: { actor: "Le cabinet, hors Légalgo", headline: "Dossier juridique final à constituer par le cabinet", expected: "Le dossier final est constitué par le cabinet", next: "Archivage du dossier.", nature: "indisponible", note: HORS },
  t7_archivage: { actor: "Le cabinet, hors Légalgo", headline: "Archivage à réaliser par le cabinet", expected: "Le dossier est archivé par le cabinet", next: "Aucune étape suivante dans Légalgo.", nature: "indisponible", note: HORS },
};

/** Ce qui suit une intervention du cabinet, selon sa nature. */
const AFTER_ACTION: Record<string, string> = {
  conflit: "Légalgo contrôle la cohérence du dossier puis prépare le projet de statuts. Vous ne recevez une nouvelle action que si un point reste à vérifier.",
  incoherence: "Légalgo refait les contrôles juridiques puis poursuit la préparation du projet de statuts.",
  saisie: "Légalgo contrôle la cohérence des informations puis prépare le projet de statuts.",
  confirmer: "Légalgo contrôle la cohérence des informations et applique les contrôles juridiques, puis prépare le projet de statuts.",
  signature: "Légalgo classe les documents reçus et vérifie qu'aucune pièce ne manque.",
  illisible: "Légalgo relit le nouveau document et ne refait que les contrôles qui en dépendent.",
  echec: "Après un nouvel essai réussi, le dossier reprend automatiquement.",
  lancer: "Légalgo exécute l'étape puis poursuit.",
  valider: "Le dossier passe à l'étape suivante dès votre validation.",
};

const orderRank = (t: OpenTask) => (t.status === "echec" ? 0 : t.status === "en_cours" ? 1 : t.status === "bloquee" ? 2 : 3);

export function deriveSituation(i: SituationInput): Situation {
  const base = (s: Partial<Situation> & Pick<Situation, "state" | "short" | "headline" | "detail" | "actor" | "expected" | "next">): Situation => ({ nature: "reel", natureNote: null, ...s });

  if (i.done) {
    return base({ state: "termine", short: "Finalisé", headline: "Dossier finalisé", detail: "Toutes les étapes du parcours sont terminées.", actor: "Personne", expected: "Aucun événement attendu.", next: "Aucune action en attente.", nature: "simule", natureNote: "Les étapes externes (banque, annonce légale, Guichet unique, greffe) sont simulées : aucune société n'a été immatriculée." });
  }

  if (i.actions.length > 0) {
    const a = i.actions[0];
    const more = i.actions.length - 1;
    return base({
      state: "action",
      short: i.actions.length > 1 ? `${i.actions.length} actions` : "À traiter",
      headline: a.title,
      detail: more > 0 ? `${i.actions.length} interventions sont nécessaires sur ce dossier.` : "Une intervention du cabinet est nécessaire.",
      actor: "Vous (cabinet)",
      expected: "Votre réponse dans l'onglet Actions",
      next: AFTER_ACTION[a.kind] ?? "Légalgo poursuit automatiquement.",
    });
  }

  if (i.reading) {
    const { read, total } = i.reading;
    return base({
      state: "analyse",
      short: "En analyse",
      headline: "Légalgo analyse les documents",
      detail: `${read} document${read > 1 ? "s" : ""} sur ${total} lu${read > 1 ? "s" : ""}. Vous pouvez quitter ce dossier : la lecture continue en arrière-plan.`,
      actor: "Légalgo",
      expected: "Lecture et contrôle de tous les documents",
      next: "Les points à vérifier apparaissent dans À traiter ; sinon Légalgo poursuit seul.",
      natureNote: "Lecture réelle, effectuée sur le serveur de Légalgo.",
    });
  }

  const open = [...i.openTasks].sort((a, b) => orderRank(a) - orderRank(b));
  const current = open[0];

  if (i.running) {
    return base({ state: "analyse", short: "Préparation", headline: `Légalgo travaille : ${i.running.toLowerCase()}`, detail: "Vous n'avez rien à faire pour l'instant.", actor: "Légalgo", expected: "Fin de l'étape en cours", next: "Une action apparaît dans À traiter seulement si votre validation est nécessaire." });
  }

  if (i.missingDocs.length > 0) {
    const names = i.missingDocs.map((d) => d.title);
    const bank = i.missingDocs.some((d) => d.kind === "attestation_depot_capital");
    const only = i.missingDocs.length === 1 ? names[0] : names.join(", ");
    return base({
      state: "attente",
      short: bank && i.missingDocs.length === 1 ? "Attestation bancaire" : "Documents à recevoir",
      headline: `En attente de : ${only}`,
      detail: "Vous n'avez rien à faire tant que ce document n'est pas disponible. Dès que vous l'avez, ajoutez-le au dossier.",
      actor: bank && i.missingDocs.length === 1 ? "La banque (via le client)" : "Le client",
      expected: `Réception de : ${only}`,
      next: "Légalgo lit et contrôle le document, puis poursuit. Une action apparaît dans À traiter si un point reste à vérifier.",
      nature: "indisponible",
      natureNote: "Légalgo n'envoie aucune demande au client ni à la banque : le cabinet les contacte lui-même.",
    });
  }

  if (current) {
    const w = WAITS[current.code];
    if (w) {
      return base({ state: "attente", short: w.actor.startsWith("Le cabinet") ? "Cabinet, hors Légalgo" : w.actor.replace(/^L[ea]s? /, "").replace(/^La /, ""), headline: w.headline, detail: "Vous n'avez rien à faire dans Légalgo pour l'instant.", actor: w.actor, expected: w.expected, next: w.next, nature: w.nature, natureNote: w.note });
    }
    const p = i.presentation(current.code);
    const actorLabel = p.actor === "client" ? "Le client" : p.actor === "organisme" ? "Un organisme externe" : p.actor === "cabinet" ? "Le cabinet" : "Légalgo";
    const nature: Nature = p.reality === "simule" ? "simule" : p.reality === "non_disponible" ? "indisponible" : "reel";
    return base({ state: p.actor === "legalgo" ? "analyse" : "attente", short: actorLabel, headline: p.todo, detail: "Vous n'avez rien à faire dans Légalgo pour l'instant.", actor: actorLabel, expected: p.done, next: open[1] ? i.presentation(open[1].code).todo : "Aucune étape suivante.", nature, natureNote: nature === "simule" ? SIMULE : nature === "indisponible" ? HORS : null });
  }

  return base({ state: "attente", short: "Traitement automatique", headline: "Légalgo poursuit au prochain passage du traitement automatique", detail: "Le traitement de fond s'exécute chaque minute. Vous n'avez rien à faire.", actor: "Légalgo", expected: "Prochain passage du traitement automatique", next: "Une action apparaît dans À traiter seulement si nécessaire." });
}

export const NATURE_LABEL: Record<Nature, string> = { reel: "Traitement réel", simule: "Étape simulée", indisponible: "Hors Légalgo" };
