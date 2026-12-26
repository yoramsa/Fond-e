import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { preparerStatuts } from "@/lib/engine/statuts/preparer";
import { ecrireWord } from "@/lib/statuts-word";

/**
 * Le projet de statuts en Word, réservé à l'équipe. `empreinte` désigne le texte relu à l'écran :
 * si le dossier a changé depuis, rien n'est donné, pour ne jamais ranger un texte que personne n'a relu.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  const refus = (texte: string, status: number) => new Response(texte, { status, headers: { "Cache-Control": "no-store" } });
  if (!charge) return refus("Dossier introuvable.", 404);

  const projet = preparerStatuts(charge.dossier, charge.evaluation);
  if (!projet.pret || new URL(request.url).searchParams.get("empreinte") !== projet.empreinte) {
    return refus("Le dossier a changé depuis votre lecture. Relisez le projet mis à jour.", 409);
  }
  const fichier = await ecrireWord(projet.paragraphes);
  return new Response(fichier, {
    headers: {
      "Content-Type": fichier.type,
      "Content-Disposition": `attachment; filename="projet-de-statuts.docx"; filename*=UTF-8''${encodeURIComponent(projet.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
