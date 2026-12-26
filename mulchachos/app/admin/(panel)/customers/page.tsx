import { redirect } from "next/navigation";

// The Clients page replaced this one.
export default function Page() {
  redirect("/admin/clients");
}
