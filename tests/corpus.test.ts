import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import { CHAMPS, type ChampCle } from "../src/lib/engine/pieces";
import { rapprocher } from "../src/lib/engine/valeurs";
import { CORPUS } from "./corpus";
import { htmlEnTexte } from "./outils";

for (const { nom, html, attendu } of CORPUS) {
  test(`corpus : ${nom}`, () => {
    const { pieces } = analyserTexte(htmlEnTexte(html), "test");
    assert.deepEqual(pieces.map(({ type }) => type), attendu.map(({ type }) => type));
    attendu.forEach(({ champs }, index) => {
      for (const [cle, valeur] of Object.entries(champs) as [ChampCle, string][]) {
        const lu = pieces[index]!.champs.find((champ) => champ.cle === cle);
        assert.ok(lu, `${cle} non trouvé, attendu « ${valeur} »`);
        assert.equal(rapprocher(CHAMPS[cle].type, valeur, lu.valeur), "identique", `${cle} : « ${lu.valeur} »`);
        assert.ok(lu.page >= 1 && lu.extrait && lu.regle.id, `${cle} sans provenance`);
      }
    });
  });
}
