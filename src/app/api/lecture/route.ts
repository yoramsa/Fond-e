import { identifierMembre } from "@/lib/auth/guards";
import { memeOrigine } from "@/lib/auth/origine";
import { isUuid } from "@/lib/engine/documents";
import type { DemandeLecture, ReponseLecture } from "@/lib/lecture-demande";
import { lancerLecture } from "@/lib/lecture/lancer";

/**
 * Seul point d'entrée du moteur de lecture. Lui seul embarque l'OCR, les lecteurs
 * PDF et l'IA facultative : le reste de l'application ne fait que demander une lecture.
 */
export const maxDuration = 300;

function repondre(reponse: ReponseLecture, status: number): Response {
  return Response.json(reponse, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  // Une page extérieure ne doit pas pouvoir agir avec la session du cabinet.
  if (!memeOrigine(request.headers)) return repondre({ success: false, error: "Demande refusée." }, 403);

  const membre = await identifierMembre();
  if (typeof membre === "string") {
    return repondre({ success: false, error: "Votre session a expiré. Reconnectez-vous." }, 401);
  }

  const demande = (await request.json().catch(() => null)) as Partial<DemandeLecture> | null;
  const documentId = demande?.documentId;
  const mode = demande?.mode;
  if (typeof documentId !== "string" || !isUuid(documentId) || (mode !== "locale" && mode !== "ia")) {
    return repondre({ success: false, error: "Demande invalide." }, 400);
  }

  const { supabase, user, cabinetId } = membre;
  switch (await lancerLecture({ supabase, userId: user.id, cabinetId }, documentId, mode)) {
    case "lancee":
      return repondre({ success: true }, 202);
    case "ia_inutile":
      return repondre(
        { success: false, error: "La lecture sur notre serveur suffit pour ce document." },
        409
      );
    case "ignoree":
      return repondre(
        {
          success: false,
          error: "Lecture déjà faite, déjà en cours ou relancée trop de fois. Actualisez la page.",
        },
        409
      );
  }
}
