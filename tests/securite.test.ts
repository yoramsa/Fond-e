import assert from "node:assert/strict";
import { test } from "node:test";
import { memeOrigine } from "../src/lib/auth/origine";
import { pageDeRetour } from "../src/lib/auth/suite";
import { ALLOWED_EXTENSIONS, mimeType } from "../src/lib/engine/documents";

test("après la connexion, on ne quitte jamais le site", () => {
  for (const adresse of [
    "//exemple.fr",
    "/\\exemple.fr",
    "/\t/exemple.fr",
    "/\n\\exemple.fr",
    "/./\\exemple.fr",
    "https://exemple.fr",
    "javascript:alert(1)",
    "exemple.fr",
    "",
    null,
    undefined,
  ]) {
    assert.equal(pageDeRetour(adresse), "/cabinet", String(adresse));
  }
});

test("après la connexion, on revient à la page demandée", () => {
  assert.equal(pageDeRetour("/cabinet/dossiers/1"), "/cabinet/dossiers/1");
  assert.equal(pageDeRetour("/console?x=1"), "/console?x=1");
});

test("une route d'API n'accepte que les demandes de nos pages", () => {
  const essai = (entetes: Record<string, string>) => memeOrigine(new Headers(entetes));
  assert.equal(essai({ host: "legalgo.fr", origin: "https://legalgo.fr" }), true);
  assert.equal(essai({ host: "localhost:3000", origin: "http://localhost:3000" }), true);
  assert.equal(essai({ host: "interne", "x-forwarded-host": "legalgo.fr", origin: "https://legalgo.fr" }), true);
  assert.equal(essai({ host: "legalgo.fr", origin: "https://exemple.fr" }), false);
  assert.equal(essai({ host: "legalgo.fr", origin: "https://legalgo.fr.exemple.fr" }), false);
  assert.equal(essai({ host: "legalgo.fr", origin: "null" }), false);
  assert.equal(essai({ host: "legalgo.fr" }), false);
});

test("chaque format accepté est rangé sous un type précis", () => {
  for (const extension of ALLOWED_EXTENSIONS) {
    assert.notEqual(mimeType(`Pièce.${extension.toUpperCase()}`), "application/octet-stream", extension);
  }
});
