"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { LABOR_RATE, todayDallas } from "@/lib/tracker";
import { sendFromHarrison } from "@/lib/notify";
import { openQuote, quoteUrl, storeQuote, type QuoteItem } from "@/lib/quote-store";
import { findCustomer } from "@/lib/people";
import { tellCrew } from "@/lib/crew-push";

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

/** datetime-local gives "2026-12-28T10:00". Keep it as Dallas wall-clock time. */
function normalizeWhen(v: FormDataEntryValue | null) {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  return s.length === 16 ? s + ":00" : s;
}

function refresh(customerId?: string) {
  revalidatePath("/admin/followups");
  revalidatePath("/admin/schedule");
  revalidatePath("/admin/clients");
  if (customerId) revalidatePath(`/admin/clients/${customerId}`);
}

/** Remember that a sales text went out, for the four-a-year limit. */
async function logText(sb: Awaited<ReturnType<typeof requireAdmin>>, customerId: string, kind: string) {
  const { error } = await sb.from("crm_touches").insert({ customer_id: customerId, kind, sent_on: todayDallas() });
  if (error) console.error("text log failed:", error.message);
}

/** Mark a follow-up done or skipped. Annual ones move the next date out a year. */
export async function completeFollowUp(formData: FormData) {
  const sb = await requireAdmin();
  const kind = String(formData.get("kind"));
  const result = String(formData.get("result")) === "skip" ? "skip" : "done";
  const customerId = String(formData.get("customer_id"));
  const jobId = String(formData.get("job_id") ?? "");

  if (kind === "quote" && jobId) {
    const { data: q } = await sb.from("crm_jobs").select("remind_on").eq("id", jobId).maybeSingle();
    // A saved reminder that comes due makes the quote live again for another two weeks.
    const revive = q?.remind_on ? { remind_on: null, quote_anchor: todayDallas() } : {};
    await sb.from("crm_jobs").update({ quote_followup_at: todayDallas(), text_draft: null, ...revive }).eq("id", jobId);
  } else if (kind === "annual") {
    await sb.from("crm_customers").update({ last_annual_checkin: todayDallas() }).eq("id", customerId);
  } else if (jobId && (kind === "48h" || kind === "6mo")) {
    await sb.from("crm_jobs").update({ [kind === "48h" ? "checkin_48h" : "checkin_6mo"]: result }).eq("id", jobId);
  }
  // Quote follow-ups answer something they asked for, so they don't count toward the limit.
  if (result === "done" && kind !== "quote") await logText(sb, customerId, kind);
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
    no_texts: formData.get("no_texts") === "on",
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
    material_cost: numOrNull(formData.get("material_cost")),
    labor_hours: numOrNull(formData.get("labor_hours")),
    other_cost: numOrNull(formData.get("other_cost")),
    scheduled_at: normalizeWhen(formData.get("scheduled_at")),
    appointment_type: ["estimate", "job"].includes(String(formData.get("appointment_type")))
      ? String(formData.get("appointment_type"))
      : null,
  };
  if (id) await tellCrew(sb, id, () => sb.from("crm_jobs").update(row).eq("id", id));
  else await sb.from("crm_jobs").insert(row);
  refresh(customerId);
}

/** Put a job or estimate on the schedule (or take it off with no time). */
export async function setAppointment(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("job_id"));
  const customerId = String(formData.get("customer_id"));
  const when = normalizeWhen(formData.get("scheduled_at"));
  const { data: was } = await sb.from("crm_jobs").select("*").eq("id", id).maybeSingle();
  // A visit's own row is never the job. The job has a row of its own.
  const type = String(formData.get("appointment_type")) === "job" && !was?.visit_for ? "job" : "estimate";
  const price = was?.visit_for ? null : numOrNull(formData.get("price"));

  const update: Record<string, unknown> = when
    ? { scheduled_at: when, appointment_type: type }
    : { scheduled_at: null, appointment_type: null };
  if (price != null) update.price = price;
  if (when && type === "job") {
    update.job_date = when.slice(0, 10);
    update.status = "Scheduled";
  }
  await tellCrew(sb, id, () => sb.from("crm_jobs").update(update).eq("id", id));
  refresh(customerId);
}

