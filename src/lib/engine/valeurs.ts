import { normaliser } from "./texte";

/** Mise en forme et comparaison des valeurs lues : montants, dates, noms, adresses. */
export type TypeValeur = "texte" | "montant" | "date" | "entier" | "nom" | "adresse" | "oui_non" | "siren";

const MOIS: Record<string, number> = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8,
  septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};

function dateIso(annee: number, mois: number, jour: number): string | null {
  const date = new Date(Date.UTC(annee, mois - 1, jour));
  const exacte =
    date.getUTCFullYear() === annee && date.getUTCMonth() === mois - 1 && date.getUTCDate() === jour;
  return exacte && annee >= 1900 && annee <= 2100 ? date.toISOString().slice(0, 10) : null;
}

function lireDate(brut: string): string | null {
  const texte = normaliser(brut);
  const chiffres = /(\d{1,2})\s?[/. -]\s?(\d{1,2})\s?[/. -]\s?(\d{4})/.exec(texte);
  if (chiffres) return dateIso(Number(chiffres[3]), Number(chiffres[2]), Number(chiffres[1]));
  const lettres = /(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/.exec(texte);
  const mois = lettres ? MOIS[lettres[2]!] : undefined;
  if (lettres && mois) return dateIso(Number(lettres[3]), mois, Number(lettres[1]));
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  return iso ? dateIso(Number(iso[1]), Number(iso[2]), Number(iso[3])) : null;
}

/** Montant en centimes, sous forme de texte. */
function lireMontant(brut: string): string | null {
  const trouve = /(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,(\d{1,2}))?/.exec(normaliser(brut));
  if (!trouve) return null;
  const euros = Number(trouve[1]!.replace(/[ .]/g, ""));
  const centimes = Number((trouve[2] ?? "").padEnd(2, "0"));
  return String(euros * 100 + centimes);
}

const UNITES: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30,
  quarante: 40, cinquante: 50, soixante: 60,
};

/** Nombre écrit en lettres à la fin d'un texte normalisé : « deux mille cinq cents » → 2500. */
export function nombreEnLettres(texte: string): number | null {
  const mots = texte.split(/[^a-z]+/).filter(Boolean);
  while (mots.length > 0 && /^(?:euros?|actions?|annees?|ans)$/.test(mots.at(-1)!)) mots.pop();
  const suite: string[] = [];
  while (mots.length > 0 && (UNITES[mots.at(-1)!] || /^(?:cents?|mille|millions?|et|vingts)$/.test(mots.at(-1)!))) {
    suite.unshift(mots.pop()!);
  }
  while (suite[0] === "et") suite.shift();
  if (suite.length === 0) return null;
  let total = 0;
  let groupe = 0;
  for (const mot of suite) {
    if (mot === "et") continue;
    if (/^vingts?$/.test(mot) && groupe % 100 === 4) groupe += 76;
    else if (/^cents?$/.test(mot)) groupe = Math.floor(groupe / 100) * 100 + (groupe % 100 || 1) * 100;
    else if (mot === "mille") {
      total += (groupe || 1) * 1000;
      groupe = 0;
    } else if (/^millions?$/.test(mot)) {
      total += (groupe || 1) * 1_000_000;
      groupe = 0;
    } else groupe += UNITES[mot] ?? 0;
  }
  return total + groupe || null;
}

const EN_LETTRES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function moinsDeMille(n: number, final: boolean): string {
  const centaines = Math.floor(n / 100);
  const reste = n % 100;
  const mots: string[] = [];
  if (centaines > 0) mots.push(`${centaines > 1 ? `${EN_LETTRES[centaines]!} ` : ""}cent${centaines > 1 && reste === 0 && final ? "s" : ""}`);
  if (reste > 0 && reste < 17) mots.push(EN_LETTRES[reste]!);
  else if (reste >= 17) {
    const dizaine = Math.floor(reste / 10);
    // Soixante-dix et quatre-vingt-dix comptent à partir de dix.
    const unite = dizaine === 7 || dizaine === 9 ? (reste % 10) + 10 : reste % 10;
    const base = DIZAINES[dizaine]!;
    if (unite === 0) mots.push(dizaine === 8 && final ? `${base}s` : base);
    else if ((unite === 1 || unite === 11) && dizaine < 8) mots.push(`${base} et ${EN_LETTRES[unite]!}`);
    else mots.push(`${base}-${unite < 17 ? EN_LETTRES[unite]! : `dix-${EN_LETTRES[unite - 10]!}`}`);
  }
  return mots.join(" ");
}

/** Nombre entier écrit en toutes lettres, jusqu'à 999 999 999 : 2500 → « deux mille cinq cents ». */
export function enLettres(n: number): string {
  if (n === 0) return EN_LETTRES[0]!;
  const [millions, milliers, unites] = [Math.floor(n / 1_000_000), Math.floor(n / 1000) % 1000, n % 1000];
  return [
    millions > 0 ? `${moinsDeMille(millions, true)} million${millions > 1 ? "s" : ""}` : "",
    milliers > 0 ? `${milliers > 1 ? `${moinsDeMille(milliers, false)} ` : ""}mille` : "",
    unites > 0 ? moinsDeMille(unites, true) : "",
  ].filter(Boolean).join(" ");
}

