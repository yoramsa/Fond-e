"use client";

import { useEffect, useState } from "react";
import {
  registerDocumentAction,
  reportUploadFailureAction,
} from "@/app/cabinet/(espace)/dossiers/[id]/actions";
import { buildStoragePath, isAllowedFile, mimeType } from "@/lib/engine/documents";
import { demanderLecture } from "@/lib/lecture-demande";
import { createClient } from "@/lib/supabase/client";

export type UploadItem = {
  id: string;
  file: File;
  status: "en_attente" | "envoi" | "ok" | "erreur" | "refuse";
  attempts: number;
  error?: string;
  duplicate?: boolean;
};

export type UploadTarget = { cabinetId: string; dossierId: string };

const UPLOAD_TIMEOUT_MS = 3 * 60 * 1000;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Délai dépassé")), UPLOAD_TIMEOUT_MS);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export function useUploads() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const sending = items.some((item) => item.status === "envoi");

  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  function patch(id: string, changes: Partial<UploadItem>) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  function add(files: FileList | null): UploadItem[] {
    const added = Array.from(files ?? []).map((file): UploadItem => {
      const check = isAllowedFile(file.name, file.size);
      return {
        id: crypto.randomUUID(),
        file,
        attempts: 0,
        status: check.ok ? "en_attente" : "refuse",
        error: check.ok ? undefined : check.reason,
      };
    });
    setItems((prev) => [...prev, ...added]);
    return added;
  }

  function remove(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function send(item: UploadItem, target: UploadTarget): Promise<boolean> {
    const attempts = item.attempts + 1;
    patch(item.id, { status: "envoi", attempts, error: undefined });

    let failure: string;
    let technical: string;
    try {
      const path = buildStoragePath(target.cabinetId, target.dossierId, item.id, item.file.name);
      // Supabase retient le type porté par le contenu, et le navigateur l'ignore parfois (HEIC).
      const contenu = item.file.slice(0, item.file.size, mimeType(item.file.name));
      const { error } = await withTimeout(
        createClient().storage.from("documents").upload(path, contenu, { upsert: false })
      );
      // « Déjà présent » : une tentative précédente a abouti sans que la réponse nous parvienne.
      const alreadyThere =
        error !== null && "statusCode" in error && String(error.statusCode) === "409";

      if (error && !alreadyThere) {
        failure = "Envoi interrompu. Vérifiez votre connexion puis réessayez.";
        technical = error.message;
      } else {
        const result = await registerDocumentAction({
          dossierId: target.dossierId,
          uploadId: item.id,
          filename: item.file.name,
          attempts,
        });
        if (result.success) {
          // Le fichier est en sécurité : si la demande se perd, la fiche la refait à l'ouverture.
          await demanderLecture(result.documentId).catch(() => undefined);
          patch(item.id, { status: "ok", duplicate: result.duplicate });
          return true;
        }
        patch(item.id, { status: result.retryable ? "erreur" : "refuse", error: result.error });
        return false;
      }
    } catch (error) {
      failure = "Connexion interrompue pendant l'envoi. Réessayez.";
      technical = error instanceof Error ? error.message : String(error);
    }

    patch(item.id, { status: "erreur", error: failure });
    void reportUploadFailureAction({
      dossierId: target.dossierId,
      filename: item.file.name,
      sizeBytes: item.file.size,
      attempts,
      technical,
    }).catch(() => undefined);
    return false;
  }

  return { items, sending, add, remove, send };
}