/** One tap on the dashboard: this job has been paid. */
export async function markPaid(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("job_id"));
  const method = text(formData.get("payment_method"));
  await sb.from("crm_jobs").update({ paid: true, ...(method ? { payment_method: method } : {}) }).eq("id", id);
  revalidatePath("/admin/today");
  refresh(String(formData.get("customer_id") ?? ""));
}

/** He tapped the payment text (or says he didn't send it after all). One ask a day is enough to count. */
export async function askedForPayment(id: string, sent: boolean) {
  const sb = await requireAdmin();
  const today = todayDallas();
  const { data } = await sb.from("crm_jobs").select("pay_texts,customer_id").eq("id", id).maybeSingle();
  if (!data) return;
  const days = (data.pay_texts ?? []) as string[];
  const has = days.at(-1) === today;
  if (has === sent) return;
  await sb.from("crm_jobs").update({ pay_texts: sent ? [...days, today] : days.slice(0, -1) }).eq("id", id);
  revalidatePath("/admin/today");
  revalidatePath(`/admin/clients/${data.customer_id}`);
}

/** Whether an invoice goes with the payment text, and what it says. */
export async function saveInvoice(id: string, v: { on?: boolean; line?: string }) {
  const sb = await requireAdmin();
  const { data } = await sb.from("crm_jobs").update({
    ...(v.on !== undefined ? { invoice: v.on } : {}),
    ...(v.line !== undefined ? { invoice_line: v.line.trim().slice(0, 400) || null } : {}),
  }).eq("id", id).select("customer_id").maybeSingle();
  revalidatePath("/admin/today");
  if (data) revalidatePath(`/admin/clients/${data.customer_id}`);
}

function refreshMoney(customerId?: string) {
  revalidatePath("/admin/money");
  revalidatePath("/admin/today");
  if (customerId) revalidatePath(`/admin/clients/${customerId}`);
}

/** Add a crew line to a job. The name can stay blank and be filled in later. */
export async function addLabor(formData: FormData) {
  const sb = await requireAdmin();
  await sb.from("crm_labor").insert({
    job_id: String(formData.get("job_id")),
    worker: text(formData.get("worker")) ?? "",
    hours: numOrNull(formData.get("hours")) ?? 0,
    rate: numOrNull(formData.get("rate")) ?? 20,
  });
  refreshMoney(String(formData.get("customer_id") ?? ""));
}

export async function saveLabor(formData: FormData) {
  const sb = await requireAdmin();
  await sb.from("crm_labor").update({
    worker: text(formData.get("worker")) ?? "",
    hours: numOrNull(formData.get("hours")) ?? 0,
    rate: numOrNull(formData.get("rate")) ?? 20,
  }).eq("id", String(formData.get("id")));
  refreshMoney(String(formData.get("customer_id") ?? ""));
}

export async function deleteLabor(formData: FormData) {
  const sb = await requireAdmin();
  await sb.from("crm_labor").delete().eq("id", String(formData.get("id")));
  refreshMoney(String(formData.get("customer_id") ?? ""));
}

export async function saveExpense(formData: FormData) {
  const sb = await requireAdmin();
  const row = {
    vendor: text(formData.get("vendor")),
    expense_date: text(formData.get("expense_date")),
    amount: numOrNull(formData.get("amount")) ?? 0,
    category: text(formData.get("category")),
    job_id: text(formData.get("job_id")),
    notes: text(formData.get("notes")),
  };
  const id = String(formData.get("id") ?? "");
  if (id) await sb.from("crm_expenses").update(row).eq("id", id);
  else await sb.from("crm_expenses").insert(row);
  refreshMoney();
}

export async function deleteExpense(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("id"));
  const path = text(formData.get("receipt_path"));
  if (path) await sb.storage.from("receipts").remove([path]);
  await sb.from("crm_expenses").delete().eq("id", id);
  refreshMoney();
}

export async function addJobPhoto(formData: FormData) {
  const sb = await requireAdmin();
  const kind = String(formData.get("kind")) === "before" ? "before" : "after";
  await sb.from("crm_job_photos").insert({ job_id: String(formData.get("job_id")), path: String(formData.get("path")), kind });
  refreshMoney(String(formData.get("customer_id") ?? ""));
}

export async function deleteJobPhoto(formData: FormData) {
  const sb = await requireAdmin();
  await sb.storage.from("job-photos").remove([String(formData.get("path"))]);
  await sb.from("crm_job_photos").delete().eq("id", String(formData.get("id")));
  refreshMoney(String(formData.get("customer_id") ?? ""));
}

