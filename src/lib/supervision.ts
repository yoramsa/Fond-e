import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pas } from "@/components/supervision/chaine";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import { CIBLE_HORS_SUJET, LECTURE_INTERROMPUE_MS } from "@/lib/engine/evaluation";
import { AUTEURS, COLONNES_JOURNAL, lireEvenement, OPERATIONS, type DossierCite, type Evenement, type LigneJournal } from "@/lib/journal";

export const PAR_PAGE = 50;
const FUSEAU = "Europe/Paris";

export type Recherche = { q: string; jour: string; auteur: string; cabinet: string; type: string; echecs: boolean };

export function lireRecherche(parametres: Record<string, string | undefined>): Recherche {
  const { q, jour, auteur, cabinet, type, echecs } = parametres;
  return {
    q: String(q ?? "").trim().slice(0, 100),
    jour: /^\d{4}-\d{2}-\d{2}$/.test(jour ?? "") && !Number.isNaN(Date.parse(jour!)) ? jour! : "",
    auteur: Object.hasOwn(AUTEURS, auteur ?? "") ? auteur! : "",
    cabinet: isUuid(cabinet ?? "") ? cabinet! : "",
    type: type === ENVOI || Object.hasOwn(OPERATIONS, type ?? "") ? type! : "",
    echecs: echecs === "1",
  };
}

/** Signalé par le navigateur, donc rangé à part du journal d'audit. */
export const ENVOI = "envoi_interrompu";

/** Un jour de calendrier à Paris, en heure universelle. */
function bornesDuJour(jour: string): [string, string] {
  const minuit = (date: string) => {
    const lecture = ["+01:00", "+02:00"].map((ecart) => new Date(`${date}T00:00:00${ecart}`));
    return (lecture.find((d) => d.toLocaleString("sv-SE", { timeZone: FUSEAU }) === `${date} 00:00:00`) ?? lecture[0]!).toISOString();
  };
  return [minuit(jour), minuit(new Date(Date.parse(jour) + 86_400_000).toISOString().slice(0, 10))];
}

const sansAccent = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const motif = (texte: string) => `%${texte.replace(/[%_\\]/g, "\\$&")}%`;
/** Valeur placée dans un filtre composé de l'API. */
const cite = (texte: string) => `"${texte.replace(/["\\]/g, "\\$&")}"`;

/**
 * Un filtre par mot cherché : référence, client, société ou cabinet. La file de travail de l'équipe ne convient
 * pas ici, la supervision n'y voit pas les dossiers de tous les cabinets.
 */
export async function motsDuDossier(supabase: SupabaseClient, q: string): Promise<string[]> {
  const mots = q.split(/\s+/).filter(Boolean).slice(0, 6);
  if (mots.length === 0) return [];
  const { data: cabinets, error } = await supabase.from("cabinets").select("id, name").limit(1000);
  if (error) throw new Error(`Lecture des cabinets impossible : ${error.message}`);
  return mots.map((mot) => {
    const ids = cabinets.filter(({ name }) => sansAccent(name).includes(sansAccent(mot))).map(({ id }) => id);
    return [
      ...["ref", "client_full_name", "company_name"].map((colonne) => `${colonne}.ilike.${cite(motif(mot))}`),
      ...(ids.length > 0 ? [`cabinet_id.in.(${ids.join(",")})`] : []),
    ].join(",");
  });
}

async function dossiersNommes(supabase: SupabaseClient, q: string): Promise<string[]> {
  let requete = supabase.from("dossiers").select("id");
  for (const filtre of await motsDuDossier(supabase, q)) requete = requete.or(filtre);
  const { data, error } = await requete.limit(100);
  if (error) throw new Error(`Recherche de dossiers impossible : ${error.message}`);
  return data.map(({ id }) => id as string);
}

