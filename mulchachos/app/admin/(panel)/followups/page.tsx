import { redirect } from "next/navigation";

// Follow-ups live in People now. Old links and bookmarks still work.
export default function FollowUpsPage() {
  redirect("/admin/clients?view=due");
}
