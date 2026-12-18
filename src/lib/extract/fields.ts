// Mêmes clés que lib/facts/schema.ts (recopiées pour garder ce module sans dépendance, testable seul).
const FACT_KEYS = {
  SOCIETE_NOM: "societe.nom",
  SOCIETE_ACTIVITE: "societe.activite",
  SIEGE_ADRESSE: "siege.adresse",
  SIEGE_CODE_POSTAL: "siege.code_postal",
  SIEGE_VILLE: "siege.ville",
  CAPITAL_MONTANT: "capital.montant",
  CAPITAL_LIBERE: "capital.libere",
  CAPITAL_NOMBRE_ACTIONS: "capital.nombre_actions",
  CAPITAL_VALEUR_NOMINALE: "capital.valeur_nominale",
  PRESIDENT_NOM: "president.nom",
  CLOTURE_EXERCICE: "exercice.cloture",
} as const;

export const ASSOCIE_KEYS = {
  PRENOM: "associe.0.prenom",
  NOM: "associe.0.nom",
  NAISSANCE_DATE: "associe.0.date_naissance",
  NAISSANCE_LIEU: "associe.0.lieu_naissance",
  NATIONALITE: "associe.0.nationalite",
  NOM_COMPLET: "associe.0.nom_complet",
  ADRESSE: "associe.0.adresse",
  CODE_POSTAL: "associe.0.code_postal",
  VILLE: "associe.0.ville",
  APPORT: "associe.0.apport",
} as const;

export type Found = { key: string; value: string };
export type PieceText = { id: string; name: string; kind: string; text: string };
export type Proposal = { key: string; value: string; pieceId: string; sources: string[]; conflict: { value: string; sources: string[] }[] };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const clean = (s: string) => s.split(/\.\s/)[0].trim().replace(/[\s.;,]+$/, "");
const title = (s: string) => clean(s).toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

