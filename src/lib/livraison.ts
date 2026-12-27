import type { EvaluationDossier } from "@/lib/engine/evaluation";

export type Livraison = { siren: string | null; fichiers: { id: string; label: string }[] };

const REMIS = { kbis: "le Kbis", statuts_signes: "les statuts signés" } as const;

/** Ce qui est remis au cabinet une fois la société créée. Rien tant que son Kbis n'est pas accepté. */
export function livraison({ attentes, documents }: Pick<EvaluationDossier, "attentes" | "documents">): Livraison | null {
  const retenu = (code: string) => attentes.find((attente) => attente.code === code)?.documentId ?? null;
  const kbis = retenu("kbis");
  if (!kbis) return null;
  const siren = documents
    .find(({ id }) => id === kbis)
    ?.pieces.filter(({ type }) => type === "extrait_kbis")
    .flatMap(({ champs }) => champs)
    .find(({ cle }) => cle === "siren")?.valeur;
  return {
    siren: siren?.replace(/\s/g, "\u00a0") ?? null,
    fichiers: Object.entries(REMIS).flatMap(([code, label]) => {
      const id = retenu(code);
      return id ? [{ id, label }] : [];
    }),
  };
}