function refreshQuotes(customerId?: string) {
  revalidatePath("/admin/quotes");
  revalidatePath("/admin/today");
  revalidatePath("/admin/followups");
  if (customerId) revalidatePath(`/admin/clients/${customerId}`);
}

/** Save a quote to ask about again later. */
export async function snoozeQuote(formData: FormData) {
  const sb = await requireAdmin();
  const on = text(formData.get("remind_on"));
  if (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on)) return;
  await sb.from("crm_jobs").update({ remind_on: on }).eq("id", String(formData.get("job_id")));
  refreshQuotes(String(formData.get("customer_id") ?? ""));
}

/** Bring a saved or older quote back into the open list. */
export async function reviveQuote(formData: FormData) {
  const sb = await requireAdmin();
  await sb.from("crm_jobs").update({ remind_on: null, quote_anchor: todayDallas() }).eq("id", String(formData.get("job_id")));
  refreshQuotes(String(formData.get("customer_id") ?? ""));
}

/** They went elsewhere or never answered. */
export async function markQuoteLost(formData: FormData) {
  const sb = await requireAdmin();
  await sb.from("crm_jobs").update({ status: "Cancelled", remind_on: null }).eq("id", String(formData.get("job_id")));
  refreshQuotes(String(formData.get("customer_id") ?? ""));
}

/** Put someone on the calendar, for an estimate visit or a job. A new person can be typed in. */
export async function createAppointment(formData: FormData) {
  const sb = await requireAdmin();
  const when = normalizeWhen(formData.get("scheduled_at"));
  if (!when) return;
  const type = String(formData.get("appointment_type")) === "job" ? "job" : "estimate";
  let customerId = text(formData.get("customer_id"));
  if (!customerId) {
    const name = text(formData.get("name"));
    if (!name) return;
    const { data: created } = await sb
      .from("crm_customers")
      .insert({ name, phone: text(formData.get("phone")), email: text(formData.get("email")), address: text(formData.get("address")), lead_source: text(formData.get("lead_source")) })
      .select("id")
      .single();
    customerId = created?.id ?? null;
  }
  if (!customerId) return;
  const address = text(formData.get("address"));
  if (address) await sb.from("crm_customers").update({ address }).eq("id", customerId).is("address", null);

  // A visit for someone with one open quote goes on that quote, instead of starting a second one.
  if (type === "estimate") {
    const { data: open } = await sb.from("crm_jobs").select("id,material,detail").eq("customer_id", customerId).eq("status", "Quoted").is("scheduled_at", null).limit(2);
    if (open?.length === 1) {
      const price = numOrNull(formData.get("price"));
      await sb.from("crm_jobs").update({
        scheduled_at: when, appointment_type: "estimate", remind_on: null,
        material: text(formData.get("material")) ?? open[0].material, detail: text(formData.get("detail")) ?? open[0].detail, ...(price != null ? { price } : {}),
      }).eq("id", open[0].id);
      for (const p of ["/admin/schedule", "/admin/today", "/admin/clients"]) revalidatePath(p);
      return;
    }
  }
  await sb.from("crm_jobs").insert({
    customer_id: customerId,
    status: type === "job" ? "Scheduled" : "Quoted",
    appointment_type: type,
    scheduled_at: when,
    job_date: type === "job" ? when.slice(0, 10) : null,
    price: numOrNull(formData.get("price")),
    material: text(formData.get("material")),
    detail: text(formData.get("detail")),
  });
  revalidatePath("/admin/schedule");
  revalidatePath("/admin/today");
  revalidatePath("/admin/clients");
}


