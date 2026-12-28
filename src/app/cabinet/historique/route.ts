import { avec, requireCabinetMember } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import { raconterHistorique, type SuiteHistorique } from "@/lib/historique";
import { lireHistorique } from "@/lib/repertoire";
import { createClient } from "@/lib/supabase/server";

const GENRES = ["client", "societe", "dossier"] as const;

/** L'historique d'une fiche, demandé seulement quand il arrive à l'écran. La base ne rend que celui du cabinet. */
export async function GET(request: Request) {
  const parametres = new URL(request.url).searchParams;
  const genre = GENRES.find((connu) => connu === parametres.get("genre"));
  const id = parametres.get("id") ?? "";
  if (!genre || !isUuid(id)) return new Response("Demande invalide.", { status: 400 });
  const [, { faits, suite }] = await avec(requireCabinetMember(), lireHistorique(await createClient(), { genre, id }, parametres.get("avant") ?? undefined));
  return Response.json({ faits: raconterHistorique(faits), suite } satisfies SuiteHistorique, { headers: { "Cache-Control": "private, no-store" } });
}
