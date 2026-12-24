import { z } from "zod";
import { CHAMP_CLES, PIECE_CODES } from "./pieces";

/** Ce que la lecture d'un fichier produit. Un même fichier peut contenir plusieurs pièces. */
export const LectureSchema = z.object({
  pieces: z.array(
    z.object({
      type: z.enum(PIECE_CODES),
      certitude: z.enum(["elevee", "moyenne", "faible"]),
      lisible: z.boolean(),
      signature: z.enum(["presente", "absente", "indeterminee"]),
      date_document: z.string().nullable(),
      date_expiration: z.string().nullable(),
      informations: z.array(z.object({ cle: z.enum(CHAMP_CLES), valeur: z.string() })),
    })
  ),
});

export type Lecture = z.infer<typeof LectureSchema>;
export type PieceLue = Lecture["pieces"][number];