/** Email a quote to the customer from harrison@prestonhollowmulchachos.com. */
export async function emailQuote(input: {
  customerId: string;
  jobId: string;
  to: string;
  subject: string;
  body: string;
  title?: string;
  intro: string;
  items: QuoteItem[];
  notes: string;
}): Promise<{ ok: boolean; error?: string }> {
  const sb = await requireAdmin();
  const to = input.to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: "That email address doesn't look right." };
  if (!input.subject.trim() || !input.body.trim()) return { ok: false, error: "Subject and message can't be empty." };
  const q = await storeQuote(sb, input);
  if ("error" in q) return { ok: false, error: q.error };
  const r = await sendFromHarrison({
    to,
    subject: input.subject.trim(),
    text: input.body.trim(),
    link: { label: "Open your quote", url: quoteUrl(q.key) },
  });
  if (!r.ok) return r;
  await sb.from("crm_quotes").update({ via: "email", sent_to: to }).eq("id", q.id);
  await openQuote(sb, input.jobId, q.total);
  await sb.from("crm_jobs").update({ quote_draft: null }).eq("id", input.jobId);
  // Save the address on the customer if they had none, and note the send on the job.
  const { data: cu } = await sb.from("crm_customers").select("email").eq("id", input.customerId).maybeSingle();
  if (cu && !cu.email) await sb.from("crm_customers").update({ email: to }).eq("id", input.customerId);
  const { data: job } = await sb.from("crm_jobs").select("notes").eq("id", input.jobId).maybeSingle();
  if (job) {
    const line = `Quote emailed ${todayDallas()} ($${q.total})`;
    await sb.from("crm_jobs").update({ notes: job.notes ? `${job.notes}\n${line}` : line }).eq("id", input.jobId);
  }
  revalidatePath(`/admin/clients/${input.customerId}`);
  return { ok: true };
}

/** Delete one job, its crew lines and its photos. Receipts stay, just unlinked from the job. */
export async function deleteJob(jobId: string, customerId: string): Promise<{ ok: boolean; error?: string }> {
  const sb = await requireAdmin();
  const { data: ph } = await sb.from("crm_job_photos").select("path").eq("job_id", jobId);
  const paths = (ph ?? []).map((p) => p.path as string);
  const { error } = await tellCrew(sb, jobId, () => sb.from("crm_jobs").delete().eq("id", jobId));
  if (error) return { ok: false, error: error.message };
  if (paths.length) await sb.storage.from("job-photos").remove(paths);
  revalidatePath(`/admin/clients/${customerId}`);
  revalidatePath("/admin/clients");
  revalidatePath("/admin/today");
  return { ok: true };
}

/** Delete one quote from the quote log, and its old PDF if it has one. The job and customer stay. */
export async function deleteQuoteLog(quoteId: string, customerId: string): Promise<{ ok: boolean; error?: string }> {
  const sb = await requireAdmin();
  const { data: q } = await sb.from("crm_quotes").select("pdf_path").eq("id", quoteId).maybeSingle();
  const { error } = await sb.from("crm_quotes").delete().eq("id", quoteId);
  if (error) return { ok: false, error: error.message };
  if (q?.pdf_path) await sb.storage.from("quotes").remove([q.pdf_path as string]);
  revalidatePath("/admin/quotes");
  revalidatePath(`/admin/clients/${customerId}`);
  return { ok: true };
}

/** Delete a client and all of their jobs, crew lines and photos. Receipts stay, unlinked. */
export async function deleteClient(customerId: string): Promise<{ ok: boolean; error?: string }> {
  const sb = await requireAdmin();
  const { data: jobs } = await sb.from("crm_jobs").select("id").eq("customer_id", customerId);
  const ids = (jobs ?? []).map((j) => j.id as string);
  let paths: string[] = [];
  if (ids.length) {
    const { data: ph } = await sb.from("crm_job_photos").select("path").in("job_id", ids);
    paths = (ph ?? []).map((p) => p.path as string);
  }
  const { data: qp } = await sb.from("crm_quotes").select("pdf_path").eq("customer_id", customerId);
  const quotePaths = (qp ?? []).map((q) => q.pdf_path as string | null).filter((x): x is string => !!x);
  const { error } = await sb.from("crm_customers").delete().eq("id", customerId);
  if (error) return { ok: false, error: error.message };
  if (paths.length) await sb.storage.from("job-photos").remove(paths);
  if (quotePaths.length) await sb.storage.from("quotes").remove(quotePaths);
  for (const p of ["/admin/clients", "/admin/today", "/admin/schedule", "/admin/quotes", "/admin/follow-ups"]) revalidatePath(p);
  return { ok: true };
}


