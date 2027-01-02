"use server";

import { generateText } from "ai";
import { supabaseServer } from "@/lib/supabase-server";
import { priceList } from "@/lib/prices";
import { ADVISOR_MODEL, advisorSystem } from "@/lib/advisor";

export interface AdvisorResult {
  text?: string;
  error?: string;
}

/** Claude reviews one website request, with the customer's history and photos. */
export async function reviewRequest(requestId: string): Promise<AdvisorResult> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { error: "Sign in again." };
  if (!(await sb.rpc("is_admin")).data) return { error: "This account can't use this." };

  // RLS limits this to admins, so a non-admin simply gets no row.
  const { data: r } = await sb.from("estimate_requests").select("*").eq("id", requestId).maybeSingle();
  if (!r) return { error: "Request not found." };

  // Anyone with this phone or email already in the tracker?
  const digits = String(r.phone ?? r.contact ?? "").replace(/\D/g, "").slice(-10);
  const { data: people } = await sb.from("crm_customers").select("id,name,phone,email,notes,preferences,future_projects");
  const match = (people ?? []).find(
    (p) =>
      (digits.length === 10 && String(p.phone ?? "").replace(/\D/g, "").slice(-10) === digits) ||
      (r.email && p.email && String(p.email).toLowerCase() === String(r.email).toLowerCase())
  );
  let history = "No past jobs on file. New customer.";
  if (match) {
    const { data: jobs } = await sb.from("crm_jobs").select("job_date,material,detail,price,status,paid").eq("customer_id", match.id);
    history = `Existing customer ${match.name}. Notes: ${match.notes ?? "none"}. Preferences: ${match.preferences ?? "none"}. Mentioned wanting: ${match.future_projects ?? "nothing"}. Jobs: ${
      (jobs ?? []).map((j) => `${j.status} ${j.job_date ?? ""} ${j.material ?? ""} ${j.detail ?? ""} $${j.price ?? "?"}${j.status === "Completed" ? (j.paid ? " paid" : " unpaid") : ""}`).join("; ") || "none"
    }`;
  }

  const facts = [
    `Name: ${r.name}`,
    `Phone: ${r.phone ?? r.contact ?? "none"}  Email: ${r.email ?? "none"}`,
    `Address: ${r.address ?? "none"} ${r.zip ?? ""}`,
    `Material: ${r.material_name ?? "not picked"}`,
    `Area: ${r.square_feet ?? "?"} sq ft, depth ${r.depth_inches ?? "?"} in, yards ${r.yards ?? "?"}`,
    `Add-ons: fabric ${r.weed_fabric ? "yes" : "no"}, limited access ${r.limited_access ? "yes" : "no"}, edging ${r.edging ? "yes" : "no"}, on-site estimate requested ${r.site_visit ? "yes" : "no"}`,
    `Website estimate: ${r.estimated_total ?? r.estimate_total ?? "none (did not use the estimator)"}`,
    `Timing: ${r.preferred_time ?? r.timing ?? "not given"}`,
    `Their notes: ${r.notes ?? "none"}`,
    `Photos attached: ${(r.photo_paths ?? []).length}`,
    `Tracker history: ${history}`,
  ].join("\n");

  // Up to four photos, signed so they can be read for a few minutes.
  const images: URL[] = [];
  const paths: string[] = (r.photo_paths ?? []).slice(0, 4);
  if (paths.length > 0) {
    const { data: urls } = await sb.storage.from("estimate-photos").createSignedUrls(paths, 300);
    for (const u of urls ?? []) if (u.signedUrl) images.push(new URL(u.signedUrl));
  }

  try {
    const { text } = await generateText({
      model: ADVISOR_MODEL,
      system: advisorSystem(await priceList()),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `Review this request.\n\n${facts}` },
            ...images.map((image) => ({ type: "image" as const, image })),
          ],
        },
      ],
      maxOutputTokens: 2000,
    });
    return { text: text.trim() };
  } catch (e) {
    console.error("advisor failed:", e);
    return { error: "Claude couldn't review this right now. Try again in a minute." };
  }
}
