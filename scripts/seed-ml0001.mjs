#!/usr/bin/env node
// Intègre le dossier fictif de référence ML-0001 (cahier des charges §19) :
// SASU "Horizon Consulting", associé unique/président Thomas Martin
// (personnages et société entièrement fictifs), avec 8 pièces dont une
// introduit volontairement trois anomalies à détecter par le cabinet :
//   1. une contradiction sur l'adresse du siège (contrat de domiciliation
//      vs fiche client) ;
//   2. une contradiction sur le montant du capital (source de données
//      unique pré-remplie à 4500 €, alors que 500 actions x 10 € = 5000 €
//      et que le tableau Excel du capital indique bien 5000 €) ;
//   3. l'absence volontaire de l'attestation de dépôt du capital.
//
// Rejouable : si un dossier de référence "ML-0001" existe déjà, il est
// supprimé (cascade) puis recréé, pour pouvoir relancer la démo depuis un
// état propre.
//
// Usage :
//   npm run db:seed:ml0001
// Nécessite NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY. Crée
// (ou réutilise) un cabinet de démonstration "legalgo-demo" et un compte
// cabinet "demo@legalgo.test".
//
// Important : ce script utilise la clé de service (contourne RLS), comme
// scripts/seed-cabinet-admin.mjs — à n'exécuter que sur un environnement
// de développement/démonstration, jamais en production avec des données
// réelles.

import { createClient } from "@supabase/supabase-js";
import PizZip from "pizzip";
import { createHash } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DOSSIER_REF = "ML-0001";
const CABINET_SLUG = "legalgo-demo";
const CABINET_ADMIN_EMAIL = "demo@legalgo.test";
const CLIENT_EMAIL = "thomas.martin@exemple-fictif.fr";

// ---------------------------------------------------------------------
// Génération des pièces fictives (en mémoire, aucun fichier réel)
// ---------------------------------------------------------------------

/** PDF minimal mais structurellement valide (texte non extrait cette phase : OCR non branché, voir ARCHITECTURE.md §8). */
function buildMinimalPdf(label) {
  const content = `%PDF-1.4\n% DOCUMENT FICTIF — ${label} — Légalgo ML-0001 — inutilisable pour une formalité réelle\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`;
  return Buffer.from(content, "utf-8");
}

/** JPEG minimal (1x1) avec un commentaire fictif ; aucun texte extractible (image). */
function buildMinimalJpeg(label) {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
  const comment = Buffer.from(`DOCUMENT FICTIF — ${label} — ML-0001`, "utf-8");
  const footer = Buffer.from([0xff, 0xd9]);
  return Buffer.concat([header, comment, footer]);
}

/** DOCX réel (texte natif extractible par lib/import/extractText.ts). */
function buildDocxWithText(paragraphs) {
  const zip = new PizZip();
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(p)}</w:t></w:r></w:p>`)
    .join("");
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
  );
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`);
  return zip.generate({ type: "nodebuffer" });
}

/** XLSX réel (chaînes partagées extractibles). */
function buildXlsxWithText(strings) {
  const zip = new PizZip();
  const sst = strings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join("");
  zip.file("xl/sharedStrings.xml", `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${sst}</sst>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`);
  return zip.generate({ type: "nodebuffer" });
}

function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const idDocumentBuffer = buildMinimalJpeg("Pièce d'identité de Thomas Martin");