/** Un même champ de recherche : nom ou référence d'un dossier, opération, ou identifiant technique. */
async function filtreJournal(supabase: SupabaseClient, q: string): Promise<string | null> {
  if (!q) return null;
  if (isUuid(q)) {
    const id = q.toLowerCase();
    return [`id.eq.${id}`, `dossier_id.eq.${id}`, `cabinet_id.eq.${id}`, `detail->>document_id.eq.${id}`, `detail->>demande_id.eq.${id}`].join(",");
  }
  const cherche = sansAccent(q);
  const types = Object.entries(OPERATIONS)
    .filter(([code, { titre }]) => sansAccent(titre).includes(cherche) || code.includes(cherche.replace(/\s+/g, "_")))
    .map(([code]) => code);
  const dossiers = await dossiersNommes(supabase, q);
  return [
    `message_human.ilike.${cite(motif(q))}`,
    ...(types.length > 0 ? [`event_type.in.(${types.join(",")})`] : []),
    ...(dossiers.length > 0 ? [`dossier_id.in.(${dossiers.join(",")})`] : []),
  ].join(",");
}

/**
 * Les dossiers cités par une page du journal, lus à part. Joints à la requête, la base les chercherait
 * pour tout le journal avant de n'en garder qu'une page.
 */
async function nommer(supabase: SupabaseClient, lignes: readonly LigneJournal[]): Promise<Evenement[]> {
  const ids = [...new Set(lignes.flatMap(({ dossier_id }) => dossier_id ?? []))];
  const { data, error } = ids.length > 0 ? await supabase.from("dossiers").select("id, ref, client_full_name, company_name, formality_type").in("id", ids) : { data: [], error: null };
  if (error) throw new Error(`Lecture des dossiers du journal impossible : ${error.message}`);
  const dossiers = new Map((data as (DossierCite & { id: string })[]).map((dossier) => [dossier.id, dossier]));
  return lignes.map((ligne) => lireEvenement(ligne, dossiers.get(ligne.dossier_id ?? "") ?? null));
}

export async function lireJournal(
  supabase: SupabaseClient,
  { q, jour, auteur, cabinet, type, echecs }: Recherche,
  page: number
): Promise<{ evenements: Evenement[]; total: number; /** Date du premier événement de la page suivante. */ suivant: string | null }> {
  if (type === ENVOI) return { evenements: [], total: 0, suivant: null };
  let requete = supabase.from("dossier_events").select(COLONNES_JOURNAL, { count: "exact" });
  const filtre = await filtreJournal(supabase, q);
  if (filtre) requete = requete.or(filtre);
  if (jour) {
    const [debut, fin] = bornesDuJour(jour);
    requete = requete.gte("created_at", debut).lt("created_at", fin);
  }
  if (auteur === "systeme") requete = requete.eq("actor_type", "systeme");
  // Les premiers événements n'ont pas de rôle : seul un cabinet pouvait alors agir.
  else if (auteur === "cabinet") requete = requete.eq("actor_type", "utilisateur").or("actor_role.eq.cabinet,actor_role.is.null");
  else if (auteur) requete = requete.eq("actor_role", auteur);
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (echecs) requete = requete.in("event_type", ["document_lecture_echouee", "courriel_echec", "courriel_incertain", "annonce_fin_echec", "annonce_fin_incertain"]);
  else if (type) requete = requete.eq("event_type", type);
  const debut = (page - 1) * PAR_PAGE;
  const { data, count, error } = await requete
    .order("created_at", { ascending: false })
    .order("id")
    .range(debut, debut + PAR_PAGE)
    .overrideTypes<LigneJournal[], { merge: false }>();
  if (error && error.code !== "PGRST103") throw new Error(`Lecture du journal impossible : ${error.message}`);
  const lignes = data ?? [];
  return { evenements: await nommer(supabase, lignes.slice(0, PAR_PAGE)), total: count ?? 0, suivant: lignes[PAR_PAGE]?.created_at ?? null };
}

export async function lireUnEvenement(supabase: SupabaseClient, id: string): Promise<Evenement | null> {
  if (!isUuid(id)) return null;
  const { data } = await supabase.from("dossier_events").select(COLONNES_JOURNAL).eq("id", id).maybeSingle().overrideTypes<LigneJournal, { merge: false }>();
  return data ? (await nommer(supabase, [data as LigneJournal]))[0]! : null;
}

type Cite = DossierCite & { id: string; cabinets: { name: string } | null };
const CITE = "dossiers!inner(id, ref, client_full_name, company_name, formality_type, cabinets(name))";

export type Signalement = {
  id: string;
  cabinet_id: string;
  dossier_id: string;
  filename: string;
  size_bytes: number | null;
  erreur: string | null;
  created_at: string;
  dossiers: Cite;
};

