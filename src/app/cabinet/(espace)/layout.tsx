import Shell from "@/components/v2/Shell";
import { getCabinetSession } from "@/lib/supabase/session";
import { getSummaryOnce } from "@/lib/v2/summary";
import { needsAttention } from "@/lib/v2/dossierPage";
import "../cabinet.css";
import "../v2.css";

export default async function EspaceLayout({ children }: { children: React.ReactNode }) {
  const { supabase, cabinetId, fullName, cabinetName, isDemo } = await getCabinetSession();
  const todo = cabinetId ? (await getSummaryOnce(supabase, cabinetId)).rows.filter(needsAttention).length : 0;
  return (
    <Shell userName={fullName} cabinetName={cabinetName} isDemo={isDemo} todo={todo}>
      {children}
    </Shell>
  );
}
