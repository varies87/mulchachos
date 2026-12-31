import { getActiveMaterials, getDiscountTiers, getFabricTiers, getPricingSettings } from "@/lib/materials";
import { BAGS_PER_YARD, bagPrice } from "@/lib/pricing";
import { EXTRA_PRICES } from "@/lib/quote";

/**
 * The one price list. It is what the website uses, set on the Setup page, plus a few
 * things the website doesn't sell. Jarvis, the quote writer and the request review all read this.
 */
export async function priceList(): Promise<string> {
  try {
    const [materials, tiers, fabric, s] = await Promise.all([getActiveMaterials(), getDiscountTiers(), getFabricTiers(), getPricingSettings()]);
    const lines = materials.map((m) => {
      const base = Number(m.cost_per_yard);
      const off = tiers.filter((t) => t.category === m.category).map((t) => ({ from: Number(t.min_yards), rate: Math.max(0, base - Number(t.discount_per_yard)) })).sort((a, b) => a.from - b.from);
      if (m.category === "mulch") {
        return `- ${m.name}: ${bagPrice(base)} per 2 cu ft bag${off.map((t) => `, ${bagPrice(t.rate)} from ${Math.round(t.from * BAGS_PER_YARD)} bags`).join("")}`;
      }
      return `- ${m.name}: $${base} per cubic yard${off.map((t) => `, $${t.rate} from ${t.from} yards`).join("")}`;
    });
    const fab = [...fabric].sort((a, b) => a.min_sqft - b.min_sqft);
    if (fab.length) {
      lines.push(`- Heavy duty weed fabric, installed, by area: ${fab.map((t) => `$${Number(t.price_per_sqft).toFixed(2)} per sq ft${Number(t.min_sqft) > 0 ? ` from ${t.min_sqft} sq ft` : ""}`).join(", ")}. An area just under a size never costs more than that size would.`);
    }
    const notes = [
      "A rate \"from\" an amount applies to the whole order once it reaches that amount.",
      Number(s.minimum_job) > 0 ? `Rock jobs have a $${Number(s.minimum_job)} minimum.` : "",
      Number(s.mulch_min_yards) > 0 ? `Mulch has a ${Math.round(Number(s.mulch_min_yards) * BAGS_PER_YARD)} bag minimum.` : "",
    ].filter(Boolean).join(" ");
    return [...lines, notes, "Not on the website:", ...EXTRA_PRICES.map((p) => `- ${p}`)].join("\n");
  } catch (e) {
    console.error("price list failed:", e);
    return "The price list didn't load. Don't use a price from anywhere else: ask Harrison for it.";
  }
}
