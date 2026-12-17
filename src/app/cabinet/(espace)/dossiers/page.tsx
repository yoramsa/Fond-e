import DossierList from "@/components/cabinet/DossierList";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDashboardSummary } from "@/lib/workflow/dashboard";

export const dynamic = "force-dynamic";

export default async function DossiersPage({ searchParams }: { searchParams: Promise<{ f?: string; d?: string }> }) {
  const [{ supabase, cabinetId }, { f, d }] = await Promise.all([getCabinetSession(), searchParams]);
  const rows = cabinetId ? (await getDashboardSummary(supabase, cabinetId)).rows : [];
  return (
    <div className="page wide">
      <header className="page-head">
        <h1>Dossiers</h1>
      </header>
      <DossierList rows={rows} initialFilter={f} initialId={d} />
    </div>
  );
}
