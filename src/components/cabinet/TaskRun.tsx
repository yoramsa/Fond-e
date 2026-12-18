"use client";

import { useActionState } from "react";
import SubmitButton from "./SubmitButton";

export default function TaskRun({ run, label }: { run: () => Promise<{ message: string | null }>; label: string }) {
  const [state, action] = useActionState(run, { message: null });
  return (
    <form action={action} className="task-run">
      <SubmitButton pendingText="Légalgo traite cette étape…">{label}</SubmitButton>
      {state.message && (
        <p role="status" className="task-msg">
          {state.message}
        </p>
      )}
    </form>
  );
}
