/**
 * Principe validé : mieux vaut une information non reconnue qu'une information
 * fausse acceptée. On abîme les documents fictifs comme un mauvais scan : mots
 * mal lus (confiance basse) ou perdus. Aucune valeur fausse ne doit passer sans doute.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import { CONFIANCE_VALEUR_MIN } from "../src/lib/engine/regles/controles";
import { CHAMPS, type ChampCle } from "../src/lib/engine/pieces";
import type { TexteDocument } from "../src/lib/engine/texte";
import { rapprocher } from "../src/lib/engine/valeurs";
import { CORPUS } from "./corpus";
import { htmlEnTexte } from "./outils";

const ESSAIS = 25;

/** Hasard reproductible : un échec se rejoue à l'identique. */
function hasard(graine: number): () => number {
  let etat = graine;
  return () => {
    etat = (etat * 1664525 + 1013904223) % 4294967296;
    return etat / 4294967296;
  };
}

function abimer(texte: TexteDocument, tirer: () => number): TexteDocument {
  const lignes = (page: TexteDocument["pages"][number]) =>
    page.lignes.map(({ texte: ligne }) => {
      const mots = ligne
        .split(" ")
        .map((mot) => {
          if (tirer() > 0.08 || !mot) return { texte: mot, confiance: 95 };
          const position = Math.floor(tirer() * mot.length);
          const lu = /\d/.test(mot[position]!) ? String(Math.floor(tirer() * 10)) : "o";
          return { texte: mot.slice(0, position) + lu + mot.slice(position + 1), confiance: 45 };
        });
      return { texte: mots.map((mot) => mot.texte).join(" "), confiance: 90, mots };
    });
  return { ...texte, pages: texte.pages.map((page) => ({ ...page, methode: "ocr", lignes: lignes(page) })) };
}

for (const { nom, html, attendu } of CORPUS) {
  test(`prudence : ${nom}`, () => {
    for (let essai = 1; essai <= ESSAIS; essai += 1) {
      const { pieces } = analyserTexte(abimer(htmlEnTexte(html), hasard(essai)), "test");
      for (const piece of pieces.filter(({ certitude }) => certitude === "elevee")) {
        const modele = attendu.filter(({ type }) => type === piece.type);
        assert.ok(modele.length > 0, `essai ${essai} : « ${piece.type} » reconnu à tort sans doute`);
        for (const { cle, valeur, confiance, certifiee, fragile, autres } of piece.champs) {
          const justes = modele.flatMap(({ champs }) => (champs as Partial<Record<ChampCle, string>>)[cle] ?? []);
          if (justes.length === 0 || autres.length > 0 || fragile) continue;
          if (justes.some((juste) => rapprocher(CHAMPS[cle].type, juste, valeur) !== "different")) continue;
          assert.ok(
            !certifiee && confiance !== null && confiance < CONFIANCE_VALEUR_MIN,
            `essai ${essai} : ${cle} = « ${valeur} » (confiance ${confiance}) au lieu de « ${justes.join(" / ")} »`
          );
        }
      }
    }
  });
}
