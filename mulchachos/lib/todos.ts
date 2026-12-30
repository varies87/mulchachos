import type { Todo } from "@/lib/tracker";
import type { supabaseServer } from "@/lib/supabase-server";

/** Everything open, plus what he crossed off in the last 18 hours so he can take it back. */
export async function getTodos(sb: Awaited<ReturnType<typeof supabaseServer>>): Promise<Todo[]> {
  const since = new Date(Date.now() - 18 * 3600_000).toISOString();
  const { data } = await sb.from("crm_todos").select("id,what,due_on,due_time,customer_id,by_jarvis,done_at,created_at,crm_customers(name)").or(`done_at.is.null,done_at.gte.${since}`).order("created_at");
  return ((data ?? []) as unknown as (Todo & { crm_customers: { name: string } | null })[]).map(({ crm_customers, ...t }) => ({ ...t, customer: crm_customers?.name ?? null }));
}
