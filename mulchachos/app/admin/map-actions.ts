"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { geocode, hasStreet } from "@/lib/geocode";

/** Find a pin for addresses that are new or were edited. Ten at a time; returns how many were added. */
export async function placePins(): Promise<number> {
  const sb = await supabaseServer();
  const { data: ok } = await sb.rpc("is_admin");
  if (!ok) return 0;
  const { data } = await sb.from("crm_customers").select("id,address,zip,geo_address").not("address", "is", null);
  const todo = (data ?? []).filter((c) => c.address !== c.geo_address && hasStreet(c.address)).slice(0, 10);
  const found = await Promise.all(todo.map(async (c) => {
    const spot = await geocode(c.address, c.zip);
    if (spot === "failed") return 0; // try again next time
    await sb.from("crm_customers").update({ lat: spot?.lat ?? null, lng: spot?.lng ?? null, geo_address: c.address, ...(spot?.zip && !c.zip ? { zip: spot.zip } : {}) }).eq("id", c.id);
    return spot ? 1 : 0;
  }));
  const added = found.reduce((s: number, n) => s + n, 0);
  if (added) revalidatePath("/admin/map");
  return added;
}
