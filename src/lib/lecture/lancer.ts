import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logEvent } from "@/lib/engine/audit";
import type { Lecture } from "@/lib/engine/lecture";
import { pieceDefinition } from "@/lib/engine/pieces";
import { LectureError } from "./erreurs";
import { lectureConfiguree, lireFichier } from "./lire";
import { preparerFichier } from "./preparer";

type Contexte = { supabase: SupabaseClient; userId: string; cabinetId: string };

/**
 * Réserve la lecture d'un document puis la fait après la réponse, sans bloquer
 * l'utilisateur. Rejouable : la réservation en base empêche deux lectures simultanées.
 */
export async function lancerLecture(
  contexte: Contexte,
  documentId: string
): Promise<"lancee" | "ignoree" | "non_configuree"> {
  if (!lectureConfiguree()) return "non_configuree";

  const { data: attempt, error } = await contexte.supabase.rpc("start_document_analysis", {
    p_document_id: documentId,
  });
  if (error) {
    console.error("[lecture] réservation échouée", error);
    return "ignoree";
  }
  if (typeof attempt !== "number") return "ignoree";

  after(() => executer(contexte, documentId, attempt));
  return "lancee";
}

async function executer(contexte: Contexte, documentId: string, attempt: number): Promise<void> {
  const { supabase, userId, cabinetId } = contexte;
  const debut = Date.now();

  const { data: document } = await supabase
    .from("documents")
    .select("dossier_id, storage_path, original_filename")
    .eq("id", documentId)
    .maybeSingle();

  let lecture: Lecture | null = null;
  let technique: Record<string, unknown> = {};
  let echec: LectureError | null = null;
  try {
    if (!document) throw new Error("Document introuvable au moment de la lecture");
    const { data: blob, error } = await supabase.storage
      .from("documents")
      .download(document.storage_path);
    if (error || !blob) throw new Error(`Téléchargement : ${error?.message ?? "fichier vide"}`);
    const contenu = await preparerFichier(Buffer.from(await blob.arrayBuffer()));
    ({ lecture, technique } = await lireFichier(contenu));
  } catch (error) {
    echec =
      error instanceof LectureError
        ? error
        : new LectureError(
            "La lecture n'a pas abouti. Réessayez.",
            error instanceof Error ? error.message : String(error),
            true
          );
  }

  const { data: enregistree, error: finishError } = await supabase.rpc("finish_document_analysis", {
    p_document_id: documentId,
    p_attempt: attempt,
    p_result: lecture,
    p_error: echec?.human ?? null,
    p_retryable: echec?.retryable ?? false,
  });
  if (finishError) console.error("[lecture] enregistrement échoué", finishError);
  if (!document) return;

  // Le journal est définitif : on y met les types reconnus, jamais les données personnelles lues.
  const commun = {
    document_id: documentId,
    essai: attempt,
    duree_ms: Date.now() - debut,
    resultat_enregistre: enregistree === true,
    ...(finishError ? { erreur_enregistrement: finishError.message } : {}),
  };
  const nom = document.original_filename;
  const labels = lecture?.pieces.map((piece) => pieceDefinition(piece.type).label) ?? [];
  await logEvent(supabase, {
    cabinetId,
    dossierId: document.dossier_id,
    actorUserId: userId,
    ...(echec
      ? {
          category: "systeme",
          eventType: "document_lecture_echouee",
          messageHuman: `La lecture du document « ${nom} » a échoué. ${echec.human}`,
          detail: { ...commun, erreur: echec.technical.slice(0, 1000) },
        }
      : {
          category: "metier",
          eventType: "document_lu",
          messageHuman:
            labels.length > 0
              ? `Document « ${nom} » lu : ${labels.join(", ")}.`
              : `Document « ${nom} » lu : aucune pièce connue reconnue.`,
          detail: {
            ...commun,
            ...technique,
            pieces: lecture?.pieces.map(({ type, certitude, lisible, signature }) => ({
              type,
              certitude,
              lisible,
              signature,
            })),
          },
        }),
  });
}