export async function lireSignalements(
  supabase: SupabaseClient,
  { q, jour, cabinet }: Recherche,
  entre: { apres?: string | null; avant?: string | null } = {}
): Promise<Signalement[]> {
  let requete = supabase.from("signalements_envoi").select(`id, cabinet_id, dossier_id, filename, size_bytes, erreur, created_at, ${CITE}`);
  if (q && isUuid(q)) requete = requete.or(`id.eq.${q},dossier_id.eq.${q},cabinet_id.eq.${q}`);
  else if (q && !"envoi interrompu".includes(sansAccent(q))) {
    const dossiers = await dossiersNommes(supabase, q);
    requete = requete.or([`filename.ilike.${cite(motif(q))}`, ...(dossiers.length > 0 ? [`dossier_id.in.(${dossiers.join(",")})`] : [])].join(","));
  }
  if (jour) {
    const [debut, fin] = bornesDuJour(jour);
    requete = requete.gte("created_at", debut).lt("created_at", fin);
  }
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (entre.apres) requete = requete.gt("created_at", entre.apres);
  if (entre.avant) requete = requete.lte("created_at", entre.avant);
  const { data, error } = await requete.order("created_at", { ascending: false }).limit(200).overrideTypes<Signalement[], { merge: false }>();
  if (error) throw new Error(`Lecture des envois interrompus impossible : ${error.message}`);
  return data;
}

export type Traitement = {
  document_id: string;
  dossier_id: string;
  status: "en_cours" | "terminee" | "echouee";
  attempts: number;
  essais: number;
  started_at: string;
  finished_at: string | null;
  error_human: string | null;
  retryable: boolean;
  moteur: string | null;
  documents: { original_filename: string; manual_type: string | null; created_at: string };
  dossiers: Cite;
  /** En cours depuis trop longtemps : le serveur s'est arrêté avant la fin. */
  interrompue: boolean;
};

const limite = () => new Date(Date.now() - LECTURE_INTERROMPUE_MS).toISOString();

export async function lireTraitements(
  supabase: SupabaseClient,
  { q, jour, cabinet }: Recherche,
  etat: "" | "en_cours" | "terminee" | "echouee",
  page: number,
  parPage = PAR_PAGE
): Promise<{ traitements: Traitement[]; total: number }> {
  let requete = supabase.from("document_analyses").select(
    `document_id, dossier_id, status, attempts, essais, started_at, finished_at, error_human, retryable, moteur,
     documents!inner(original_filename, manual_type, created_at), ${CITE}`,
    { count: "exact" }
  );
  if (q && isUuid(q)) requete = requete.or(`document_id.eq.${q},dossier_id.eq.${q},cabinet_id.eq.${q}`);
  else if (q) {
    const [dossiers, fichiers] = await Promise.all([
      dossiersNommes(supabase, q),
      supabase.from("documents").select("id").ilike("original_filename", motif(q)).limit(100),
    ]);
    const ids = (fichiers.data ?? []).map(({ id }) => id as string);
    if (dossiers.length + ids.length === 0) return { traitements: [], total: 0 };
    requete = requete.or(
      [...(dossiers.length > 0 ? [`dossier_id.in.(${dossiers.join(",")})`] : []), ...(ids.length > 0 ? [`document_id.in.(${ids.join(",")})`] : [])].join(",")
    );
  }
  if (jour) {
    const [debut, fin] = bornesDuJour(jour);
    requete = requete.gte("started_at", debut).lt("started_at", fin);
  }
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (etat === "echouee") requete = requete.or(`status.eq.echouee,and(status.eq.en_cours,started_at.lt.${limite()})`);
  else if (etat === "en_cours") requete = requete.eq("status", "en_cours").gte("started_at", limite());
  else if (etat) requete = requete.eq("status", etat);
  const debut = (page - 1) * parPage;
  const { data, count, error } = await requete
    .order("started_at", { ascending: false })
    .order("document_id")
    .range(debut, debut + parPage - 1)
    .overrideTypes<Omit<Traitement, "interrompue">[], { merge: false }>();
  if (error && error.code !== "PGRST103") throw new Error(`Lecture des traitements impossible : ${error.message}`);
  const seuil = limite();
  return {
    traitements: (data ?? []).map((ligne) => ({ ...ligne, interrompue: ligne.status === "en_cours" && Date.parse(ligne.started_at) < Date.parse(seuil) })),
    total: count ?? 0,
  };
}

