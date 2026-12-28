import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AnalyseSchema,
  analyserTexte,
  extrairePourType,
  lectureIncertaine,
  type Analyse,
} from "@/lib/engine/analyse";
import { isPieceCode, pieceDefinition, type PieceCode } from "@/lib/engine/pieces";
import { MOTEUR } from "@/lib/engine/regles";
import type { TexteDocument } from "@/lib/engine/texte";
import { iaActive } from "@/lib/ia";
import { signerOrdre } from "@/lib/ordre";
import { portail } from "@/lib/portail";
import { LectureError } from "./erreurs";
import { lireParIa } from "./ia/lire";
import { extraireTexte, LECTEUR } from "./local";

/** `jeton` : lecture demandée par le client, pour un document qu'il vient de déposer. */
export type Contexte =
  | { supabase: SupabaseClient; userId: string; jeton?: undefined; acces?: undefined }
  | { supabase: SupabaseClient; userId: null; jeton: string; acces: string };
type DocumentALire = { storage_path: string; original_filename: string; manual_type: string | null };
type Mode = "locale" | "ia";
type Issue = "lancee" | "ignoree" | "ia_inutile";

/** Sous la durée maximale d'exécution : l'échec est enregistré au lieu d'être coupé net. */
const DUREE_MAX_MS = 270_000;

/**
 * Réserve la lecture d'un document puis la fait après la réponse, sans bloquer
 * l'utilisateur. Rejouable : la réservation en base empêche deux lectures
 * simultanées. La lecture est locale ; l'IA n'est possible que demandée.
 */
export async function lancerLecture(
  contexte: Contexte,
  documentId: string,
  mode: Mode
): Promise<Issue> {
  if (mode === "ia") {
    if (!iaActive()) return "ignoree";
    if (!(await lectureLocaleIncertaine(contexte, documentId))) return "ia_inutile";
  }

  const document = await trouver(contexte, documentId);
  if (!document) return "ignoree";

  const type = isPieceCode(document.manual_type) ? document.manual_type : null;
  const moteur = mode === "ia" ? "ia" : type ? `${MOTEUR}:${type}` : MOTEUR;
  const { data: attempt, error } = await contexte.supabase.rpc(
    "start_document_analysis",
    signerOrdre("reserver", contexte.userId, { document_id: documentId, moteur, jeton: contexte.jeton })
  );
  if (error) {
    console.error("[lecture] réservation échouée", error);
    return "ignoree";
  }
  if (typeof attempt !== "number") return "ignoree";

  after(() => executer(contexte, { id: documentId, ...document }, attempt, moteur, type, mode));
  return "lancee";
}

/** La base ne rend que les documents de la personne ; au client, que ceux qu'il a déposés. */
async function trouver({ supabase, acces }: Contexte, documentId: string): Promise<DocumentALire | null> {
  if (acces) return (await portail<DocumentALire | null>("portail_document", acces, { document_id: documentId })).data;
  const { data } = await supabase
    .from("documents")
    .select("storage_path, original_filename, manual_type")
    .eq("id", documentId)
    .maybeSingle<DocumentALire>();
  return data;
}

/** Rien ne part à une IA pour un document que notre serveur a su lire. */
async function lectureLocaleIncertaine(contexte: Contexte, documentId: string): Promise<boolean> {
  const { data } = await contexte.supabase
    .from("document_analyses")
    .select("result")
    .eq("document_id", documentId)
    .maybeSingle();
  const locale = AnalyseSchema.safeParse(data?.result);
  return locale.success && lectureIncertaine(locale.data);
}

type Document = { id: string; storage_path: string; original_filename: string };

/** Une personne a dit de quel document il s'agit : on y cherche les informations de ce type. */
function analyser(texte: TexteDocument, moteur: string, type: PieceCode | null): Analyse {
  const analyse = analyserTexte(texte, moteur);
  if (type && !analyse.pieces.some((piece) => piece.type === type)) {
    analyse.pieces.push({
      type,
      certitude: "moyenne",
      score: 0,
      pages: [1, texte.pages.at(-1)?.numero ?? 1],
      regle: { id: "CTL-TYPE", version: 2 },
      indices: [],
      ...extrairePourType(texte, type),
    });
  }
  return analyse;
}

function avecDelai<T>(travail: Promise<T>): Promise<T> {
  let minuteur: NodeJS.Timeout;
  const delai = new Promise<never>((_, rejeter) => {
    minuteur = setTimeout(
      () =>
        rejeter(
          new LectureError(
            "La lecture a pris trop de temps. Relancez-la ou déposez le document en plusieurs fichiers.",
            `Délai de ${DUREE_MAX_MS} ms dépassé`,
            true
          )
        ),
      DUREE_MAX_MS
    );
  });
  return Promise.race([travail, delai]).finally(() => clearTimeout(minuteur));
}

