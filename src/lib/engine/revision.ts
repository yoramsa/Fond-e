import type { DossierSuivi } from "./demandes";
import type { EvaluationDossier } from "./evaluation";
import { champDefinition } from "./pieces";
import { MOIS_DOMICILE, PROLONGATION_CNI } from "./regles/controles";
import { forme } from "./valeurs";

/** Même si rien de daté n'est connu, un dossier est revu au bout de ce délai. */
const REVUE_MAX_JOURS = 90;

function decaler(iso: string, { jours = 0, mois = 0, annees = 0 }: { jours?: number; mois?: number; annees?: number }): string {
  const [annee, m, jour] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(annee + annees, m - 1 + mois, jour + jours)).toISOString().slice(0, 10);
}

/**
 * Le prochain jour où le temps qui passe peut, à lui seul, changer l'état d'un dossier : pièce qui expire,
 * justificatif trop ancien, lien du client terminé. D'ici là, seul un fait nouveau demande un calcul.
 * Un jour de trop ne coûte qu'un calcul ; `tests/revision.test.ts` vérifie qu'il n'en manque aucun.
 */
export function aRevoirLe(dossier: Pick<DossierSuivi, "liens_client">, evaluation: EvaluationDossier, aujourdhui: string): string {
  const dates = evaluation.documents.flatMap(({ pieces }) =>
    pieces.flatMap(({ champs }) =>
      champs.flatMap(({ cle, valeur }) => (valeur && champDefinition(cle).type === "date" ? (forme("date", valeur) ?? []) : []))
    )
  );
  const jours = [
    decaler(aujourdhui, { jours: REVUE_MAX_JOURS }),
    ...dates.flatMap((date) => [
      date,
      decaler(date, { jours: 1 }),
      // La fin du mois se décale de quelques jours, dans un sens ou dans l'autre.
      ...[-3, -2, -1, 0, 1, 2, 3, 4].map((jours) => decaler(date, { mois: MOIS_DOMICILE, jours })),
      ...[0, 1].map((jours) => decaler(date, { annees: PROLONGATION_CNI.annees, jours })),
    ]),
    ...dossier.liens_client.flatMap(({ revoque_le, expire_le }) =>
      revoque_le ? [] : [0, 1].map((jours) => decaler(expire_le.slice(0, 10), { jours }))
    ),
  ];
  return jours.filter((jour) => jour > aujourdhui).sort()[0]!;
}