/** Turn a website request into a tracker client with a Quoted job, then open it ready to quote. */
export async function addRequestToTracker(requestId: string) {
  const sb = await requireAdmin();
  const { data: r } = await sb.from("estimate_requests").select("*").eq("id", requestId).maybeSingle();
  if (!r) return;

  // Already in the tracker? Go to that client.
  const { data: linked } = await sb.from("crm_jobs").select("customer_id").eq("request_id", requestId).limit(1);
  if (linked?.[0]) redirect(`/admin/clients/${linked[0].customer_id}`);

  // Reuse a client with the same phone or email, otherwise make one.
  const email = text(r.email);
  const { data: people } = await sb.from("crm_customers").select("id,phone,email");
  let customerId: string | null = findCustomer(people ?? [], text(r.phone), email)?.id ?? null;
  if (!customerId) {
    const { data: created } = await sb
      .from("crm_customers")
      .insert({
        name: r.name && r.name !== "No name given" ? r.name : `New customer (…${String(r.phone ?? "").replace(/\D/g, "").slice(-4)})`,
        phone: text(r.phone),
        email,
        address: text(r.address),
        zip: text(r.zip),
        lead_source: r.source?.startsWith("meta")
          ? `Meta ad (${r.source})`
          : r.source && r.source !== "website"
            ? r.source
            : "Website",
        notes: text(r.notes),
      })
      .select("id")
      .single();
    customerId = created?.id ?? null;
  }
  if (!customerId) return;

  const facts = [
    r.notes ? `They wrote: ${r.notes}` : "",
    r.square_feet ? `Area: ${r.square_feet} sq ft` : "",
    r.depth_inches ? `Depth: ${Number(r.depth_inches)} in` : "",
    r.yards ? `Yards: ${r.yards}` : "",
    r.weed_fabric ? "Wants weed fabric" : "",
    r.edging ? "Wants edging" : "",
    r.limited_access ? "Limited access" : "",
    r.site_visit ? "Asked for someone to come out and look" : "",
  ].filter(Boolean);

  await sb.from("crm_jobs").insert({
    customer_id: customerId,
    request_id: requestId,
    status: "Quoted",
    material: text(r.material_name) ?? "Other",
    detail: text(r.notes),
    quote_notes: facts.join("\n") || null,
  });
  for (const pth of ["/admin/clients", "/admin/requests", "/admin/today", "/admin/quotes"]) revalidatePath(pth);
  redirect(`/admin/clients/${customerId}`);
}

/** Texted (or skipped) for this spring. Also moves their yearly check-in out a year. */
export async function markSpringDone(formData: FormData) {
  const sb = await requireAdmin();
  const id = text(formData.get("customer_id"));
  if (!id) return;
  await sb.from("crm_customers").update({ last_annual_checkin: todayDallas() }).eq("id", id);
  if (formData.get("result") !== "skip") await logText(sb, id, "season");
  revalidatePath("/admin/spring");
  revalidatePath("/admin/followups");
}

/** What came of offering rock to a mulch customer: texted, skipped, or interested. */
export async function rockAnswer(formData: FormData) {
  const sb = await requireAdmin();
  const id = text(formData.get("customer_id"));
  const result = String(formData.get("result"));
  if (!id) return;
  const { data: cur } = await sb.from("crm_customers").select("rock_asked_on").eq("id", id).maybeSingle();
  if (!cur) return;
  const already = cur.rock_asked_on === todayDallas();
  await sb.from("crm_customers").update({ rock_asked_on: todayDallas() }).eq("id", id);
  if (result === "done" && !already) await logText(sb, id, "rock");
  if (result === "yes") {
    // A double tap must not open two leads.
    const { data: open } = await sb.from("crm_jobs").select("id").eq("customer_id", id).eq("material", "Rock").in("status", ["Quoted", "Scheduled"]).limit(1);
    if (!open || open.length === 0) {
      await sb.from("crm_jobs").insert({ customer_id: id, status: "Quoted", material: "Rock", detail: "Interested in rock, needs a look and a price", quote_anchor: todayDallas() });
    }
  }
  revalidatePath("/admin/spring");
  refreshJob(id);
}

