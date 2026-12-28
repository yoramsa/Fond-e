import { dossierEquipe } from "@/lib/dossiers";
import { preparerStatuts } from "@/lib/engine/statuts/preparer";
import { fichierRelu, refuser } from "@/lib/statuts-word";

/** Le projet de statuts en Word, réservé à l'équipe. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [charge] = await dossierEquipe(id);
  if (!charge) return refuser("Dossier introuvable.", 404);
  return fichierRelu(request, preparerStatuts(charge.dossier, charge.evaluation));
}
