"use client";

import { useRouter } from "next/navigation";
import { UploadZone } from "./upload-zone";
import { depotMembre, useUploads, type Depot, type UploadItem } from "./use-uploads";

/** Envoie chaque fichier dès qu'il est choisi. */
export function UploadWidget({ depot, compact }: { depot: Depot; compact?: boolean }) {
  const { items, add, remove, send } = useUploads();
  const router = useRouter();

  async function sendAndRefresh(item: UploadItem) {
    if (await send(item, depot)) {
      remove(item.id);
    }
    router.refresh();
  }

  return (
    <UploadZone
      compact={compact}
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

/** Dépôt par une personne connectée, cabinet ou équipe. */
export function DepotMembre({ cabinetId, dossierId }: { cabinetId: string; dossierId: string }) {
  return <UploadWidget depot={depotMembre({ cabinetId, dossierId })} />;
}