/** They want the same again. Goes to Schedule under "Needs a time". */
export async function bookReorder(formData: FormData) {
  const sb = await requireAdmin();
  const id = text(formData.get("customer_id"));
  if (!id) return;
  // A double tap must not book the job twice.
  const { data: open } = await sb.from("crm_jobs").select("id").eq("customer_id", id).eq("status", "Scheduled").limit(1);
  if (!open || open.length === 0) {
    const { error } = await sb.from("crm_jobs").insert({
      customer_id: id, status: "Scheduled", material: text(formData.get("material")), detail: text(formData.get("detail")), price: numOrNull(formData.get("price")),
    });
    if (error) throw new Error("The job didn't save. Try again.");
  }
  await sb.from("crm_customers").update({ last_annual_checkin: todayDallas() }).eq("id", id);
  revalidatePath("/admin/spring");
  refreshJob(id);
}

/** Fill in a missing phone number. Returns what went wrong, or "" when saved. */
export async function savePhone(_prev: string, formData: FormData): Promise<string> {
  const sb = await requireAdmin();
  const id = text(formData.get("customer_id"));
  const digits = String(formData.get("phone") ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (!id || digits.length !== 10) return "That needs to be a 10-digit number.";
  const { data: all } = await sb.from("crm_customers").select("id,name,phone,email");
  const owner = findCustomer((all ?? []).filter((c) => c.id !== id), digits, null);
  if (owner) return `${owner.name} already has that number. They may be the same person.`;
  const { error } = await sb.from("crm_customers").update({ phone: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` }).eq("id", id);
  if (error) return "That didn't save. Try again.";
  revalidatePath("/admin/spring");
  refresh(id);
  return "";
}

function refreshJob(customerId: string) {
  refresh(customerId);
  for (const p of ["/admin/today", "/admin/quotes", "/admin/money"]) revalidatePath(p);
}

/** The customer accepted. The job moves to Schedule under "Needs a time". */
export async function acceptQuote(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("job_id"));
  const { data: job } = await sb.from("crm_jobs").select("appointment_type").eq("id", id).maybeSingle();
  // A visit's time isn't the job's time. The database keeps the visit, and its crew, on a row of its own.
  const visit = job?.appointment_type === "estimate" ? { scheduled_at: null, appointment_type: null } : {};
  await sb.from("crm_jobs").update({ status: "Scheduled", remind_on: null, ...visit }).eq("id", id).eq("status", "Quoted");
  refreshJob(String(formData.get("customer_id")));
}

/** Finished, with the final price, how they paid (or not yet), and what it cost if he has it. */
/** What the materials cost on a finished job, typed straight into Money. 0 means there were none. */
export async function saveJobCost(formData: FormData) {
  const sb = await requireAdmin();
  const cost = numOrNull(formData.get("material_cost"));
  if (cost == null || cost < 0) return;
  await sb.from("crm_jobs").update({ material_cost: cost }).eq("id", String(formData.get("id")));
  for (const p of ["money", "today", "clients"]) revalidatePath(`/admin/${p}`, "layout");
}

export async function finishJob(formData: FormData) {
  const sb = await requireAdmin();
  const id = String(formData.get("job_id"));
  const { data: cur } = await sb.from("crm_jobs").select("job_date,status").eq("id", id).maybeSingle();
  // Already finished: a second tap must not add the crew hours twice.
  if (!cur || cur.status === "Completed") return;
  const today = todayDallas();
  const method = text(formData.get("payment_method"));
  const price = numOrNull(formData.get("price"));
  const materialCost = numOrNull(formData.get("material_cost"));
  const hours = numOrNull(formData.get("hours"));
  const { error } = await sb.from("crm_jobs").update({
    status: "Completed",
    // Keep the date it was booked for, unless that is still ahead of us.
    job_date: cur.job_date && cur.job_date <= today ? cur.job_date : today,
    paid: !!method,
    ...(method ? { payment_method: method } : {}),
    ...(price != null ? { price } : {}),
    ...(materialCost != null ? { material_cost: materialCost } : {}),
  }).eq("id", id);
  if (!error && hours) {
    const { data: line } = await sb.from("crm_labor").insert({ job_id: id, worker: text(formData.get("worker")) ?? "", hours, rate: LABOR_RATE }).select("crew_id").single();
    // If that person also sent his hours in, this settles them, so they aren't counted twice.
    if (line?.crew_id) await sb.from("crm_crew_reports").update({ approved_at: new Date().toISOString() }).eq("job_id", id).eq("crew_id", line.crew_id).eq("visit", false).is("approved_at", null);
  }
  refreshJob(String(formData.get("customer_id")));
}
