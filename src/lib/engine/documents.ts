export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 Mo

export const ALLOWED_EXTENSIONS = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "heic",
  "doc",
  "docx",
] as const;

export function fileExtension(filename: string): string {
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
  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    return { ok: false, reason: `Type de fichier non pris en charge (.${ext || "?"}).` };
  }
  return { ok: true };
}

export function sanitizeFilenameForPath(filename: string): string {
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
