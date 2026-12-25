const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 Mo

/** Formats acceptés, et le type sous lequel chacun est rangé. Le stockage refuse tout autre type. */
const TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

type Extension = keyof typeof TYPES;
export const ALLOWED_EXTENSIONS = Object.keys(TYPES) as Extension[];

/** Déduit de l'extension : ce qu'annonce le navigateur varie d'un appareil à l'autre. */
export function mimeType(filename: string): string {
  return TYPES[fileExtension(filename) as Extension] ?? "application/octet-stream";
}

function fileExtension(filename: string): string {
  const parts = filename.split(".");
  return parts.length > 1 ? parts[parts.length - 1]!.toLowerCase() : "";
}

export function isAllowedFile(filename: string, sizeBytes: number): { ok: true } | { ok: false; reason: string } {
  if (sizeBytes <= 0) {
    return { ok: false, reason: "Fichier vide." };
  }
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return { ok: false, reason: "Fichier trop volumineux (20 Mo maximum)." };
  }
  const ext = fileExtension(filename);
  if (!ALLOWED_EXTENSIONS.includes(ext as Extension)) {
    return { ok: false, reason: `Type de fichier non pris en charge (.${ext || "?"}).` };
  }
  return { ok: true };
}

function sanitizeFilenameForPath(filename: string): string {
  return filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-120);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** Le même uploadId redonne toujours le même chemin : un envoi repris ne crée pas de second fichier. */
export function buildStoragePath(
  cabinetId: string,
  dossierId: string,
  uploadId: string,
  filename: string
): string {
  return `${cabinetId}/${dossierId}/${uploadId}-${sanitizeFilenameForPath(filename)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}
