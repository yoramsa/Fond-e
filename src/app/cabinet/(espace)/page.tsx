import DashboardView from "@/components/cabinet/DashboardView";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDashboardSummary } from "@/lib/workflow/dashboard";

export const dynamic = "force-dynamic";

export default async function CabinetPage() {
  const { supabase, cabinetId, fullName, isDemo, isAdmin } = await getCabinetSession();
  if (!cabinetId) return <div className="page">Aucun cabinet associé à ce compte.</div>;
  const summary = await getDashboardSummary(supabase, cabinetId);
  return <DashboardView firstName={fullName.split(" ")[0] ?? ""} summary={summary} isDemo={isDemo} isAdmin={isAdmin} />;
}
