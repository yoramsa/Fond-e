// Tests unitaires de la détection du type réel d'un fichier par
// signature binaire (lib/import/detectType.ts) — section 8 du cahier
// des charges : jamais se fier à l'extension ou au Content-Type déclaré.
import test from "node:test";
import assert from "node:assert/strict";
import PizZip from "pizzip";
import { detectRealType } from "../../src/lib/import/detectType.ts";

test("détecte un PDF par sa signature %PDF", () => {
  const buf = Buffer.from("%PDF-1.4\n%âãÏÓ\n1 0 obj\n<< >>\nendobj\n");
  assert.equal(detectRealType(buf), "pdf");
});

test("détecte un PNG par sa signature", () => {
  const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(detectRealType(buf), "png");
});

test("détecte un JPEG par sa signature", () => {
  const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
  assert.equal(detectRealType(buf), "jpg");
});

test("détecte un DOCX (conteneur ZIP avec word/document.xml)", () => {
  const zip = new PizZip();
  zip.file("word/document.xml", "<w:document></w:document>");
  const buf = zip.generate({ type: "nodebuffer" });
  assert.equal(detectRealType(buf), "docx");
});

test("détecte un XLSX (conteneur ZIP avec xl/workbook.xml)", () => {
  const zip = new PizZip();
  zip.file("xl/workbook.xml", "<workbook></workbook>");
  const buf = zip.generate({ type: "nodebuffer" });
  assert.equal(detectRealType(buf), "xlsx");
});

test("détecte une archive ZIP ordinaire", () => {
  const zip = new PizZip();
  zip.file("notes.txt", "bonjour");
  const buf = zip.generate({ type: "nodebuffer" });
  assert.equal(detectRealType(buf), "zip");
});

test("un .pdf renommé qui est en réalité un exécutable est détecté comme inconnu, jamais comme pdf", () => {
  const buf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // en-tête MZ (exécutable Windows)
  assert.equal(detectRealType(buf), "inconnu");
});

test("un fichier vide est détecté comme inconnu", () => {
  assert.equal(detectRealType(Buffer.alloc(0)), "inconnu");
});
