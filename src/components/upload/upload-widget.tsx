"use client";

import { useRouter } from "next/navigation";
import { UploadZone } from "./upload-zone";
import { depotMembre, useUploads, type UploadItem } from "./use-uploads";

/** Dépôt par une personne connectée, cabinet ou équipe : chaque fichier part dès qu'il est choisi. */
export function DepotMembre({ cabinetId, dossierId }: { cabinetId: string; dossierId: string }) {
  const { items, add, remove, send } = useUploads();
  const router = useRouter();

  async function sendAndRefresh(item: UploadItem) {
    if (await send(item, depotMembre({ cabinetId, dossierId }))) {
      remove(item.id);
    }
    router.refresh();
  }

  return (
    <UploadZone
      items={items}
      onFiles={(files) => {
        for (const item of add(files)) {
          if (item.status === "en_attente") void sendAndRefresh(item);
        }
      }}
      onRemove={remove}
      onRetry={(item) => void sendAndRefresh(item)}
    />
  );
}
