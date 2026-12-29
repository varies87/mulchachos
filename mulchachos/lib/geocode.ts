// Turns a street address into a pin, using the US Census address lookup (free,
// no key). Only the address is sent, never a name.

export interface Spot { lat: number; lng: number; zip: string | null }

export const hasStreet = (address: string | null): address is string => !!address && /^\d+\s+\S/.test(address.trim());

export async function geocode(address: string, zip: string | null): Promise<Spot | null | "failed"> {
  const clean = address.replace(/\s*\(.*?\)/g, "").trim();
  const full = /,\s*TX\b/i.test(clean) ? clean : `${clean}, Dallas, TX`;
  const q = /\b7\d{4}\b/.test(full) || !zip ? full : `${full} ${zip}`;
  try {
    const res = await fetch(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${new URLSearchParams({ address: q, benchmark: "Public_AR_Current", format: "json" })}`, { signal: AbortSignal.timeout(12000), cache: "no-store" });
    if (!res.ok) return "failed";
    const hit = (await res.json())?.result?.addressMatches?.[0];
    if (!hit) return null;
    const lat = Number(hit.coordinates?.y), lng = Number(hit.coordinates?.x);
    // Anything outside North Texas is a wrong match, not a customer.
    if (!(lat > 32.2 && lat < 33.6 && lng > -97.8 && lng < -96)) return null;
    return { lat, lng, zip: hit.addressComponents?.zip ?? null };
  } catch {
    return "failed";
  }
}
