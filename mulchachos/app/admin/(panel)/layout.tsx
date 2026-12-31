import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { getAdminEmail, getCustomers, getJobs, getSb } from "@/lib/admin-data";
import { signOut } from "../actions";
import SectionTabs from "@/components/admin/SectionTabs";
import AdminNav, { type NavCounts } from "@/components/admin/AdminNav";
import PinnedLists from "@/components/admin/PinnedLists";
import Todos from "@/components/admin/Todos";
import NewVersion from "@/components/admin/NewVersion";
import { isNewRequest } from "@/lib/request-stage";
import { getTodos } from "@/lib/todos";
import { buildFollowUps, todayDallas } from "@/lib/tracker";

export const dynamic = "force-dynamic";

// Lets the admin be installed as its own app on a computer or phone.
export const metadata: Metadata = {
  title: { absolute: "Mulchachos" },
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "Mulchachos", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#131516" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await getSb();
  const email = await getAdminEmail();

  if (!email) redirect("/admin/login");

  // Signed in is not the same as allowed. The allowlist is the real gate,
  // and RLS enforces it again at the database.
  // The badge counts load alongside it; RLS returns nothing to anyone else.
  const [{ data: admin }, { data: fresh }, { count: messages }, customers, jobs, todos] = await Promise.all([
    sb.from("admins").select("email").eq("email", email).maybeSingle(),
    sb.from("estimate_requests").select("id,status,phone,email,created_at").eq("status", "new"),
    sb.from("inquiries").select("id", { count: "exact", head: true }).eq("handled", false),
    getCustomers(),
    getJobs(),
    getTodos(sb),
  ]);

  if (!admin) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold">
          Not an admin account
        </h1>
        <p className="mt-3 text-[var(--muted)]">
          {email} is signed in but not on the allowlist. Add it to the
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
  const counts: NavCounts = {
    requests: (fresh ?? []).filter((r) => isNewRequest(r, customers, jobs)).length + (messages ?? 0),
    followups: buildFollowUps(customers, jobs).filter((f) => f.days <= 0).length,
    unpaid: jobs.filter((x) => x.status === "Completed" && !x.paid).length,
  };

  return (
    <div className="admin-shell min-h-screen">
      <NewVersion />
      <AdminNav counts={counts} signOut={signOut} />
      <div className="pb-32 pt-[env(safe-area-inset-top)] md:pb-10 md:pl-60"><PinnedLists bar={<Todos list={todos} today={todayDallas()} />} /><SectionTabs />{children}</div>
    </div>
  );
}
