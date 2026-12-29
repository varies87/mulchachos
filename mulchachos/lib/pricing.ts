import { DiscountTier, FabricTier, Material, PricingSettings } from "./materials";

// A cubic yard is 27 cubic feet. Spread D inches deep over A square feet:
//   yards = A * (D / 12) / 27  =  A * D / 324
export function yardsNeeded(squareFeet: number, depthInches: number): number {
  if (!squareFeet || !depthInches) return 0;
  return (squareFeet * depthInches) / 324;
}

// Round up to the quarter yard. You cannot buy a partial scoop.
export function billableYards(raw: number): number {
  return Math.ceil(raw * 4) / 4;
}

/** Best flat discount the yardage qualifies for, in dollars per yard. */
export function tierFor(
  tiers: DiscountTier[],
  category: string,
  yards: number
): DiscountTier | null {
  const eligible = tiers
    .filter((t) => t.category === category && yards >= t.min_yards)
    .sort((a, b) => b.min_yards - a.min_yards);
  return eligible[0] ?? null;
}

/** The next tier up, so the estimator can nudge toward it. */
export function nextTier(
  tiers: DiscountTier[],
  category: string,
  yards: number
): DiscountTier | null {
  const ahead = tiers
    .filter((t) => t.category === category && yards < t.min_yards)
    .sort((a, b) => a.min_yards - b.min_yards);
  return ahead[0] ?? null;
}

// How each material is billed. Every page and email uses these, so the
// policy reads the same everywhere a customer might later point to.
//   Mulch: billed for what is actually spread.
//   Rock: billed for what we bring. It can't go back to the supplier, and
//   any extra gets spread.
export const BILLING = {
  mulch: "Mulch is billed for what we actually spread.",
  rock:
    "Rock is billed for the amount we bring. We measure carefully to get it " +
    "right, but rock can't be returned to the supplier once it's loaded, so " +
    "if there's any extra, we spread it too.",
  rockShort: "Rock is billed for the amount we bring. Any extra gets spread too.",
  both:
    "Mulch is billed for what we actually spread. Rock is billed for the " +
    "amount we bring, and any extra gets spread too.",
}

/** The billing line for one material. */
export function billingNote(category: string, short = false): string {
  if (category === "mulch") return BILLING.mulch;
  return short ? BILLING.rockShort : BILLING.rock;
}

// Mulch is sold by the 2 cu ft bag: 27 / 2 = 13.5 bags to a cubic yard.
export const BAGS_PER_YARD = 13.5;

/** "20 bags (1.48 yd³)" for mulch, "2 yd³" for rock. */
export function volumeLabel(category: string, yards: number): string {
  if (category === "mulch") {
    return `${Math.round(yards * BAGS_PER_YARD)} bags (${yards.toFixed(2)} yd³)`;
  }
  return `${Number(yards.toFixed(2))} yd³`;
}

// Which prices the public site shows. Mulch is cheap and simple, so the
// number helps. Rock is a big ticket that reads better after a conversation,
// so customers see the quantity and we text them the price. The estimate is
// still calculated on the server for the owner email and the admin panel.
export function showsPrice(category: string): boolean {
  return category === "mulch";
}

export const ROCK_PRICE_NOTE = "We'll text you a price.";

/** What rock usually costs, so nobody leaves without a number. The floor is the job minimum set in the admin. */
export function rockRange(minimumJob: number): string {
  const top = "Most come in under $2,500, delivered and spread.";
  return minimumJob > 0 ? `Rock jobs start at $${minimumJob.toLocaleString("en-US")}. ${top}` : top.replace("Most", "Most rock jobs");
}

// Weed fabric is never priced on the site, so its cost can be set per job.
export const FABRIC_PRICE_NOTE = "Priced with your job. We'll text you that part.";

/**
 * Amount in words a homeowner understands: "32 bags" for mulch,
 * "2.5 cubic yards" for rock. volumeLabel keeps the yd³ detail for emails.
 */
