"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export const LIMITS = { files: 50, fileBytes: 25 * 1024 * 1024, totalBytes: 150 * 1024 * 1024 };
export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx,.xlsx,.zip";

export type Progress = { done: number; total: number; current: string } | null;

export function checkFiles(files: File[]): string | null {
  if (files.length > LIMITS.files) return `Maximum ${LIMITS.files} fichiers par envoi.`;
  const big = files.find((f) => f.size > LIMITS.fileBytes);
  if (big) return `« ${big.name} » dépasse 25 Mo.`;
  if (files.reduce((s, f) => s + f.size, 0) > LIMITS.totalBytes) return "L'envoi dépasse 150 Mo au total.";
  return null;
}

function safeName(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "fichier";
}

/** Envoie les fichiers directement dans le stockage privé du cabinet (zone de transit). */
export function useDirectUpload() {
  const [progress, setProgress] = useState<Progress>(null);

  async function upload(prefix: string, files: File[]) {
    const supabase = createClient();
    const sent: { path: string; name: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setProgress({ done: i, total: files.length, current: f.name });
      const path = `${prefix}${crypto.randomUUID()}/${safeName(f.name)}`;
      const { error } = await supabase.storage.from("pieces").upload(path, f, { contentType: f.type || "application/octet-stream", upsert: false });
      if (error) throw new Error(`Envoi de « ${f.name} » impossible : ${error.message}`);
      sent.push({ path, name: f.name });
    }
    setProgress({ done: files.length, total: files.length, current: "" });
    return sent;
  }

  return { progress, setProgress, upload };
}
