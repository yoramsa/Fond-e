import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardSummary } from "@/lib/workflow/dashboard";

export const getSummaryOnce = cache((supabase: SupabaseClient, cabinetId: string) => getDashboardSummary(supabase, cabinetId));
