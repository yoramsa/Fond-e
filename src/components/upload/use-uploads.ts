"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { registerDocumentAction, reportUploadFailureAction, type RegisterResult } from "@/components/dossier/actions";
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

/** Comment déposer un fichier, selon que la personne est connectée ou vient par un lien client. */
export type Depot = {
  /** Emplacement réservé au fichier, ou la raison d'un refus. */
  preparer: (item: UploadItem) => Promise<{ chemin: string } | { refus: string; rejouable: boolean }>;
  stockage: () => SupabaseClient;
  enregistrer: (item: UploadItem) => Promise<RegisterResult>;
  lire: (documentId: string) => Promise<unknown>;
  signaler?: (item: UploadItem, technical: string) => Promise<void>;
};

export function depotMembre(cible: { cabinetId: string; dossierId: string; elementId?: string }): Depot {
  return {
    preparer: async ({ id, file }) => ({ chemin: buildStoragePath(cible.cabinetId, cible.dossierId, id, file.name) }),
    stockage: createClient,
    enregistrer: ({ id, file }) =>
      registerDocumentAction({
        dossierId: cible.dossierId,
        elementId: cible.elementId,
        uploadId: id,
        filename: file.name,
      }),
    lire: demanderLecture,
    signaler: ({ file }, technical) =>
      reportUploadFailureAction({ dossierId: cible.dossierId, filename: file.name, sizeBytes: file.size, technical }),
  };
}

const UPLOAD_TIMEOUT_MS = 3 * 60 * 1000;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Délai dépassé")), UPLOAD_TIMEOUT_MS);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const REPRISES_MS = [1000, 3000] as const;

/** Tout dépôt lance la lecture. Une coupure à cet instant ne la perd pas : la demande repart seule, deux fois. */
async function lancerLecture(lire: () => Promise<unknown>): Promise<void> {
  for (const attente of [...REPRISES_MS, null]) {
    try {
      await lire();
      return;
    } catch {
      // Le fichier, lui, est en sécurité : au pire, la fiche propose de lancer la lecture.
      if (attente === null) return;
      await new Promise((resolve) => setTimeout(resolve, attente));
    }
  }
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

  function add(files: ArrayLike<File> | null): UploadItem[] {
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

  async function send(item: UploadItem, depot: Depot): Promise<boolean> {
    const attempts = item.attempts + 1;
    patch(item.id, { status: "envoi", attempts, error: undefined });

    let failure: string;
    let technical: string;
    try {
      const place = await depot.preparer(item);
      if ("refus" in place) {
        patch(item.id, { status: place.rejouable ? "erreur" : "refuse", error: place.refus });
        return false;
      }
      // Supabase retient le type porté par le contenu, et le navigateur l'ignore parfois (HEIC).
      const contenu = item.file.slice(0, item.file.size, mimeType(item.file.name));
      const { error } = await withTimeout(
        depot.stockage().storage.from("documents").upload(place.chemin, contenu, { upsert: false })
      );
      // « Déjà présent » : une tentative précédente a abouti sans que la réponse nous parvienne.
      const alreadyThere =
        error !== null && "statusCode" in error && String(error.statusCode) === "409";

      if (error && !alreadyThere) {
        failure = "Envoi interrompu. Vérifiez votre connexion puis réessayez.";
        technical = error.message;
      } else {
        const result = await depot.enregistrer(item);
        if (result.success) {
          await lancerLecture(() => depot.lire(result.documentId));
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
    void depot.signaler?.(item, technical).catch(() => undefined);
    return false;
  }

  return { items, sending, add, remove, send };
}
