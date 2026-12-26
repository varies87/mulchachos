import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { signOut } from "../actions";
import AdminNav, { type NavCounts } from "@/components/admin/AdminNav";
import { buildFollowUps, type Customer, type Job } from "@/lib/tracker";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();

  if (!auth.user) redirect("/admin/login");

  // Signed in is not the same as allowed. The allowlist is the real gate,
  // and RLS enforces it again at the database.
  const { data: admin } = await sb
    .from("admins")
    .select("email")
    .eq("email", auth.user.email)
    .maybeSingle();

  if (!admin) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold">
          Not an admin account
        </h1>
        <p className="mt-3 text-[var(--muted)]">
          {auth.user.email} is signed in but not on the allowlist. Add it to the
          admins table in Supabase.
        </p>
        <form action={signOut}>
          <button className="mt-6 text-sm text-[var(--clay)] underline underline-offset-4">
            Sign out
          </button>
        </form>
      </main>
    );
  }

  // Counts for the badges, so what needs you is visible from any page.
  const [{ count: requests }, { count: messages }, { data: cu }, { data: jb }] = await Promise.all([
    sb.from("estimate_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    sb.from("inquiries").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("crm_customers").select("*"),
    sb.from("crm_jobs").select("*"),
  ]);
  const jobs = (jb ?? []) as Job[];
  const counts: NavCounts = {
    requests: (requests ?? 0) + (messages ?? 0),
    followups: buildFollowUps((cu ?? []) as Customer[], jobs).filter((f) => f.days <= 0).length,
    unpaid: jobs.filter((x) => x.status === "Completed" && !x.paid).length,
  };

  return (
    <div className="admin-shell min-h-screen">
      <AdminNav counts={counts} signOut={signOut} />
      <div className="pb-24 md:pb-10 md:pl-60">{children}</div>
    </div>
  );
}