export function amount(raw: string): string | null {
  const n = Number(raw.replace(/[\s\u00a0\u202f]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? String(n) : null;
}

const ADDRESS = /(\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?:rue|avenue|av\.|boulevard|bd|place|all[ée]e|impasse|chemin|quai|route|cours|passage)\b[^,\n]*?),\s*(\d{5})\s+([\p{L}' -]+?)(?=[.,;\n]|$)/iu;
const MONEY = /([\d][\d\s\u00a0\u202f.,]*)\s*(?:€|euros?\b)/i;

/** Lit les informations utiles dans le texte d'une pièce, ligne par ligne, sans rien deviner. */
export function extractFields(text: string, pieceKind: string): Found[] {
  const out: Found[] = [];
  const add = (key: string, value: string | null | undefined) => {
    if (value && value.trim()) out.push({ key, value: value.trim() });
  };
  const identity = pieceKind.startsWith("identite");

  // Les intitulés connus commencent une nouvelle ligne, même si le texte a été lu d'un seul bloc.
  const LABELS = /\s+(?=(?:nom|pr[ée]noms?|nationalit[ée]|apport|domicile|demeurant|soci[ée]t[ée]|d[ée]nomination(?: sociale)?|activit[ée]|objet social|pr[ée]sidente?|associ[ée]e? unique|capital social|nombre d.actions|valeur nominale|cl[ôo]ture|n[ée]\(?e?\)? le)(?!\p{L})[^:\n]{0,30}[:\d])/iu;
  const lines = text.split("\n").flatMap((l) => l.split(LABELS)).flatMap((l) => l.split(/(?<=\.)\s+(?=\p{Lu}[\p{L}' ]{1,40}\s*:)/u));
  for (const line of lines) {
    const l = fold(line);
    const after = (re: RegExp) => {
      const m = line.match(re);
      return m ? clean(m[m.length - 1]) : null;
    };

    if (/^(societe|denomination( sociale)?)\s*:/.test(l)) add(FACT_KEYS.SOCIETE_NOM, after(/:\s*(.+)$/));
    if (/^(activite|objet social)\s*:/.test(l)) add(FACT_KEYS.SOCIETE_ACTIVITE, after(/:\s*(.+)$/));

    if (/demeurant|^domicile\s*:|adresse personnelle/.test(l)) {
      const m = line.match(ADDRESS);
      if (m) {
        add(ASSOCIE_KEYS.ADRESSE, clean(m[1]));
        add(ASSOCIE_KEYS.CODE_POSTAL, m[2]);
        add(ASSOCIE_KEYS.VILLE, title(m[3]));
      }
    } else if (/siege|domiciliation/.test(l)) {
      const m = line.match(ADDRESS);
      if (m) {
        add(FACT_KEYS.SIEGE_ADRESSE, clean(m[1]));
        add(FACT_KEYS.SIEGE_CODE_POSTAL, m[2]);
        add(FACT_KEYS.SIEGE_VILLE, title(m[3]));
      }
    }

    if (/capital social\s*(:|de\b)/.test(l)) {
      const m = line.slice(l.indexOf("capital social")).match(MONEY);
      if (m) add(FACT_KEYS.CAPITAL_MONTANT, amount(m[1]));
    }
    if (pieceKind === "attestation_depot_capital" && /atteste|recu|depot/.test(l)) {
      const m = line.match(MONEY);
      if (m) add(FACT_KEYS.CAPITAL_LIBERE, amount(m[1]));
    }
    if (/^apport[^:]*:/.test(l)) {
      const m = line.match(MONEY);
      if (m) add(ASSOCIE_KEYS.APPORT, amount(m[1]));
    }
    if (/nombre d.actions\s*:/.test(l)) add(FACT_KEYS.CAPITAL_NOMBRE_ACTIONS, amount(after(/:\s*([\d\s.,]+)/) ?? ""));
    if (/valeur nominale[^:]*:/.test(l)) {
      const m = line.slice(line.indexOf(":")).match(/([\d][\d\s.,]*)/);
      if (m) add(FACT_KEYS.CAPITAL_VALEUR_NOMINALE, amount(m[1]));
    }
    if (/^(presidente?|associee? unique et presidente?|president designe)\s*:/.test(l)) add(FACT_KEYS.PRESIDENT_NOM, title(after(/:\s*(.+)$/) ?? ""));
    if (/^associee? unique( et presidente?)?\s*:/.test(l)) add(ASSOCIE_KEYS.NOM_COMPLET, title(after(/:\s*(.+)$/) ?? ""));
    if (/cloture[^:]*:/.test(l)) add(FACT_KEYS.CLOTURE_EXERCICE, after(/:\s*(.+)$/));

    const nat = l.match(/(?:^|\s)nationalite\s*:\s*([a-z' -]+)/);
    if (nat) add(ASSOCIE_KEYS.NATIONALITE, title(line.slice(line.length - nat[1].length).trim()));
    if (identity) {
      const field = (re: RegExp) => {
        const m = l.match(re);
        return m ? clean(line.slice(m.index! + m[0].length)) : null;
      };
      const nom = field(/(?:^|\s)nom(?: de naissance)?(?: \/ surname)?\s*:\s*/);
      if (nom) add(ASSOCIE_KEYS.NOM, title(nom.split(/\s{2,}|\s+(?=pr[ée]nom)/i)[0]));
      const prenom = field(/(?:^|\s)prenoms?(?:\(s\))?\s*:\s*/);
      if (prenom) add(ASSOCIE_KEYS.PRENOM, title(prenom.split(/[,\s]+/)[0]));
      const lieu = field(/lieu de naissance\s*:\s*/);
      if (lieu) add(ASSOCIE_KEYS.NAISSANCE_LIEU, title(lieu.replace(/\(\s*\d+\s*\)/g, "").trim()));
      const born = line.match(/[nN][ée]\(?e?\)?\s+le\s*:?\s*(\d{2})[/.-](\d{2})[/.-](\d{4})(?:\s+[àa]\s+([\p{L}' -]+?))?(?=\s+\p{Lu}{2,}\b|\s*\(|[.,;\n]|$)/u);
      if (born) {
        add(ASSOCIE_KEYS.NAISSANCE_DATE, `${born[3]}-${born[2]}-${born[1]}`);
        if (born[4]) add(ASSOCIE_KEYS.NAISSANCE_LIEU, title(born[4]));
      }
    }
  }
  return out;
}

/** Regroupe ce qui a été trouvé dans toutes les pièces ; des valeurs différentes pour un même champ sont signalées, jamais tranchées. */
export function mergeProposals(pieces: PieceText[]): Map<string, Proposal> {
  const byKey = new Map<string, Map<string, { pieceId: string; sources: string[] }>>();
  for (const piece of pieces) {
    for (const f of extractFields(piece.text, piece.kind)) {
      const values = byKey.get(f.key) ?? new Map();
      const norm = fold(f.value);
      const entry = values.get(norm) ?? { pieceId: piece.id, sources: [], value: f.value };
      if (!entry.sources.includes(piece.name)) entry.sources.push(piece.name);
      values.set(norm, entry);
      byKey.set(f.key, values);
    }
  }
  const result = new Map<string, Proposal>();
  for (const [key, values] of byKey) {
    const list = [...values.values()] as { pieceId: string; sources: string[]; value: string }[];
    result.set(key, {
      key,
      value: list[0].value,
      pieceId: list[0].pieceId,
      sources: list[0].sources,
      conflict: list.length > 1 ? list.map((v) => ({ value: v.value, sources: v.sources })) : [],
    });
  }
  return result;
}
