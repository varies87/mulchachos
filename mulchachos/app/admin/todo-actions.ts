"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";

async function requireAdmin() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/admin/login");
  return sb;
}

export async function addTodo(what: string, due: string): Promise<boolean> {
  const sb = await requireAdmin();
  const text = what.trim().slice(0, 300);
  if (!text) return false;
  const { error } = await sb.from("crm_todos").insert({ what: text, due_on: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null });
  if (error) console.error("add to-do failed:", error.message);
  revalidatePath("/admin", "layout");
  return !error;
}

/** Cross it off, or put it back. */
export async function setTodoDone(id: string, done: boolean): Promise<boolean> {
  const sb = await requireAdmin();
  const { error } = await sb.from("crm_todos").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  if (error) console.error("to-do failed:", error.message);
  revalidatePath("/admin", "layout");
  return !error;
}
