import { avec } from "@/lib/auth/guards";
import { dossierCabinet } from "@/lib/dossiers";
import { isUuid } from "@/lib/engine/documents";
import { raconterSuivi, relever, type SuiteHistorique } from "@/lib/historique";
import { lireHistorique } from "@/lib/repertoire";
import { createClient } from "@/lib/supabase/server";

/** L'historique complet d'une formalité, demandé seulement quand on veut le lire. La base ne rend que celui du cabinet. */
export async function GET(request: Request) {
  const parametres = new URL(request.url).searchParams;
  const id = parametres.get("id") ?? "";
  if (!isUuid(id)) return new Response("Demande invalide.", { status: 400 });
  const [[charge], { faits, suite }] = await avec(dossierCabinet(id), lireHistorique(await createClient(), id, parametres.get("avant") ?? undefined));
  const recu: SuiteHistorique = charge ? { faits: raconterSuivi(faits, relever(charge), charge.dossier.formality_type), suite } : { faits: [], suite: null };
  return Response.json(recu, { headers: { "Cache-Control": "private, no-store" } });
}