const files = [
  { filename: "01_scan_identite.jpg", buffer: idDocumentBuffer },
  { filename: "02_justificatif_domicile.pdf", buffer: buildMinimalPdf("Justificatif de domicile de Thomas Martin") },
  // Nommé de façon trompeuse (".pdf") alors que son contenu réel est un
  // DOCX — démonstration volontaire de la détection par signature
  // binaire plutôt que par extension/nom de fichier, et de l'adresse de
  // domiciliation (12 rue de la Paix, 75002 Paris) qui contredira la
  // fiche client ci-dessous.
  {
    filename: "03_scan_0094.pdf",
    buffer: buildDocxWithText([
      "CONTRAT DE DOMICILIATION",
      "Entre la société de domiciliation soussignée et la société HORIZON CONSULTING, SASU en cours de constitution.",
      "Adresse de domiciliation : 12 rue de la Paix, 75002 Paris.",
      "Durée : 1 an, renouvelable par tacite reconduction.",
      "DOCUMENT FICTIF — ML-0001 — inutilisable pour une formalité réelle.",
    ]),
  },
  {
    filename: "04_fiche_client_horizon.docx",
    buffer: buildDocxWithText([
      "FICHE CLIENT",
      "Société : Horizon Consulting",
      "Associé unique et président : Thomas Martin",
      "Siège social déclaré : 45 avenue des Champs-Élysées, 75008 Paris",
      "Activité : conseil en systèmes et logiciels informatiques",
      "DOCUMENT FICTIF — ML-0001 — inutilisable pour une formalité réelle.",
    ]),
  },
  {
    filename: "05_instructions_client.docx",
    buffer: buildDocxWithText([
      "INSTRUCTIONS DU CLIENT",
      "Merci de bien vouloir procéder à la constitution de la SASU avec un capital social de 4 500 euros.",
      "Je vous demande de me tenir informé de l'avancement.",
      "DOCUMENT FICTIF — ML-0001 — inutilisable pour une formalité réelle.",
    ]),
  },
  { filename: "06_rib_banque.pdf", buffer: buildMinimalPdf("RIB de Thomas Martin") },
  {
    filename: "07_tableau_capital.xlsx",
    buffer: buildXlsxWithText([
      "Répartition du capital social",
      "Capital social : 5000 euros",
      "Nombre d'actions : 500",
      "Valeur nominale par action : 10 euros",
      "Thomas Martin : 500 actions",
      "DOCUMENT FICTIF — ML-0001",
    ]),
  },
  // Doublon strict du fichier 1 (mêmes octets) : doit être détecté par
  // empreinte de contenu, indépendamment du nom de fichier différent.
  { filename: "08_copie_identite.jpg", buffer: idDocumentBuffer },
];