/**
 * Un texte déjà reconnu sur une image n'est pas reconnu une seconde fois : type corrigé, règles
 * modifiées, même fichier déposé deux fois. Le garder est un confort : un échec ne gêne pas la lecture.
 */
async function lireTexte(
  { supabase, userId, jeton }: Contexte,
  documentId: string,
  contenu: Buffer
): Promise<{ texte: TexteDocument; repris: boolean }> {
  const cle = {
    document_id: documentId,
    jeton,
    empreinte: createHash("sha256").update(contenu).digest("hex"),
    lecteur: LECTEUR,
  };
  const { data } = await supabase.rpc("reprendre_texte", signerOrdre("reprendre_texte", userId, cle));
  if (data) return { texte: data as TexteDocument, repris: true };
  const texte = await extraireTexte(contenu);
  if (texte.pages.some(({ methode, lignes }) => methode === "ocr" && lignes.length > 0)) {
    const { error } = await supabase.rpc("garder_texte", signerOrdre("garder_texte", userId, { ...cle, texte }));
    if (error) console.error("[lecture] texte non gardé", error.code);
  }
  return { texte, repris: false };
}

async function executer(
  contexte: Contexte,
  document: Document,
  attempt: number,
  moteur: string,
  type: PieceCode | null,
  mode: Mode
): Promise<void> {
  const { supabase, userId, jeton } = contexte;
  const debut = Date.now();
  let analyse: Analyse | null = null;
  let technique: Record<string, unknown> = {};
  let echec: LectureError | null = null;

  try {
    await avecDelai(
      (async () => {
        const { data: blob, error } = await supabase.storage.from("documents").download(document.storage_path);
        if (error || !blob) throw new Error(`Téléchargement : ${error?.message ?? "fichier vide"}`);
        const { texte, repris } = await lireTexte(contexte, document.id, Buffer.from(await blob.arrayBuffer()));
        if (repris) technique = { texte_repris: true };
        if (mode === "ia") {
          const reponse = await lireParIa(texte);
          analyse = reponse.analyse;
          technique = { ...technique, ...reponse.technique };
        }
        else analyse = analyser(texte, moteur, type);
      })()
    );
  } catch (error) {
    analyse = null;
    echec =
      error instanceof LectureError
        ? error
        : new LectureError(
            "La lecture n'a pas abouti. Réessayez.",
            error instanceof Error ? `${error.name} : ${error.message}` : String(error),
            true
          );
  }
  // TypeScript ne voit pas l'affectation faite dans la fonction asynchrone.
  const lue = analyse as Analyse | null;

  // Le journal est définitif : on y met les types et les règles, jamais les données personnelles lues.
  const cloturer = (resultat: Analyse | null, probleme: LectureError | null) =>
    supabase.rpc(
      "finish_document_analysis",
      signerOrdre("terminer", userId, {
        document_id: document.id,
        jeton,
        essai: attempt,
        resultat,
        erreur: probleme?.human ?? null,
        rejouable: probleme?.retryable ?? false,
        message: decrire(document.original_filename, resultat, probleme, mode),
        detail: {
          moteur,
          envoye_a_une_ia: mode === "ia",
          duree_ms: Date.now() - debut,
          ...technique,
          ...detailler(resultat, probleme),
        },
      })
    );

  const { error } = await cloturer(lue, echec);
  if (!error) return;
  console.error("[lecture] enregistrement échoué", error);
  if (!lue) return;
  // Le résultat n'a pas pu être rangé : on le dit, plutôt que de laisser le document « en cours ».
  const { error: second } = await cloturer(
    null,
    new LectureError("La lecture n'a pas pu être enregistrée. Réessayez.", error.message, true)
  );
  if (second) console.error("[lecture] échec non enregistré", second);
}

function decrire(nom: string, lue: Analyse | null, echec: LectureError | null, mode: Mode): string {
  if (!lue) return `La lecture du document « ${nom} » a échoué. ${echec?.human ?? ""}`.trim();
  const labels = lue.pieces.map((piece) => pieceDefinition(piece.type).label);
  const lecteur = mode === "ia" ? "par une IA, à la demande d'une personne" : "sur notre serveur";
  return `Document « ${nom} » lu ${lecteur} : ${labels.length > 0 ? labels.join(", ") : "aucune pièce connue reconnue"}.`;
}

function detailler(lue: Analyse | null, echec: LectureError | null): Record<string, unknown> {
  if (!lue) return { erreur: echec?.technical.slice(0, 1000) ?? null };
  return {
    pages: lue.source.pages.map(({ numero, methode, confiance }) => ({ numero, methode, confiance })),
    pieces: lue.pieces.map(({ type, certitude, score, regle, champs }) => ({
      type,
      certitude,
      score,
      regle,
      informations_trouvees: champs.map(({ cle }) => cle),
    })),
  };
}
