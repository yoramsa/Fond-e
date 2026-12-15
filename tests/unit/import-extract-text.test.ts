import { test } from "node:test";
import assert from "node:assert/strict";
import PizZip from "pizzip";
import { extractNativeText } from "../../src/lib/import/extractText.ts";

function buildDocxBuffer(text: string): Buffer {
  const zip = new PizZip();
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`
  );
  return zip.generate({ type: "nodebuffer" });
}

function buildXlsxBuffer(text: string): Buffer {
  const zip = new PizZip();
  zip.file(
    "xl/sharedStrings.xml",
    `<?xml version="1.0"?><sst><si><t>${text}</t></si></sst>`
  );
  return zip.generate({ type: "nodebuffer" });
}

test("extrait le texte natif d'un DOCX", () => {
  const result = extractNativeText(buildDocxBuffer("Capital social de 5000 euros"), "docx");
  assert.equal(result.method, "texte_natif");
  assert.match(result.text ?? "", /Capital social de 5000 euros/);
});

test("extrait le texte natif d'un XLSX (chaînes partagées)", () => {
  const result = extractNativeText(buildXlsxBuffer("Répartition du capital"), "xlsx");
  assert.equal(result.method, "texte_natif");
  assert.match(result.text ?? "", /Répartition du capital/);
});

test("un PDF est documenté comme non océrisé plutôt que simulé", () => {
  const result = extractNativeText(Buffer.from("%PDF-1.4"), "pdf");
  assert.equal(result.method, "ocr_non_disponible");
  assert.equal(result.text, null);
});

test("une image est documentée comme non océrisée", () => {
  const result = extractNativeText(Buffer.from([0xff, 0xd8, 0xff]), "jpg");
  assert.equal(result.method, "ocr_non_disponible");
  assert.equal(result.text, null);
});
