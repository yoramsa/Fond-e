import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { estActe, preparerActe } from "@/lib/engine/statuts/actes";
import { fichierRelu, refuser } from "@/lib/statuts-word";

/** Un acte préparé par Légalgo, en Word, réservé à l'équipe. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; code: string }> }) {
  const { id, code } = await params;
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (charge?.dossier.formality_type !== "creation_sasu" || !estActe(code)) return refuser("Document introuvable.", 404);
  return fichierRelu(request, preparerActe(code, charge.dossier, charge.evaluation));
}
