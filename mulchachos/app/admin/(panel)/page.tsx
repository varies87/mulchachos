import { redirect } from "next/navigation";

// The admin opens on Today. Prices and the rest of Setup live at /admin/setup.
export default function AdminHome() {
  redirect("/admin/today");
}
