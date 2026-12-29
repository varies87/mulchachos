import { cache } from "react";
import { supabaseServer } from "@/lib/supabase-server";
import { addDays, todayDallas, type Customer, type Job } from "@/lib/tracker";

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
  const [{ data }, { data: sent }] = await Promise.all([
    sb.from("crm_customers").select("*").order("name"),
    sb.from("crm_touches").select("customer_id,sent_on").gte("sent_on", addDays(todayDallas(), -365)),
  ]);
  const texts = new Map<string, string[]>();
  for (const t of sent ?? []) texts.set(t.customer_id, [...(texts.get(t.customer_id) ?? []), t.sent_on]);
  return ((data ?? []) as Customer[]).map((c) => ({ ...c, texts: texts.get(c.id) ?? [] }));
});

export const getJobs = cache(async (): Promise<Job[]> => {
  const sb = await getSb();
  const { data } = await sb.from("crm_jobs").select("*");
  return (data ?? []) as Job[];
});
