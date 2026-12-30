"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { LABOR_RATE, todayDallas } from "@/lib/tracker";
import { tellCrew } from "@/lib/crew-push";
import type { CrewReport } from "@/lib/crew";

async function requireAdmin() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/admin/login");
  return sb;
}
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;
const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s !== "" && Number.isFinite(Number(s)) ? Number(s) : null;
};
const newKey = () => crypto.randomUUID().replace(/-/g, "");

export async function addCrew(formData: FormData) {
  const sb = await requireAdmin();
  const name = str(formData.get("name"));
  if (!name) return;
  await sb.from("crm_crew").insert({ name, phone: str(formData.get("phone")) });
  revalidatePath("/admin/crew");
}

/** Off means the link stops working right away. On again gets a fresh link, so an old copy stays dead. */
export async function setCrewActive(formData: FormData) {
  const sb = await requireAdmin();
  const on = formData.get("on") === "1";
  await sb.from("crm_crew").update(on ? { active: true, key: newKey(), opened_at: null, installed_at: null } : { active: false }).eq("id", String(formData.get("id")));
  revalidatePath("/admin/crew");
  revalidatePath("/admin/schedule");
}

/** Who is on the job, and the note they see. */
export async function assignCrew(formData: FormData) {
  const sb = await requireAdmin();
  const job = String(formData.get("job_id"));
  const want = formData.getAll("crew").map(String);
  const offered = formData.getAll("offered").map(String);
  const drop = offered.filter((id) => !want.includes(id));
  await tellCrew(sb, job, async () => {
    await sb.from("crm_jobs").update({ crew_note: str(formData.get("crew_note")) }).eq("id", job);
    if (want.length) await sb.from("crm_job_crew").upsert(want.map((crew_id) => ({ job_id: job, crew_id })), { ignoreDuplicates: true });
    if (drop.length) await sb.from("crm_job_crew").delete().eq("job_id", job).in("crew_id", drop);
  });
  revalidatePath("/admin/schedule");
}

/** He checked what the crew sent: finish the job and record their hours, once. */
export async function approveCrew(formData: FormData) {
  const sb = await requireAdmin();
  const job = String(formData.get("job_id"));
  const { data: cur } = await sb.from("crm_jobs").select("job_date,scheduled_at,status,detail").eq("id", job).maybeSingle();
  if (!cur) return;

  // Claim only the reports he was looking at. A second tap finds none left and stops.
  const seen = formData.getAll("report").map(String);
  const { data: claimed } = await sb.from("crm_crew_reports").update({ approved_at: new Date().toISOString() })
    .eq("job_id", job).in("id", seen).is("approved_at", null).select("*");
  const reports = (claimed ?? []) as CrewReport[];
  if (reports.length === 0) return;
  const undo = () => sb.from("crm_crew_reports").update({ approved_at: null }).in("id", reports.map((r) => r.id));

  const price = num(formData.get("price"));
  const cost = num(formData.get("material_cost"));
  const amount = num(formData.get("amount"));
  const unit = formData.get("unit") === "yards" ? "yards" : "bags";
  const method = str(formData.get("payment_method"));
  const today = todayDallas();
  const worked = cur.scheduled_at?.slice(0, 10) ?? cur.job_date;
  const { error } = await sb.from("crm_jobs").update({
    ...(cur.status === "Completed" ? {} : { status: "Completed", job_date: worked && worked <= today ? worked : today, paid: !!method }),
    ...(method ? { paid: true, payment_method: method } : {}),
    ...(price != null ? { price } : {}),
    ...(cost != null ? { material_cost: cost } : {}),
    // The real amount replaces a blank or "Estimated 50 bags".
    ...(amount != null ? { qty: amount, ...(!cur.detail || /^estimated \d+/i.test(cur.detail) ? { detail: `${amount} ${unit}` } : {}) } : {}),
  }).eq("id", job);
  if (error) { await undo(); return; }

  const { data: names } = await sb.from("crm_crew").select("id,name").in("id", reports.map((r) => r.crew_id));
  // He may have put these hours in already with "Job's done". Those count once: fix the line instead of adding another.
  const { data: had } = await sb.from("crm_labor").select("id,crew_id,paid_at").eq("job_id", job).is("work_date", null);
  const hoursOf = (r: CrewReport) => num(formData.get("hours_" + r.id)) ?? r.hours;
  const line = (r: CrewReport) => had?.find((l) => l.crew_id === r.crew_id);
  const add = reports.filter((r) => !line(r));
  for (const r of reports) {
    const l = line(r);
    if (l && !l.paid_at) await sb.from("crm_labor").update({ hours: hoursOf(r) }).eq("id", l.id);
  }
  const { error: labErr } = add.length ? await sb.from("crm_labor").insert(add.map((r) => ({
    job_id: job, worker: names?.find((n) => n.id === r.crew_id)?.name ?? "", hours: hoursOf(r), rate: LABOR_RATE,
  }))) : { error: null };
  if (labErr) { await undo(); return; }

  const { data: photos } = await sb.from("crm_crew_photos").select("path").eq("job_id", job).eq("visit", false).in("crew_id", reports.map((r) => r.crew_id)).eq("uploaded", true);
  const { data: have } = await sb.from("crm_job_photos").select("path").eq("job_id", job);
  const fresh = (photos ?? []).filter((p) => !have?.some((h) => h.path === p.path));
  if (fresh.length) await sb.from("crm_job_photos").insert(fresh.map((p) => ({ job_id: job, path: p.path, kind: "after" })));

  revalidatePath("/admin", "layout");
}

/** An estimate visit he checked: one hour of pay, and it stays an open quote. */
export async function approveVisit(formData: FormData) {
  const sb = await requireAdmin();
  const { error } = await sb.rpc("approve_visit", { p_job: String(formData.get("job_id")), p_reports: formData.getAll("report").map(String), p_price: num(formData.get("price")) });
  if (error) console.error("approve visit failed:", error.message);
  revalidatePath("/admin", "layout");
}

/** He paid someone: settle exactly the hours that were on his screen, together, so they can be put back together. */
export async function payCrew(formData: FormData) {
  const sb = await requireAdmin();
  const ids = formData.getAll("line").map(String);
  if (ids.length) await sb.from("crm_labor").update({ paid_at: new Date().toISOString() }).in("id", ids).is("paid_at", null);
  revalidatePath("/admin", "layout");
}
export async function undoPay(formData: FormData) {
  const sb = await requireAdmin();
  const ids = formData.getAll("line").map(String);
  if (ids.length) await sb.from("crm_labor").update({ paid_at: null }).in("id", ids);
  revalidatePath("/admin", "layout");
}

/** Sign up one of Harrison's own devices. Only the real notification services are accepted. */
export async function saveAdminPhone(p: { endpoint: string; p256dh: string; auth: string }): Promise<boolean> {
  const sb = await requireAdmin();
  if (!/^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//.test(p.endpoint)) return false;
  const { error } = await sb.from("crm_admin_push").upsert({ endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth }, { onConflict: "endpoint" });
  return !error;
}
