"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function RunButton({ run, label, pending }: { run: () => Promise<{ message: string | null }>; label: string; pending: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <button
        type="button"
        className="lg-btn primary block"
        disabled={busy}
        aria-busy={busy}
        onClick={() =>
          start(async () => {
            const r = await run();
            setMsg(r.message);
            router.refresh();
          })
        }
      >
        {busy ? pending : label}
      </button>
      {msg && (
        <p role="status" className="lg-note warn">
          {msg}
        </p>
      )}
    </div>
  );
}
