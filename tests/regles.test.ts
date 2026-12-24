import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import { empreinte, REGISTRE, sha, VERSIONS } from "../src/lib/engine/regles";
import { enTexte } from "./outils";

test("chaque règle est unique, documentée et sourcée", () => {
  assert.equal(new Set(REGISTRE.map(({ id }) => id)).size, REGISTRE.length);
  for (const { id, titre, description, source } of REGISTRE) {
    assert.ok(titre && description.length > 20 && source.texte, id);
  }
});

test("aucune règle modifiée sans nouvelle version", () => {
  for (const regle of REGISTRE) {
    const publiee = VERSIONS[regle.id]?.at(-1);
    const aide = `${regle.id} : augmentez sa version puis lancez « npm run regles -- "motif" »`;
    assert.equal(publiee?.version, regle.version, aide);
    assert.equal(publiee?.empreinte, empreinte(regle), aide);
    assert.equal(publiee?.code, sha(regle.code ?? ""), aide);
  }
  assert.equal(Object.keys(VERSIONS).length, REGISTRE.length, "Règle supprimée encore publiée");
});

test("chaque règle de reconnaissance reconnaît son texte type, et lui seul", () => {
  for (const { id, exemple } of REGISTRE) {
    if (!exemple) continue;
    const { pieces } = analyserTexte(enTexte(exemple.texte), "test");
    assert.deepEqual(pieces.map(({ type }) => type), [exemple.piece], id);
  }
});