export function amountLabel(category: string, yards: number): string {
  if (category === "mulch") {
    const bags = Math.round(yards * BAGS_PER_YARD);
    return `${bags} ${bags === 1 ? "bag" : "bags"}`;
  }
  const n = Number(yards.toFixed(2));
  return `${n} cubic ${n === 1 ? "yard" : "yards"}`;
}

/** "$8" or "$7.63": whole dollars when the price is whole. */
export function bagPrice(ratePerYard: number): string {
  const n = Math.round((ratePerYard / BAGS_PER_YARD) * 100) / 100;
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

/**
 * Customer-facing price: "$8" per bag for mulch. Rock shows "Priced per job"
 * instead of its per-yard rate (see showsPrice).
 */
export function unitPrice(m: { category: string; cost_per_yard: number }) {
  if (!showsPrice(m.category)) {
    return { priced: false, amount: "Priced per job", unit: "", short: "Priced per job" };
  }
  const mulch = m.category === "mulch";
  const n = mulch ? m.cost_per_yard / BAGS_PER_YARD : m.cost_per_yard;
  const amount = `$${Number.isInteger(Math.round(n * 100) / 100) ? Math.round(n) : n.toFixed(2)}`;
  return {
    priced: true,
    amount,
    unit: mulch ? "per bag" : "per cubic yard",
    short: mulch ? `${amount}/bag` : `${amount}/yd³`,
  };
}

export function minYardsFor(s: PricingSettings, category: string): number {
  return category === "mulch" ? s.mulch_min_yards : s.rock_min_yards;
}

/**
 * Weed fabric price. Takes the cheapest total available at any tier, so the
 * bill never drops when the area grows — no cliff at 199 vs 200 sqft.
 */
export function fabricPrice(tiers: FabricTier[], squareFeet: number): number {
  if (squareFeet <= 0 || tiers.length === 0) return 0;
  return Math.min(
    ...tiers.map((t) => Math.max(squareFeet, t.min_sqft) * t.price_per_sqft)
  );
}

export interface QuoteInput {
  material: Material;
  settings: PricingSettings;
  tiers: DiscountTier[];
  fabricTiers: FabricTier[];
  weedFabric: boolean;
  squareFeet: number;
  depthInches: number;
  zip: string;
  limitedAccess: boolean;
}

export interface LineItem {
  /** "fabric" marks the weed fabric line, whose price customers never see. */
  kind?: "material" | "fabric" | "other";
  label: string;
  detail?: string;
  amount: number;
}

export interface Quote {
  rawYards: number;
  yards: number;
  billedYards: number;
  minimumYards: number;
  minimumYardsApplied: boolean;
  ratePerYard: number;
  discountPerYard: number;
  savings: number;
  tier: DiscountTier | null;
  upcoming: DiscountTier | null;
  trips: number;
  lineItems: LineItem[];
  subtotal: number;
  total: number;
  /** Weed fabric's share of the total. Customers see total minus this. */
  fabricAmount: number;
  /** What a customer is shown: the total without weed fabric. */
  shownTotal: number;
  minimumApplied: boolean;
  deposit: number;
  instantBookable: boolean;
  reviewReasons: string[];
}

export function buildQuote(input: QuoteInput): Quote {
  const { material, settings, tiers, fabricTiers, weedFabric, squareFeet,
          depthInches, zip, limitedAccess } = input;
  const s = settings;

  const rawYards = yardsNeeded(squareFeet, depthInches);
  // Mulch is sold by the bag, so round to the nearest whole bag (at least
  // one). Rock rounds up to the next quarter yard.
  const mulch = material.category === "mulch";
  const toWholeBags = (y: number) => Math.round(y * BAGS_PER_YARD) / BAGS_PER_YARD;
  const yards = mulch
    ? rawYards > 0 ? Math.max(1, Math.round(rawYards * BAGS_PER_YARD)) / BAGS_PER_YARD : 0
    : billableYards(rawYards);

  // Small jobs are not worth a delivery, so a minimum applies.
  const minimumYards = mulch
    ? toWholeBags(minYardsFor(s, material.category))
    : minYardsFor(s, material.category);
  const minimumYardsApplied = yards > 0 && yards < minimumYards;
  const billedYards = minimumYardsApplied ? minimumYards : yards;

  // Flat dollars off the per-yard rate, never a percentage.
  const tier = tierFor(tiers, material.category, billedYards);
  const upcoming = nextTier(tiers, material.category, billedYards);
  const discountPerYard = tier ? tier.discount_per_yard : 0;
  const ratePerYard = Math.max(0, material.cost_per_yard - discountPerYard);
  const savings = discountPerYard * billedYards;
  const trips = Math.max(1, Math.ceil(billedYards / (s.yards_per_trip || 6)));

  const lineItems: LineItem[] = [];

  // Material rates are all-in: delivery and spreading are included. The
  // labour and delivery lines only appear if those settings are non-zero,
  // so nothing shows as a $0 line item.
  if (yards > 0) {
    lineItems.push({
      kind: "material",
      label: material.name,
      detail:
        material.category === "mulch"
          ? `${amountLabel("mulch", billedYards)} at ${bagPrice(ratePerYard)} a bag, delivered and spread`
          : `${billedYards.toFixed(2)} yd³ at $${ratePerYard}/yd³, delivered and spread`,
      // Mulch: whole bags times the per-bag price shown, so the total always
      // equals bags × price a bag exactly.
      amount: mulch
        ? Math.round(billedYards * BAGS_PER_YARD) * (Math.round((ratePerYard / BAGS_PER_YARD) * 100) / 100)
        : billedYards * ratePerYard,
    });

    if (weedFabric) {
      const fab = fabricPrice(fabricTiers, squareFeet);
      lineItems.push({
        kind: "fabric",
        label: "Heavy duty weed fabric",
        detail: `${squareFeet.toLocaleString()} sq ft at $${(fab / squareFeet).toFixed(2)}/sq ft`,
        amount: fab,
      });
    }

    if (s.labor_per_yard > 0) {
      lineItems.push({
        label: "Spreading",
        detail: `${yards.toFixed(2)} yd³ at $${s.labor_per_yard}/yd³`,
        amount: yards * s.labor_per_yard,
      });
    }

    if (s.delivery_fee > 0) {
      lineItems.push({
        label: "Delivery",
        detail: trips > 1 ? `${trips} trips` : "1 trip",
        amount: trips * s.delivery_fee,
      });
    }
  }

  if (limitedAccess && billedYards > 0) {
    lineItems.push({
      label: "Limited access",
      detail: "Wheelbarrow haul from the street",
      amount: billedYards * s.limited_access_surcharge,
    });
  }


  const subtotal = lineItems.reduce((sum, l) => sum + l.amount, 0);
  // The dollar job minimum is for rock. Mulch has its own bag minimum instead.
  const minimumApplied =
    material.category !== "mulch" && subtotal > 0 && subtotal < s.minimum_job;
  const total = minimumApplied ? s.minimum_job : subtotal;
  const fabricAmount = lineItems
    .filter((l) => l.kind === "fabric")
    .reduce((sum, l) => sum + l.amount, 0);
  const shownTotal = Math.max(0, total - fabricAmount);

  // Cases where quoting sight-unseen would lose money or force a callback.
  const reviewReasons: string[] = [];
  if (!material.instant_bookable) {
    reviewReasons.push(`${material.name} is priced by load and haul distance`);
  }
  if (billedYards > s.instant_book_yard_cap) {
    reviewReasons.push(`Jobs over ${s.instant_book_yard_cap} yd³ get walked first`);
  }
  if (zip.length === 5 && !s.service_zips.includes(zip)) {
    reviewReasons.push("Outside the standard service area");
  }

  return {
    rawYards,
    yards,
    billedYards,
    minimumYards,
    minimumYardsApplied,
    ratePerYard,
    discountPerYard,
    savings,
    tier,
    upcoming,
    trips,
    lineItems,
    subtotal,
    total,
    fabricAmount,
    shownTotal,
    minimumApplied,
    deposit: Math.round(total * s.deposit_rate),
    instantBookable: reviewReasons.length === 0 && billedYards > 0,
    reviewReasons,
  };
}

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
