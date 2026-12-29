import { cache } from "react";
import { supabaseServer } from "@/lib/supabase-server";
import type { Customer, Job } from "@/lib/tracker";

// Shared by the admin layout and its pages. cache() means that one page view
// loads each list once, however many places ask for it.

export const getSb = cache(supabaseServer);

/** The signed-in email. Checks the token's signature here instead of calling the auth server. */
export const getAdminEmail = cache(async (): Promise<string | null> => {
  const sb = await getSb();
  const { data } = await sb.auth.getClaims();
  return (data?.claims.email as string | undefined) ?? null;
});

export const getCustomers = cache(async (): Promise<Customer[]> => {
  const sb = await getSb();
  const { data } = await sb.from("crm_customers").select("*").order("name");
  return (data ?? []) as Customer[];
});

export const getJobs = cache(async (): Promise<Job[]> => {
  const sb = await getSb();
  const { data } = await sb.from("crm_jobs").select("*");
  return (data ?? []) as Job[];
});
