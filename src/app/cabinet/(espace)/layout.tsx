import AppShell from "@/components/cabinet/AppShell";
import { getCabinetSession } from "@/lib/supabase/session";
import "../cabinet.css";

export default async function EspaceLayout({ children }: { children: React.ReactNode }) {
  const { fullName, cabinetName } = await getCabinetSession();
  return (
    <AppShell userName={fullName} cabinetName={cabinetName}>
      {children}
    </AppShell>
  );
}
