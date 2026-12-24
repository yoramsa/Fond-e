import type { DossierStateCode } from "@/lib/engine/evaluation";
import badge from "./badge.module.css";

export { badge };

export const BADGE_STYLE: Record<DossierStateCode, string | undefined> = {
  nouveau: badge.neutre,
  documents_recus: badge.neutre,
  lecture_en_cours: badge.neutre,
  a_completer: badge.attention,
  a_verifier: badge.attention,
  a_jour: badge.succes,
};
