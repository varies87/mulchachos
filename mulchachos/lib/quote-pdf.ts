import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { LOGO_JPG_BASE64 } from "./logo-data";
import { BILLING } from "./pricing";

export interface QuoteItem {
  description: string;
  amount: number;
  qty?: number | null; // e.g. 3.75
  unit?: string | null; // e.g. "cu yd", "bags", "sq ft"
  unitPrice?: number | null; // price per unit, installed
}

/** Amount for a line: qty x unit price when both are given, otherwise the typed amount. */
export const lineAmount = (i: QuoteItem) =>
  i.qty != null && i.unitPrice != null && i.qty > 0 && i.unitPrice > 0
    ? Math.round(i.qty * i.unitPrice * 100) / 100
    : i.amount;

export interface QuotePdfInput {
  customerName: string;
  address?: string | null;
  dateLabel: string; // e.g. "December 26, 2026"
  title?: string;
  intro?: string;
  items: QuoteItem[];
  notes?: string;
}

const BROWN = rgb(0.31, 0.25, 0.25);
const CLAY = rgb(0.72, 0.39, 0.35);
const GREY = rgb(0.45, 0.42, 0.42);
const LINE = rgb(0.88, 0.84, 0.82);

// Standard PDF fonts only draw Latin-1 plus a few punctuation marks.
const clean = (s: string) =>
  s
    .replace(/[\u2014\u2015]/g, "-")
    .replace(/\u2248/g, "~")
    .replace(/[^\x20-\x7E\xA0-\xFF\u2018\u2019\u201C\u201D\u2013\u2022]/g, "");

export const fmt = (n: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    const para = clean(raw);
    if (!para.trim()) { out.push(""); continue; }
    let line = "";
    for (const w of para.split(/\s+/)) {
      const next = line ? line + " " + w : w;
      if (font.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; }
      else line = next;
    }
    out.push(line);
  }
  return out;
}

