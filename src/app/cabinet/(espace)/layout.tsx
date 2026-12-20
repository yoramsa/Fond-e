import { Suspense } from "react";
import Shell from "@/components/v2/Shell";
import TodoBadge from "@/components/v2/TodoBadge";
import { getCabinetSession } from "@/lib/supabase/session";
import "../cabinet.css";
import "../v2.css";

export default async function EspaceLayout({ children }: { children: React.ReactNode }) {
  const { fullName, cabinetName, isDemo } = await getCabinetSession();
  return (
    <Shell
      userName={fullName}
      cabinetName={cabinetName}
      isDemo={isDemo}
      badge={
        <Suspense fallback={null}>
          <TodoBadge />
        </Suspense>
      }
    >
      {children}
    </Shell>
  );
}