async function main() {
  console.log("Dossier de référence ML-0001 — préparation...");

  // -- Cabinet de démonstration (idempotent) -------------------------
  const { data: cabinet, error: cabinetError } = await supabase
    .from("cabinets")
    .upsert({ slug: CABINET_SLUG, name: "Cabinet Légalgo (démonstration)" }, { onConflict: "slug" })
    .select("id")
    .single();
  if (cabinetError || !cabinet) throw new Error(`Échec de création du cabinet de démo : ${cabinetError?.message}`);

  const cabinetAdminId = await findOrCreateUser(CABINET_ADMIN_EMAIL);
  const { error: memberError } = await supabase
    .from("cabinet_members")
    .upsert({ user_id: cabinetAdminId, cabinet_id: cabinet.id, full_name: "Démonstration Légalgo", role: "admin" }, { onConflict: "user_id,cabinet_id" });
  if (memberError) throw new Error(`Échec de rattachement du compte de démo au cabinet : ${memberError.message}`);

  // -- Client fictif ---------------------------------------------------
  const clientId = await findOrCreateUser(CLIENT_EMAIL);

  // -- Dossier (rejouable : on repart d'un état propre) ----------------
  const { data: existing } = await supabase.from("dossiers").select("id").eq("ref", DOSSIER_REF).maybeSingle();
  if (existing) {
    console.log(`Dossier ${DOSSIER_REF} déjà présent (${existing.id}) — suppression avant recréation.`);
    const { error: deleteError } = await supabase.from("dossiers").delete().eq("id", existing.id);
    if (deleteError) throw new Error(`Échec de suppression de l'ancien dossier ML-0001 : ${deleteError.message}`);
  }

  const { data: dossier, error: dossierError } = await supabase
    .from("dossiers")
    .insert({
      ref: DOSSIER_REF,
      client_id: clientId,
      client_email: CLIENT_EMAIL,
      cabinet_id: cabinet.id,
      type: "creation",
      forme: "SASU",
      nature: "Conseil en systèmes et logiciels informatiques",
      societe_nom: "Horizon Consulting",
      submitted_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (dossierError || !dossier) throw new Error(`Échec de création du dossier ML-0001 : ${dossierError?.message}`);
  const dossierId = dossier.id;
  console.log(`Dossier ${DOSSIER_REF} créé (${dossierId}).`);

  // -- Associé unique / président ---------------------------------------
  // Apport volontairement incohérent avec la source de données unique
  // (capital 4500 € ci-dessous) pour reproduire l'anomalie n°2 : voir le
  // commentaire sur CAPITAL_MONTANT plus bas.
  const { error: associeError } = await supabase.from("associes").insert({
    dossier_id: dossierId,
    position: 0,
    civilite: "M",
    prenom: "Thomas",
    nom: "Martin",
    date_naissance: "1985-05-12",
    lieu_naissance: "Lyon",
    nationalite: "Française",
    adresse: "8 rue de Rivoli",
    code_postal: "75004",
    ville: "Paris",
    apport_eur: 4500,
    est_dirigeant: true,
  });
  if (associeError) throw new Error(`Échec de création de l'associé : ${associeError.message}`);

  // -- Source de données unique (dossier_facts) -------------------------
  // CAPITAL_MONTANT est volontairement erroné (4500 € au lieu de 5000 €)
  // pour reproduire l'anomalie n°2 du cahier des charges (§19) : la
  // valeur retenue dans la source unique, comme si elle avait été
  // extraite des instructions du client (fichier 05) sans cross-
  // vérification avec le tableau Excel du capital (fichier 07, qui
  // indique bien 500 actions x 10 € = 5000 €). La règle
  // coherence_capital_actions (bloquante) détecte réellement cette
  // incohérence arithmétique une fois les contrôles de conformité
  // exécutés — ce n'est pas une valeur simulée, c'est un vrai résultat
  // du moteur de règles (lib/rules/checks.ts).
  //
  // L'anomalie n°1 (adresse du siège contradictoire entre le fichier 03
  // et le fichier 04) n'est en revanche détectée par AUCUNE règle
  // automatique cette phase : elle n'est visible qu'à la lecture des
  // pièces elles-mêmes (traçabilité dossier). C'est une limite assumée
  // et documentée (ROADMAP.md) : le moteur ne recoupe pas le texte brut
  // des documents entre eux, seulement la source de données structurée.
  const facts = [
    ["societe.nom", "Horizon Consulting"],
    ["societe.activite", "Conseil en systèmes et logiciels informatiques"],
    ["siege.adresse", "45 avenue des Champs-Élysées"],
    ["siege.code_postal", "75008"],
    ["siege.ville", "Paris"],
    ["capital.montant", "4500"],
    ["capital.libere", "2500"],
    ["capital.nombre_actions", "500"],
    ["capital.valeur_nominale", "10"],
    ["president.nom", "Thomas Martin"],
    ["exercice.cloture", "31 décembre"],
    ["beneficiaire_effectif.infos_disponibles", "oui"],
  ];
  for (const [field_key, value] of facts) {
    const { error } = await supabase.from("dossier_facts").insert({
      dossier_id: dossierId,
      field_key,
      raw_value: value,
      normalized_value: value,
      confidence: 0.9,
      validation_status: "valide",
    });
    if (error) throw new Error(`Échec d'enregistrement du champ "${field_key}" : ${error.message}`);
  }

  // -- Import des 8 pièces fictives (pipeline réel d'import) ------------
  const batchResult = await importFiles(dossierId, cabinet.id, cabinetAdminId, files);
  console.log(`Import terminé : ${batchResult.filesTotal} pièce(s), ${batchResult.filesQuarantined} en quarantaine, ${batchResult.filesDuplicate} doublon(s).`);
  for (const r of batchResult.results) {
    console.log(`  - ${r.filename} → ${r.status} (${r.kind ?? "—"}) : ${r.detail}`);
  }

  console.log("");
  console.log(`ML-0001 prêt. Ouvrez /cabinet/dossiers/${dossierId} (connecté en tant que ${CABINET_ADMIN_EMAIL}) :`);
  console.log("le chargement de la page déclenche automatiquement l'instanciation et l'avancement du workflow.");
  console.log("Anomalies attendues à l'étape « Contrôles de conformité » : incohérence capital/actions (bloquante)");
  console.log("et attestation de dépôt du capital manquante (bloquante). L'adresse contradictoire entre le contrat");
  console.log("de domiciliation et la fiche client n'est visible qu'en lisant les pièces (non détectée automatiquement).");
}

/**
 * Reproduit, pour ce script autonome, le cœur du pipeline d'import réel
 * (lib/import/processImport.ts : détection de type réel, dédoublonnage
 * par empreinte, classification, extraction de texte natif, dépôt dans
 * le stockage). Dupliqué ici volontairement : processImport.ts porte la
 * directive "server-only" (requise dans l'app Next.js, incompatible
 * avec un script Node autonome comme celui-ci) ; les fonctions pures
 * sous-jacentes (detectType/classify/extractText), elles, sont
 * réimportées telles quelles.
 */
async function importFiles(dossierId, cabinetId, actorId, inputFiles) {
  const { detectRealType, CONTENT_TYPE_BY_REAL_TYPE } = await import("../src/lib/import/detectType.ts");
  const { classifyPiece } = await import("../src/lib/import/classify.ts");
  const { extractNativeText } = await import("../src/lib/import/extractText.ts");

  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({ dossier_id: dossierId, created_by: actorId, source: "upload_direct", files_total: inputFiles.length, status: "en_cours" })
    .select("id")
    .single();
  if (batchError || !batch) throw new Error(`Échec de création du lot d'import : ${batchError?.message}`);

  const results = [];
  for (const file of inputFiles) {
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");
    const realType = detectRealType(file.buffer);

    const { data: duplicate } = await supabase
      .from("pieces")
      .select("id, kind")
      .eq("dossier_id", dossierId)
      .eq("sha256", sha256)
      .neq("status", "quarantaine")
      .limit(1)
      .maybeSingle();

    if (duplicate) {
      const { data: piece } = await supabase
        .from("pieces")
        .insert({ dossier_id: dossierId, kind: duplicate.kind, status: "doublon", original_filename: file.filename, sha256, duplicate_of_piece_id: duplicate.id, import_batch_id: batch.id })
        .select("id")
        .single();
      results.push({ filename: file.filename, status: "doublon", kind: duplicate.kind, detail: "Contenu identique à une pièce déjà importée (doublon détecté par empreinte)." });
      void piece;
      continue;
    }

    const extracted = extractNativeText(file.buffer, realType);
    const classification = classifyPiece({ filename: file.filename, extractedText: extracted.text, realType });
    const status = classification.kind !== "a_classer" && classification.confidence >= 0.5 ? "recue" : "a_classer";

    const { data: piece, error: pieceError } = await supabase
      .from("pieces")
      .insert({
        dossier_id: dossierId,
        kind: classification.kind,
        status,
        original_filename: file.filename,
        sha256,
        detected_content_type: CONTENT_TYPE_BY_REAL_TYPE[realType],
        classification_confidence: classification.confidence,
        ocr_requis: extracted.method === "ocr_non_disponible",
        import_batch_id: batch.id,
        uploaded_by: actorId,
        uploaded_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (pieceError || !piece) {
      results.push({ filename: file.filename, status: "échec", kind: null, detail: pieceError?.message ?? "inconnu" });
      continue;
    }

    const safeName = file.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${cabinetId}/${dossierId}/${piece.id}/${safeName}`;
    const { error: uploadError } = await supabase.storage.from("pieces").upload(storagePath, file.buffer, {
      contentType: CONTENT_TYPE_BY_REAL_TYPE[realType],
      upsert: true,
    });
    if (uploadError) {
      await supabase.from("pieces").update({ status: "quarantaine", quarantine_reason: uploadError.message }).eq("id", piece.id);
      results.push({ filename: file.filename, status: "quarantaine", kind: classification.kind, detail: `Échec de dépôt : ${uploadError.message}` });
      continue;
    }
    await supabase.from("pieces").update({ storage_path: storagePath, content_type: CONTENT_TYPE_BY_REAL_TYPE[realType] }).eq("id", piece.id);
    if (extracted.text !== null || extracted.method === "ocr_non_disponible") {
      await supabase.from("document_text_extracts").insert({ piece_id: piece.id, extracted_text: extracted.text, extraction_method: extracted.method });
    }

    results.push({
      filename: file.filename,
      status,
      kind: classification.kind,
      detail: status === "recue" ? `classé automatiquement (confiance ${Math.round(classification.confidence * 100)}%)` : `classification incertaine (confiance ${Math.round(classification.confidence * 100)}%), à confirmer`,
    });
  }

  await supabase
    .from("import_batches")
    .update({
      files_total: results.length,
      files_quarantined: results.filter((r) => r.status === "quarantaine").length,
      files_duplicate: results.filter((r) => r.status === "doublon").length,
      status: "termine",
      completed_at: new Date().toISOString(),
    })
    .eq("id", batch.id);

  return {
    filesTotal: results.length,
    filesQuarantined: results.filter((r) => r.status === "quarantaine").length,
    filesDuplicate: results.filter((r) => r.status === "doublon").length,
    results,
  };
}

async function findOrCreateUser(email) {
  const { data: created, error: createError } = await supabase.auth.admin.createUser({ email, email_confirm: true });
  if (!createError && created.user) return created.user.id;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data) break;
    const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  throw new Error(`Impossible de résoudre le compte utilisateur pour ${email}${createError ? ` (${createError.message})` : ""}.`);
}

main().catch((err) => {
  console.error("Échec du seed ML-0001 :", err.message);
  process.exit(1);
});
