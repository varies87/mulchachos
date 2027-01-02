import { describe, expect, it } from "vitest";
import { ZELLE, buildFollowUps, costed, exact, laborCost, needCosts, owedOn, payLate, payText, profit, type Customer, type Expense, type Job, type Labor } from "@/lib/tracker";
import { INVOICE_FROM, invoiceItems, invoiceOn, plainLine, type Invoice } from "@/lib/invoice";
import { quarterHours, worked } from "@/lib/crew";

// Only the fields a rule reads matter here, so the rest are left off.
const job = (j: Partial<Job>): Job => ({ id: "j1", customer_id: "c1", status: "Completed", created_at: "2026-12-01T12:00:00Z", price: null, ...j }) as Job;
const line = (l: Partial<Labor>): Labor => ({ id: "l1", job_id: "j1", worker: "Luke", hours: 1, rate: 20, ...l }) as Labor;
const person = (c: Partial<Customer>): Customer => ({ id: "c1", name: "Ann Example", phone: "2145550100", ...c }) as Customer;

describe("crew pay", () => {
  it("shows cents only when there are any", () => {
    expect(exact(70)).toBe("$70");
    expect(exact(67.5)).toBe("$67.50");
    expect(exact(1234.25)).toBe("$1,234.25");
  });
  it("owes only the hours not paid yet", () => {
    expect(owedOn([line({ hours: 3.5 }), line({ hours: 2.25 }), line({ hours: 4, paid_at: "2026-12-30" })])).toBe(115);
  });
  it("an estimate visit pays one hour", () => {
    expect(owedOn([line({ hours: 1 })])).toBe(20);
  });
  it("rounds the clock to quarter hours and never below one quarter", () => {
    expect(quarterHours(3 * 3600 + 20 * 60)).toBe(3.25);
    expect(quarterHours(60)).toBe(0.25);
    expect(worked(4 * 3600 + 12 * 60)).toBe("4 hr 12 min");
  });
});

describe("profit", () => {
  it("is price less materials, other costs and crew", () => {
    const p = profit(job({ price: 615, material_cost: 200, other_cost: 15 }), [line({ hours: 3.5 })]);
    expect(p?.amount).toBe(330);
  });
  it("is never shown without a price", () => {
    expect(profit(job({ material_cost: 100 }))).toBeNull();
  });
  it("crew hours alone do not make a job costed", () => {
    expect(costed(job({ price: 500 }))).toBe(false);
    expect(costed(job({ price: 500, material_cost: 0 }))).toBe(true);
    expect(costed(job({ price: 500 }), [{ job_id: "j1", amount: 40 } as Expense])).toBe(true);
  });
  it("counts named crew lines instead of the old hours field, not both", () => {
    expect(laborCost(job({ labor_hours: 5 }), [line({ hours: 2 })])).toBe(40);
    expect(laborCost(job({ labor_hours: 5 }))).toBe(100);
  });
  it("lists finished, priced, recent jobs that still need a cost", () => {
    const jobs = [
      job({ id: "a", price: 440, job_date: "2026-12-20" }),
      job({ id: "b", price: 440, job_date: "2026-12-28", material_cost: 180 }),
      job({ id: "c", price: 440, job_date: "2026-06-01" }),
      job({ id: "d", job_date: "2026-12-29" }),
      job({ id: "e", price: 300, status: "Scheduled", job_date: "2026-12-30" }),
      job({ id: "f", price: 900, job_date: "2026-12-31" }),
    ];
    expect(needCosts(jobs, [], "2026-10-01").map((j) => j.id)).toEqual(["f", "a"]);
  });
});

describe("asking for payment", () => {
  const done = job({ price: 440, job_date: "2026-12-28" });
  it("says who he is, the total, and where to Zelle", () => {
    const t = payText("Arleen Kain", done);
    expect(t).toContain("Harrison with the Mulchachos");
    expect(t).not.toContain("Preston Hollow");
    expect(t).toContain("$440");
    expect(t).toContain(ZELLE);
  });
  it("adds the invoice link when there is one", () => {
    expect(payText("Arleen Kain", done, "https://x.test/invoice/abc")).toContain("https://x.test/invoice/abc");
  });
  it("reminds three days after asking, not before", () => {
    const asked = job({ price: 440, pay_texts: ["2026-12-28"] });
    expect(payLate(asked, "2026-12-30")).toBe(false);
    expect(payLate(asked, "2026-12-31")).toBe(true);
    expect(payLate(done, "2027-01-30")).toBe(false);
  });
});

describe("invoices", () => {
  const inv = (v: Partial<Invoice>): Invoice => ({ no: 1, date: null, name: "Ann", address: null, total: 1200, paid: false, line: null, items: null, material: "Mulch", amount: "12 yards", ...v });
  it("turn on by themselves at $1,000, and his switch wins", () => {
    expect(INVOICE_FROM).toBe(1000);
    expect(invoiceOn({ price: 999 })).toBe(false);
    expect(invoiceOn({ price: 1000 })).toBe(true);
    expect(invoiceOn({ price: 400, invoice: true })).toBe(true);
    expect(invoiceOn({ price: 4000, invoice: false })).toBe(false);
  });
  it("lines always add up to the total", () => {
    for (const v of [inv({}), inv({ line: "Front beds" }), inv({ items: [{ description: "Mulch", amount: 900 }, { description: "Edging", amount: 300 }] })])
      expect(invoiceItems(v).reduce((s, i) => s + i.amount, 0)).toBe(1200);
  });
  it("says what is included and never mentions payment apps", () => {
    expect(plainLine("Mulch", "12 yards")).toBe("Mulch, 12 yards. Includes material, delivery, and install.");
    expect(plainLine("Other", null)).toContain("Landscape work");
    expect(plainLine("Rock", "3 yards")).not.toMatch(/zelle|venmo/i);
  });
});

describe("follow-ups", () => {
  const today = "2027-01-02";
  it("checks in two days after a job", () => {
    const f = buildFollowUps([person({})], [job({ job_date: "2027-01-01", price: 440 })], today).find((x) => x.kind === "48h");
    expect(f?.due).toBe("2027-01-03");
    expect(f?.days).toBe(1);
  });
  it("never lists someone who asked for no texts", () => {
    expect(buildFollowUps([person({ no_texts: true })], [job({ job_date: "2026-06-01", price: 440 })], today)).toEqual([]);
  });
  it("does not ask again once a check-in is done", () => {
    const kinds = buildFollowUps([person({})], [job({ job_date: "2027-01-01", checkin_48h: "done", checkin_6mo: "done" })], today).map((x) => x.kind);
    expect(kinds).not.toContain("48h");
    expect(kinds).not.toContain("6mo");
  });
  it("nudges a sent quote after three days and drops it after two weeks", () => {
    const q = (created: string) => job({ status: "Quoted", price: 500, created_at: created + "T15:00:00Z", job_date: null });
    expect(buildFollowUps([person({})], [q("2026-12-30")], today).find((x) => x.kind === "quote")?.due).toBe("2027-01-02");
    expect(buildFollowUps([person({})], [q("2026-12-01")], today).filter((x) => x.kind === "quote")).toEqual([]);
  });
});
