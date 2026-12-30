// The invoice a customer opens from a text. On by itself for bigger jobs.

export const INVOICE_FROM = 1000;
export const invoiceOn = (j: { invoice?: boolean | null; price: number | null }) => j.invoice ?? Number(j.price ?? 0) >= INVOICE_FROM;
export const invoiceUrl = (key: string) => `https://www.prestonhollowmulchachos.com/invoice/${key}`;

export interface InvoiceItem { description: string; amount: number; qty?: number | null; unit?: string | null; unitPrice?: number | null }
export interface Invoice {
  no: number; date: string | null; name: string; address: string | null; total: number; paid: boolean;
  line: string | null; items: InvoiceItem[] | null; material: string | null; amount: string | null;
}

/** What it says when he hasn't typed anything and there's no matching quote. */
export function plainLine(material: string | null, amount: string | null): string {
  const what = !material || /^other$/i.test(material.trim()) ? "Landscape work" : material.trim();
  return `${what}${amount ? `, ${amount}` : ""}. Includes material, delivery, and install.`;
}
export const invoiceItems = (v: Invoice): InvoiceItem[] =>
  v.line ? [{ description: v.line, amount: Number(v.total) }] : v.items?.length ? v.items : [{ description: plainLine(v.material, v.amount), amount: Number(v.total) }];
