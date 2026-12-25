import { identifier, intervenant } from "@/lib/auth/guards";
import { memeOrigine } from "@/lib/auth/origine";
import { isUuid } from "@/lib/engine/documents";
import type { DemandeLecture, ReponseLecture } from "@/lib/lecture-demande";
import { lancerLecture, type Contexte } from "@/lib/lecture/lancer";
import { clientAnonyme } from "@/lib/supabase/anonyme";

/**
 * Seul point d'entrée du moteur de lecture. Lui seul embarque l'OCR, les lecteurs
 * PDF et l'IA facultative : le reste de l'application ne fait que demander une lecture.
 */
export const maxDuration = 300;

function repondre(reponse: ReponseLecture, status: number): Response {
  return Response.json(reponse, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  // Une page extérieure ne doit pas pouvoir agir avec la session de la personne.
  if (!memeOrigine(request.headers)) return repondre({ success: false, error: "Demande refusée." }, 403);

  const demande = (await request.json().catch(() => null)) as Partial<DemandeLecture> | null;
  const contexte = await identifierDemandeur(demande?.jeton);
  if (!contexte) return repondre({ success: false, error: "Votre session a expiré. Reconnectez-vous." }, 401);

  const documentId = demande?.documentId;
  const mode = demande?.mode;
  // L'aide d'une IA ne peut être demandée que par une personne connectée.
  if (
    typeof documentId !== "string" ||
    !isUuid(documentId) ||
    (mode !== "locale" && (mode !== "ia" || contexte.userId === null))
  ) {
    return repondre({ success: false, error: "Demande invalide." }, 400);
  }

  switch (await lancerLecture(contexte, documentId, mode)) {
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

/** Le client est reconnu par son lien, que la base vérifie ; les autres, par leur session. */
async function identifierDemandeur(jeton: unknown): Promise<Contexte | null> {
  if (typeof jeton === "string") return { supabase: clientAnonyme(), userId: null, jeton };
  const personne = await identifier();
  return intervenant(personne) ? { supabase: personne.supabase, userId: personne.user.id } : null;
}
