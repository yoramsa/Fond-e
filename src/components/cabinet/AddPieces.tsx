"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ACCEPT, checkFiles, useDirectUpload } from "./useDirectUpload";

type Actions = {
  prefix: () => Promise<string>;
  add: (files: { path: string; name: string }[]) => Promise<{ ok: boolean; message: string }>;
};

/** Ajout de documents à un dossier existant, envoyés directement au stockage privé. */
export default function AddPieces({ actions, label = "Ajouter des documents" }: { actions: Actions; label?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { progress, upload } = useDirectUpload();

  async function send(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    const problem = checkFiles(files);
    if (problem) return setState({ ok: false, message: problem });
    setBusy(true);
    setState(null);
    try {
      const sent = await upload(await actions.prefix(), files);
      const result = await actions.add(sent);
      setState(result);
      router.refresh();
    } catch (err) {
      setState({ ok: false, message: err instanceof Error ? err.message : "Échec de l'envoi." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="add-pieces">
      <button type="button" className="btn sm alt" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? (progress && progress.done < progress.total ? `Envoi ${progress.done + 1}/${progress.total}…` : "Analyse…") : label}
      </button>
      <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => send(e.target.files)} />
      {state && (
        <p role="status" className={state.ok ? "task-msg" : "task-msg ko"}>
          {state.message}
        </p>
      )}
    </div>
  );
}
