import { test } from "node:test";
import assert from "node:assert/strict";
import PizZip from "pizzip";
import { safeExtractZip } from "../../src/lib/import/safeExtractZip.ts";

function buildZip(files: Record<string, string>): Buffer {
  const zip = new PizZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  return zip.generate({ type: "nodebuffer" });
}

test("extrait les entrées d'une archive ZIP normale", () => {
  const result = safeExtractZip(buildZip({ "a.txt": "contenu a", "b.txt": "contenu b" }));
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.entries.length, 2);
    assert.deepEqual(
      result.entries.map((e) => e.filename).sort(),
      ["a.txt", "b.txt"]
    );
  }
});

test("ne garde que le nom de fichier final, jamais le chemin complet de l'entrée", () => {
  const result = safeExtractZip(buildZip({ "sous-dossier/piece.txt": "contenu" }));
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.entries[0].filename, "piece.txt");
  }
});

test("refuse une archive vide", () => {
  const result = safeExtractZip(buildZip({}));
  assert.equal(result.ok, false);
});

test("refuse une archive avec trop d'entrées", () => {
  const files: Record<string, string> = {};
  for (let i = 0; i < 150; i++) files[`f${i}.txt`] = "x";
  const result = safeExtractZip(buildZip(files));
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /maximum/);
});

test("refuse un fichier corrompu plutôt que de lever une exception", () => {
  const result = safeExtractZip(Buffer.from("pas une archive zip"));
  assert.equal(result.ok, false);
});
