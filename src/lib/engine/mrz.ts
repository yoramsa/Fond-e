import { parse } from "mrz";
import type { Occurrence, TexteIndexe } from "./texte";
import type { ChampCle } from "./pieces";

export type LectureMrz = {
  occurrence: Occurrence;
  /** Clés de contrôle des dates exactes. Aucune clé ne protège le nom. */
  valide: boolean;
  valeurs: Partial<Record<ChampCle, string>>;
};

const LONGUEURS: readonly (readonly [longueur: number, lignes: number])[] = [
  [44, 2],
  [36, 2],
  [30, 3],
];

function dateMrz(brut: string | null | undefined, avenir: boolean, aujourdhui: Date): string | undefined {
  if (!brut || !/^\d{6}$/.test(brut)) return undefined;
  const annee = Number(brut.slice(0, 2));
  const siecle = avenir || annee <= aujourdhui.getUTCFullYear() % 100 ? 2000 : 1900;
  return `${brut.slice(4, 6)}/${brut.slice(2, 4)}/${siecle + annee}`;
}

/**
 * Lit la bande de lecture optique d'une pièce d'identité. Ses clés de contrôle
 * prouvent que les dates sont lues sans erreur.
 */
export function lireMrz(texte: TexteIndexe, aujourdhui: Date = new Date()): LectureMrz | null {
  const candidates = texte
    .chercher(/^[a-z0-9<][a-z0-9< ]{25,50}$/m)
    .map((occurrence) => ({
      occurrence,
      ligne: occurrence.valeur.toUpperCase().replace(/ /g, ""),
    }))
    .filter(({ ligne }) => /<|\d{5}/.test(ligne));

  let meilleure: LectureMrz | null = null;
  for (const [longueur, nombre] of LONGUEURS) {
    for (let debut = 0; debut + nombre <= candidates.length; debut += 1) {
      const groupe = candidates.slice(debut, debut + nombre);
      if (groupe.some(({ ligne }) => Math.abs(ligne.length - longueur) > 2)) continue;
      // L'OCR ajoute ou oublie des chevrons de remplissage : on rétablit la longueur.
      const lignes = groupe.map(({ ligne }) => ligne.slice(0, longueur).padEnd(longueur, "<"));
      let resultat;
      try {
        resultat = parse(lignes, { autocorrect: true });
      } catch {
        continue;
      }
      const { fields, details } = resultat;
      const valide = ["birthDateCheckDigit", "expirationDateCheckDigit"].every((cle) =>
        details.some(({ field, valid }) => field === cle && valid)
      );
      if (!fields.lastName || (meilleure?.valide && !valide)) continue;
      meilleure = {
        occurrence: {
          debut: groupe[0]!.occurrence.debut,
          fin: groupe.at(-1)!.occurrence.fin,
          valeur: lignes.join(" "),
        },
        valide,
        valeurs: {
          nom: fields.lastName,
          prenoms: fields.firstName ?? undefined,
          date_naissance: dateMrz(fields.birthDate, false, aujourdhui),
          date_expiration: dateMrz(fields.expirationDate, true, aujourdhui),
        },
      };
      if (valide) return meilleure;
    }
  }
  return meilleure;
}
