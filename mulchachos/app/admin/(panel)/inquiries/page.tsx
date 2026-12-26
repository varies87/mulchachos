import { redirect } from "next/navigation";

// Messages now show at the top of Requests.
export default function Page() {
  redirect("/admin/requests");
}