/** File name for a quote, like "Erin Ballard - Black Star Gravel Install.pdf". */
export function quoteFileName(customerName: string, title?: string, firstItem?: string): string {
  const part = (v: string) => clean(v).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  const name = part(customerName) || "Customer";
  const t = part(title ?? "") || part((firstItem ?? "").split(/[.:(-]/)[0]).slice(0, 60).trim();
  return `${name}${t ? " - " + t : " - Quote"}.pdf`.slice(0, 120);
}

/** A one-page (or more) quote PDF with the logo, line items, total and billing note. */
export async function buildQuotePdf(q: QuotePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(quoteFileName(q.customerName, q.title, q.items[0]?.description).replace(/\.pdf$/, ""));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(Buffer.from(LOGO_JPG_BASE64, "base64"));

  const W = 612, H = 792, M = 54;
  let page = pdf.addPage([W, H]);
  let y = H - M;
  page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: CLAY });
  y -= 6;

  const ensure = (need: number) => {
    if (y - need < M + 40) { page = pdf.addPage([W, H]); y = H - M; }
  };
  const text = (s: string, x: number, size: number, f = font, color = BROWN) =>
    page.drawText(clean(s), { x, y, size, font: f, color });

  // Header: logo left, "Quote" right
  const lw = 130, lh = lw * (logo.height / logo.width);
  page.drawImage(logo, { x: M, y: y - lh, width: lw, height: lh });
  const qt = "QUOTE";
  page.drawText(qt, { x: W - M - bold.widthOfTextAtSize(qt, 26), y: y - 26, size: 26, font: bold, color: BROWN });
  const dl = clean(q.dateLabel);
  page.drawText(dl, { x: W - M - font.widthOfTextAtSize(dl, 11), y: y - 46, size: 11, font, color: GREY });
  y -= lh + 22;

  // Prepared for
  text("PREPARED FOR", M, 9, bold, CLAY); y -= 15;
  text(q.customerName, M, 13, bold); y -= 16;
  if (q.address) { text(q.address, M, 11, font, GREY); y -= 15; }
  y -= 10;

  if (q.title) {
    for (const l of wrap(q.title, bold, 15, W - 2 * M)) { ensure(20); text(l, M, 15, bold); y -= 20; }
    y -= 2;
  }
  if (q.intro) {
    for (const l of wrap(q.intro, font, 11, W - 2 * M)) { ensure(16); text(l, M, 11); y -= 15; }
    y -= 12;
  }

  // Line items
  const unitMode = q.items.some((i) => i.qty != null && i.unitPrice != null);
  const colAmt = W - M - 8; // right edge of the amount column
  const colUnit = colAmt - 90; // right edge of the unit price column
  const colQty = colUnit - 80; // right edge of the quantity column
  const descW = (unitMode ? colQty - 70 : colAmt - 100) - (M + 8);
  const right = (str: string, x: number, size: number, f: PDFFont, color = BROWN, yy = y) =>
    page.drawText(clean(str), { x: x - f.widthOfTextAtSize(clean(str), size), y: yy, size, font: f, color });

  ensure(40);
  page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 24, color: rgb(0.97, 0.94, 0.93) });
  y -= 2;
  text("DESCRIPTION", M + 8, 9, bold, CLAY);
  if (unitMode) {
    right("QTY", colQty, 9, bold, CLAY);
    right("UNIT PRICE", colUnit, 9, bold, CLAY);
  }
  right("AMOUNT", colAmt, 9, bold, CLAY);
  y -= 22;

  let total = 0;
  for (const it of q.items) {
    const amt = lineAmount(it);
    total += amt;
    const lines = wrap(it.description, font, 11, descW);
    ensure(lines.length * 15 + 12);
    const top = y;
    for (const l of lines) { text(l, M + 8, 11); y -= 15; }
    if (unitMode && it.qty != null && it.unitPrice != null) {
      right(`${it.qty}${it.unit ? " " + it.unit : ""}`, colQty, 11, font, BROWN, top);
      right(fmt(it.unitPrice), colUnit, 11, font, BROWN, top);
    }
    right(fmt(amt), colAmt, 11, font, BROWN, top);
    y -= 4;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.4, color: LINE });
    y -= 8;
  }

  // Total
  ensure(50);
  y -= 6;
  const tl = "TOTAL";
  const tv = fmt(total);
  page.drawRectangle({ x: W - M - 220, y: y - 14, width: 220, height: 38, color: BROWN });
  page.drawText(tl, { x: W - M - 208, y: y - 1, size: 11, font: bold, color: rgb(1, 1, 1) });
  page.drawText(tv, { x: W - M - 10 - bold.widthOfTextAtSize(tv, 18), y: y - 3, size: 18, font: bold, color: rgb(1, 1, 1) });
  y -= 50;

  // Next step
  ensure(70);
  page.drawRectangle({ x: M, y: y - 44, width: W - 2 * M, height: 54, color: rgb(0.97, 0.94, 0.93) });
  page.drawText("Ready to go ahead?", { x: M + 14, y: y - 6, size: 12, font: bold, color: BROWN });
  page.drawText("Reply to the email or text Harrison at 214-708-7503 and we'll get you on the schedule.", { x: M + 14, y: y - 24, size: 10, font, color: GREY });
  y -= 70;

  // Notes and billing policy
  const all = q.items.map((i) => i.description).join(" ");
  const policy: string[] = [];
  if (/mulch/i.test(all)) policy.push(BILLING.mulch);
  if (/rock|gravel|granite|stone/i.test(all)) policy.push(BILLING.rock);
  const extra = [q.notes, ...policy].filter(Boolean).join("\n\n");
  if (extra) {
    ensure(40);
    text("GOOD TO KNOW", M, 9, bold, CLAY); y -= 14;
    for (const l of wrap(extra, font, 10, W - 2 * M)) { ensure(14); text(l, M, 10, font, GREY); y -= 13.5; }
  }

  // Footer on every page
  for (const p of pdf.getPages()) {
    p.drawLine({ start: { x: M, y: M + 18 }, end: { x: W - M, y: M + 18 }, thickness: 0.6, color: LINE });
    const f = "Preston Hollow Mulchachos  |  214-708-7503  |  harrison@prestonhollowmulchachos.com  |  prestonhollowmulchachos.com";
    p.drawText(f, { x: (W - font.widthOfTextAtSize(f, 8)) / 2, y: M + 4, size: 8, font, color: GREY });
  }

  return pdf.save();
}