export type Incident = {
  id: string;
  titre: string;
  resume: string;
  date: string;
  dossierId: string;
  documentId: string | null;
  fichier: string | null;
  dossier: Cite;
  resolu: boolean;
  /** Qui doit agir, tant que l'incident dure. */
  agir: "equipe" | "auteur" | null;
  chaine: readonly Pas[];
  passe: string;
  pourquoi: string;
  fait: string;
  consequence: string;
  technique: Record<string, unknown>;
};

const CHAINE = (panne: number): Pas[] => [0, 1, 2, 3].map((i) => (i < panne ? "fait" : i === panne ? "panne" : "attente"));

async function chercherIncidents(supabase: SupabaseClient, recherche: Recherche): Promise<Incident[]> {
  const [{ traitements }, signalements, { evenements: echecs }, courriers] = await Promise.all([
    lireTraitements(supabase, recherche, "echouee", 1, 200),
    lireSignalements(supabase, recherche),
    lireJournal(supabase, { ...recherche, type: "document_lecture_echouee", echecs: false, auteur: "" }, 1),
    incidentsCourrier(supabase, recherche),
  ]);
  const idDocument = (e: Evenement) => (typeof e.detail?.document_id === "string" ? e.detail.document_id : null);
  const enPanne = new Set(traitements.map(({ document_id }) => document_id));
  const releves = [...new Map(echecs.map((e) => [idDocument(e), e] as const)).entries()].filter(([id]) => id !== null && !enPanne.has(id));

  const [ecartes, journaux, renvois, repris] = await Promise.all([
    traitements.length === 0 ? ([] as string[]) : supabase.from("verifications").select("document_id").eq("cible", CIBLE_HORS_SUJET).in("document_id", [...enPanne]).then(({ data }) => (data ?? []).map((v) => v.document_id as string)),
    traitements.length === 0
      ? []
      : supabase
          .from("dossier_events")
          .select("detail, created_at")
          .eq("event_type", "document_lecture_echouee")
          .in("detail->>document_id", [...enPanne])
          .order("created_at", { ascending: false })
          .limit(400)
          .then(({ data }) => (data ?? []) as { detail: Record<string, unknown> }[]),
    signalements.length === 0
      ? []
      : supabase
          .from("documents")
          .select("dossier_id, original_filename, created_at")
          .in("dossier_id", [...new Set(signalements.map((s) => s.dossier_id))].slice(0, 100))
          .limit(1000)
          .then(({ data }) => data ?? []),
    releves.length === 0
      ? []
      : supabase
          .from("document_analyses")
          .select(`document_id, dossier_id, status, essais, attempts, finished_at, moteur, documents!inner(original_filename), ${CITE}`)
          .in("document_id", releves.map(([id]) => id!))
          .overrideTypes<(Pick<Traitement, "document_id" | "dossier_id" | "status" | "essais" | "attempts" | "finished_at" | "moteur" | "dossiers"> & { documents: { original_filename: string } })[], { merge: false }>()
          .then(({ data }) => data ?? []),
  ]);

  const lectures = traitements.map((t): Incident => {
    const classe = t.documents.manual_type !== null;
    const ecarte = ecartes.includes(t.document_id);
    const resolu = classe || ecarte;
    const illisible = !t.interrompue && !t.retryable && t.essais < 5;
    const erreur = journaux.find(({ detail }) => detail.document_id === t.document_id)?.detail ?? {};
    return {
      id: t.document_id,
      titre: t.interrompue ? "Lecture interrompue" : illisible ? "Fichier illisible" : "Lecture non aboutie",
      resume: resolu
        ? ecarte ? "L'équipe a écarté ce document." : "L'équipe a indiqué elle-même le type du document."
        : illisible ? "L'équipe doit demander un autre fichier." : t.retryable || t.interrompue ? "L'équipe peut relancer la lecture." : "Cinq essais sans succès : l'équipe doit prendre le relais.",
      date: t.finished_at ?? t.started_at,
      dossierId: t.dossier_id,
      documentId: t.document_id,
      fichier: t.documents.original_filename,
      dossier: t.dossiers,
      resolu,
      agir: resolu ? null : "equipe",
      chaine: CHAINE(illisible ? 1 : 2),
      passe: t.interrompue ? "La lecture a commencé, puis le serveur s'est arrêté avant la fin." : `La lecture de « ${t.documents.original_filename} » a échoué.`,
      pourquoi: t.interrompue ? "Le traitement a dépassé le temps accordé par l'hébergement." : (t.error_human ?? "Cause non précisée."),
      fait: "Il a gardé le fichier, sans en tirer d'information, et laissé le point à l'équipe.",
      consequence: resolu ? "Le dossier peut avancer." : illisible ? "Le dossier attend une nouvelle pièce, ou un type indiqué à la main." : "Le document compte comme non lu tant que personne n'intervient.",
      technique: {
        opération: illisible ? "lecture.ouvrir" : "lecture.executer",
        essais: `${t.essais} sur 5${t.retryable ? ", rejouable" : ", non rejouable"}`,
        moteur: t.moteur,
        document: t.document_id,
        dossier: t.dossier_id,
        début: t.started_at,
        fin: t.finished_at,
        ...("erreur" in erreur ? { erreur: erreur.erreur } : {}),
      },
    };
  });

  const envois = signalements.map((s): Incident => {
    const arrive = renvois.some((d) => d.dossier_id === s.dossier_id && d.original_filename === s.filename && d.created_at > s.created_at);
    return {
      id: s.id,
      titre: "Envoi interrompu",
      resume: arrive ? "Le même fichier est arrivé ensuite." : "Le fichier n'est jamais arrivé, son auteur peut le relancer.",
      date: s.created_at,
      dossierId: s.dossier_id,
      documentId: null,
      fichier: s.filename,
      dossier: s.dossiers,
      resolu: arrive,
      agir: arrive ? null : "auteur",
      chaine: CHAINE(0),
      passe: `L'envoi du document « ${s.filename} » n'a pas abouti.`,
      pourquoi: "La connexion a été coupée ou le stockage a refusé le fichier.",
      fait: "Il a prévenu la personne et lui a proposé de réessayer. Le signalement vient de son navigateur.",
      consequence: arrive ? "Rien à faire." : "Le document ne fait pas partie du dossier.",
      technique: { opération: "envoi", signalement: s.id, dossier: s.dossier_id, taille: s.size_bytes === null ? null : `${s.size_bytes} octets`, erreur: s.erreur },
    };
  });

  const resolus = releves.flatMap(([id, evenement]): Incident[] => {
    const lecture = repris.find(({ document_id }) => document_id === id);
    if (!lecture) return [];
    const reussie = lecture.status === "terminee";
    return [
      {
        id: evenement.id,
        titre: "Lecture non aboutie",
        resume: reussie ? `Relancée, réussie à l'essai ${lecture.attempts}.` : "Relancée, lecture en cours.",
        date: evenement.created_at,
        dossierId: lecture.dossier_id,
        documentId: id,
        fichier: lecture.documents.original_filename,
        dossier: lecture.dossiers,
        resolu: true,
        agir: null,
        chaine: [],
        passe: evenement.message_human,
        pourquoi: "Un incident passager a empêché la première lecture.",
        fait: "La lecture a été relancée.",
        consequence: reussie ? "Le document est lu, le dossier continue." : "Le résultat apparaîtra dès la fin de la lecture.",
        technique: { opération: "lecture.executer", événement: evenement.id, document: id, dossier: lecture.dossier_id, moteur: lecture.moteur, ...evenement.detail },
      },
    ];
  });
  return [...lectures, ...envois, ...resolus, ...courriers].sort((a, b) => b.date.localeCompare(a.date));
}