export function sirenValide(siren: string): boolean {
  if (!/^\d{9}$/.test(siren)) return false;
  const somme = [...siren].reduce((total, chiffre, index) => {
    const valeur = Number(chiffre) * (index % 2 === 1 ? 2 : 1);
    return total + (valeur > 9 ? valeur - 9 : valeur);
  }, 0);
  return somme % 10 === 0;
}

const CIVILITES = /\b(?:monsieur|madame|mademoiselle|mme|mlle|mr|m)\b\.?/g;

function motsNom(brut: string): string[] {
  return normaliser(brut)
    .replace(CIVILITES, " ")
    .split(/[^a-z]+/)
    .filter((mot) => mot.length > 1);
}

const ABREVIATIONS: Record<string, string> = {
  av: "avenue", ave: "avenue", bd: "boulevard", bld: "boulevard", bvd: "boulevard", r: "rue",
  pl: "place", ch: "chemin", chem: "chemin", all: "allee", imp: "impasse", rte: "route",
  fg: "faubourg", fbg: "faubourg", sq: "square", st: "saint", ste: "sainte",
};
const MOTS_VIDES = new Set(["de", "des", "du", "la", "le", "les", "l", "d", "a", "et", "cedex", "france"]);

function motsAdresse(brut: string): string[] {
  return normaliser(brut)
    .split(/[^a-z0-9]+/)
    .map((mot) => ABREVIATIONS[mot] ?? mot)
    .filter((mot) => mot && !MOTS_VIDES.has(mot));
}

/** Forme comparable d'une valeur, ou null si elle ne respecte pas son type. */
export function forme(type: TypeValeur, brut: string): string | null {
  switch (type) {
    case "date":
      return lireDate(brut);
    case "montant":
      return lireMontant(brut);
    case "entier": {
      const chiffres = brut.replace(/[^\d]/g, "");
      return chiffres ? String(Number(chiffres)) : null;
    }
    case "siren": {
      const chiffres = brut.replace(/\D/g, "").slice(0, 9);
      return chiffres.length === 9 ? chiffres : null;
    }
    case "nom": {
      const mots = motsNom(brut);
      return mots.length > 0 ? mots.join(" ") : null;
    }
    case "adresse": {
      const mots = motsAdresse(brut);
      return mots.length > 1 ? mots.join(" ") : null;
    }
    case "oui_non": {
      const mot = normaliser(brut);
      return mot === "oui" || mot === "non" ? mot : null;
    }
    case "texte":
      return normaliser(brut).replace(/[^a-z0-9]+/g, " ").trim() || null;
  }
}

/** Présentation d'une valeur à l'écran. */
export function presenter(type: TypeValeur, brut: string): string {
  const valeur = forme(type, brut);
  if (valeur === null) return brut.trim();
  if (type === "date") return valeur.split("-").reverse().join("/");
  if (type === "montant") {
    const euros = Number(valeur) / 100;
    return `${euros.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(euros) ? 0 : 2 })} €`;
  }
  if (type === "entier") return Number(valeur).toLocaleString("fr-FR");
  if (type === "siren") return valeur.replace(/(\d{3})(?=\d)/g, "$1 ");
  return brut.replace(/\s+/g, " ").trim();
}

function distance(a: string, b: string): number {
  let ligne = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j += 1) {
      suivante.push(
        Math.min(ligne[j]! + 1, suivante[j - 1]! + 1, ligne[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      );
    }
    ligne = suivante;
  }
  return ligne[b.length]!;
}

export type Rapprochement = "identique" | "proche" | "different";

function rapprocherMots(a: string[], b: string[]): Rapprochement {
  const [courts, longs] = a.length <= b.length ? [a, b] : [b, a];
  let approche = false;
  for (const mot of courts) {
    if (longs.includes(mot)) continue;
    // Un chiffre différent n'est jamais une simple faute de lecture à ignorer.
    if (mot.length > 3 && !/\d/.test(mot) && longs.some((autre) => distance(mot, autre) <= 1)) {
      approche = true;
      continue;
    }
    return "different";
  }
  return approche ? "proche" : "identique";
}

/** Compare deux valeurs de même nature. « proche » : à trancher par une personne. */
export function rapprocher(type: TypeValeur, a: string, b: string): Rapprochement {
  const formeA = forme(type, a);
  const formeB = forme(type, b);
  if (formeA === null || formeB === null) return "different";
  if (formeA === formeB) return "identique";

  if (type === "nom") {
    const motsA = formeA.split(" ");
    const motsB = formeB.split(" ");
    if (Math.min(motsA.length, motsB.length) < 2) return "different";
    return rapprocherMots(motsA, motsB);
  }
  if (type === "adresse") {
    const chiffres = (texte: string) => texte.split(" ").filter((mot) => /\d/.test(mot)).join(" ");
    if (chiffres(formeA) !== chiffres(formeB)) return "different";
    return rapprocherMots(formeA.split(" "), formeB.split(" "));
  }
  if (type === "texte") {
    const [serreA, serreB] = [formeA.replace(/ /g, ""), formeB.replace(/ /g, "")];
    if (serreA === serreB) return "identique";
    return Math.min(serreA.length, serreB.length) > 4 && distance(serreA, serreB) <= 1
      ? "proche"
      : "different";
  }
  return "different";
}
