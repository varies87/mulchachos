"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { todayDallas } from "@/lib/tracker";

async function requireAdmin() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/admin/login");
  return sb;
}

const text = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const numOrNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

function refresh(customerId?: string) {
  revalidatePath("/admin/followups");
  revalidatePath("/admin/clients");
  if (customerId) revalidatePath(`/admin/clients/${customerId}`);
}

/** Mark a follow-up done or skipped. Annual ones move the next date out a year. */
export async function completeFollowUp(formData: FormData) {
  const sb = await requireAdmin();
  const kind = String(formData.get("kind"));
  const result = String(formData.get("result")) === "skip" ? "skip" : "done";
  const customerId = String(formData.get("customer_id"));
  const jobId = String(formData.get("job_id") ?? "");

  if (kind === "annual") {
    await sb.from("crm_customers").update({ last_annual_checkin: todayDallas() }).eq("id", customerId);
  } else if (jobId && (kind === "48h" || kind === "6mo")) {
    await sb.from("crm_jobs").update({ [kind === "48h" ? "checkin_48h" : "checkin_6mo"]: result }).eq("id", jobId);
  }
  refresh(customerId);
}

export async function saveCustomer(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = text(formData.get("name"));
  if (!name) return;
  const row = {
    name,
    phone: text(formData.get("phone")),
    email: text(formData.get("email")),
    address: text(formData.get("address")),
    zip: text(formData.get("zip")),
    lead_source: text(formData.get("lead_source")),
    notes: text(formData.get("notes")),
    preferences: text(formData.get("preferences")),
    future_projects: text(formData.get("future_projects")),
    left_review: formData.get("left_review") === "on",
    last_annual_checkin: text(formData.get("last_annual_checkin")),
  };
  if (id) {
    await sb.from("crm_customers").update(row).eq("id", id);
    refresh(id);
  } else {
    const { data } = await sb.from("crm_customers").insert(row).select("id").single();
    refresh();
    if (data) redirect(`/admin/clients/${data.id}`);
  }
}

export async function saveJob(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const customerId = String(formData.get("customer_id"));
  const status = String(formData.get("status") ?? "Quoted");
  const row = {
    customer_id: customerId,
    job_date: text(formData.get("job_date")),
    material: text(formData.get("material")),
    detail: text(formData.get("detail")),
    qty: numOrNull(formData.get("qty")),
    price: numOrNull(formData.get("price")),
    status: ["Quoted", "Scheduled", "Completed", "Cancelled"].includes(status) ? status : "Quoted",
    paid: formData.get("paid") === "on",
    payment_method: text(formData.get("payment_method")),
    notes: text(formData.get("notes")),
  };
  if (id) await sb.from("crm_jobs").update(row).eq("id", id);
  else await sb.from("crm_jobs").insert(row);
  refresh(customerId);
}