type EnvoiEnPanne = {
  id: string;
  etat: "preparee" | "echec" | "incertaine";
  destinataire: "client" | "cabinet";
  motif: string | null;
  essais: number;
  prestataire: string | null;
  reference: string | null;
  preparee_le: string;
  pas_avant: string;
  communication_demandes: { demande_id: string; dossier_id: string; dossiers: Cite }[];
};
const UNE_HEURE = 3_600_000;

/** E-mails refusés, interrompus, ou restés dans la file alors que les envois sont en service. */
async function incidentsCourrier(supabase: SupabaseClient, { q, jour, cabinet }: Recherche): Promise<Incident[]> {
  let requete = supabase
    .from("communications")
    .select(`id, etat, destinataire, motif, essais, prestataire, reference, preparee_le, pas_avant, communication_demandes!inner(demande_id, dossier_id, ${CITE})`)
    .or(`etat.in.(echec,incertaine),and(etat.eq.preparee,pas_avant.lt.${new Date(Date.now() - UNE_HEURE).toISOString()})`);
  if (cabinet) requete = requete.eq("cabinet_id", cabinet);
  if (jour) {
    const [debut, fin] = bornesDuJour(jour);
    requete = requete.gte("preparee_le", debut).lt("preparee_le", fin);
  }
  if (q) {
    const dossiers = isUuid(q) ? [q] : await dossiersNommes(supabase, q);
    if (dossiers.length === 0) return [];
    requete = requete.in("communication_demandes.dossier_id", dossiers);
  }
  const { data, error } = await requete.order("preparee_le", { ascending: false }).limit(200).overrideTypes<EnvoiEnPanne[], { merge: false }>();
  if (error) throw new Error(`Lecture des e-mails impossible : ${error.message}`);
  if (data.length === 0) return [];
  const [{ data: alertes }, { data: reglages }] = await Promise.all([
    supabase.from("alertes_courrier").select("demande_id").is("reglee_le", null).in("demande_id", [...new Set(data.flatMap((c) => c.communication_demandes.map((d) => d.demande_id)))]),
    supabase.from("reglages_courrier").select("mode").single(),
  ]);
  const ouvertes = new Set((alertes ?? []).map(({ demande_id }) => demande_id as string));
  return data.flatMap((c): Incident[] => {
    const attend = c.etat === "preparee";
    // Suspendus, les envois attendent parce qu'on l'a demandé.
    if (attend && reglages?.mode !== "actif") return [];
    const resolu = !attend && !c.communication_demandes.some(({ demande_id }) => ouvertes.has(demande_id));
    const [premier] = c.communication_demandes;
    if (!premier) return [];
    const qui = c.destinataire === "client" ? "client" : "cabinet";
    return [
      {
        id: c.id,
        titre: attend ? "E-mail resté en attente" : c.etat === "echec" ? "E-mail non remis" : "Envoi d'e-mail interrompu",
        resume: resolu ? "L'équipe s'en est occupée." : attend ? "Le service d'envoi ne répond pas." : "Les relances sont arrêtées, l'équipe est prévenue.",
        date: c.preparee_le,
        dossierId: premier.dossier_id,
        documentId: null,
        fichier: null,
        dossier: premier.dossiers,
        resolu,
        agir: resolu || attend ? null : "equipe",
        chaine: [],
        passe: `Un e-mail au ${qui} ${attend ? "attend depuis plus d'une heure" : c.etat === "echec" ? "a été refusé" : "a été interrompu pendant l'envoi"}.`,
        pourquoi: attend ? "La fonction d'envoi ou le prestataire est indisponible." : c.etat === "echec" ? "L'adresse n'existe pas, ou le message a été refusé." : "Le prestataire n'a pas répondu, et il ne reconnaît plus cet envoi.",
        fait: attend ? "Il réessaie toutes les cinq minutes." : "Il n'a rien renvoyé seul, pour ne pas écrire deux fois.",
        consequence: resolu ? "Le dossier continue." : "La personne n'a peut-être rien reçu.",
        technique: {
          opération: "courrier.envoyer", communication: c.id, état: c.etat, motif: c.motif, essais: c.essais, prestataire: c.prestataire,
          référence: c.reference, dossier: premier.dossier_id, préparée: c.preparee_le, "pas avant": c.pas_avant,
        },
      },
    ];
  });
}

const VIDE: Recherche = { q: "", jour: "", auteur: "", cabinet: "", type: "", echecs: false };
/** Le menu et la page montrent le même nombre. */
export const incidentsActuels = cache(async (): Promise<Incident[]> => chercherIncidents((await requirePlatformAdmin()).supabase, VIDE));
export const lireIncidents = (supabase: SupabaseClient, recherche: Recherche): Promise<Incident[]> =>
  recherche.q || recherche.jour || recherche.cabinet ? chercherIncidents(supabase, recherche) : incidentsActuels();
