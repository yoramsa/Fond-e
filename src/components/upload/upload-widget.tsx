"use client";

import { useRouter } from "next/navigation";
import { UploadZone } from "./upload-zone";
import { useUploads, type UploadItem } from "./use-uploads";

export function UploadWidget({ cabinetId, dossierId }: { cabinetId: string; dossierId: string }) {
  const { items, add, remove, send } = useUploads();
  const router = useRouter();

  async function sendAndRefresh(item: UploadItem) {
    if (await send(item, { cabinetId, dossierId })) {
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
