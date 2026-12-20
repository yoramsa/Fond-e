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

function buildSheetXlsx(sheet: string, shared?: string): Buffer {
  const zip = new PizZip();
  zip.file("xl/workbook.xml", "<workbook/>");
  if (shared) zip.file("xl/sharedStrings.xml", shared);
  zip.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData>${sheet}</sheetData></worksheet>`);
  return zip.generate({ type: "nodebuffer" });
}

test("XLSX : un libellé et le nombre de la cellule voisine sont rapprochés", () => {
  const sheet =
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1500</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>150</v></c></row>';
  const shared = "<sst><si><t>Capital social</t></si><si><t>Nombre d'actions</t></si></sst>";
  const text = extractNativeText(buildSheetXlsx(sheet, shared), "xlsx").text ?? "";
  assert.match(text, /Capital social : 1500 euros/);
  assert.match(text, /Nombre d'actions : 150/);
});

test("XLSX : les textes « en ligne » (sans chaînes partagées) sont lus", () => {
  const sheet = '<row r="1"><c r="A1" t="inlineStr"><is><t>Capital social : 1500 euros</t></is></c></row>';
  const text = extractNativeText(buildSheetXlsx(sheet), "xlsx").text ?? "";
  assert.match(text, /Capital social : 1500 euros/);
});
