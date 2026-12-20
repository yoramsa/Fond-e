import { getCabinetSession } from "@/lib/supabase/session";
import { getInbox } from "@/lib/v2/inbox";

export default async function TodoBadge() {
  const { supabase, cabinetId } = await getCabinetSession();
  if (!cabinetId) return null;
  const { items } = await getInbox(supabase, cabinetId);
  if (items.length === 0) return null;
  return (
    <span className="lg-badge" aria-label={`${items.length} action${items.length > 1 ? "s" : ""} à traiter`}>
      {items.length}
    </span>
  );
}
