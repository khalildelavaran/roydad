import { formatToman, toPersianDigits } from '../data/performances.ts';
import type { TicketRecord } from '../types/ticket.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildQrSvgMarkup(seedText: string): string {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isOuter || isInner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= size - 8) ||
        (r >= size - 8 && c < 8);
      if (inFinder) continue;
      hash ^= r * 31 + c * 17;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 2 === 0;
    }
  }

  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) {
        rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#111827"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" width="96" height="96" style="background:#fff;padding:6px;border:1px solid #d1d5db;border-radius:6px">${rects.join('')}</svg>`;
}

export interface InvoiceSeatLine {
  id: string;
  label: string;
  tierLabel: string;
  basePrice: number;
  vatAmount: number;
  lineTotal: number;
}

export interface InvoiceBreakdown {
  invoiceNumber: string;
  issuedAtFa: string;
  lines: InvoiceSeatLine[];
  grossSubtotal: number;
  discountAmount: number;
  discountCode?: string;
  discountLabel?: string;
  subtotal: number;
  taxAmount: number;
  vatCore6: number;
  duties3: number;
  totalAmount: number;
  totalAmountRial: number;
}

export function computeInvoiceBreakdown(ticket: TicketRecord): InvoiceBreakdown {
  const loungeFee =
    ticket.vipLounge?.enabled && ticket.vipLounge.totalFee > 0
      ? ticket.vipLounge.totalFee
      : 0;
  const seatsSum = ticket.seatDetails.reduce((sum, s) => sum + s.price, 0);
  const grossSubtotal =
    ticket.originalSubtotal && ticket.originalSubtotal > 0
      ? ticket.originalSubtotal
      : seatsSum + loungeFee;
  const discountAmount =
    ticket.discount && ticket.discount.discountAmount > 0
      ? Math.min(ticket.discount.discountAmount, grossSubtotal)
      : 0;
  const safeSubtotal =
    ticket.subtotal >= 0 && ticket.discount
      ? ticket.subtotal
      : ticket.subtotal > 0
        ? ticket.subtotal
        : Math.max(0, grossSubtotal - discountAmount);
  const safeTax =
    ticket.taxAmount >= 0 && (ticket.subtotal > 0 || Boolean(ticket.discount))
      ? ticket.taxAmount
      : Math.max(0, ticket.totalAmount - safeSubtotal);
  const safeTotal = safeSubtotal + safeTax;

  const rawItems: { id: string; label: string; tierLabel: string; price: number }[] = [
    ...ticket.seatDetails.map((seat) => ({
      id: seat.id,
      label: seat.label,
      tierLabel: seat.tierLabel,
      price: seat.price,
    })),
    ...(loungeFee > 0 && ticket.vipLounge
      ? [
          {
            id: 'vip-lounge',
            label: ticket.vipLounge.label,
            tierLabel: `ورود اولویت‌دار و پذیرایی (${toPersianDigits(ticket.vipLounge.quantity)} نفر)`,
            price: loungeFee,
          },
        ]
      : []),
  ];

  // Allocate exact VAT across individual line items proportionally so sums match total exactly
  const itemsTotal = rawItems.reduce((sum, it) => sum + it.price, 0);
  let remainingTax = safeTax;
  const lines: InvoiceSeatLine[] = rawItems.map((item, idx) => {
    const isLast = idx === rawItems.length - 1;
    const vatAmount = isLast
      ? remainingTax
      : Math.round((item.price / Math.max(itemsTotal, 1)) * safeTax);
    remainingTax -= vatAmount;
    return {
      id: item.id,
      label: item.label,
      tierLabel: item.tierLabel,
      basePrice: item.price,
      vatAmount,
      lineTotal: item.price + vatAmount,
    };
  });

  const vatCore6 = Math.round((safeTax * 6) / 9);
  const duties3 = Math.max(0, safeTax - vatCore6);

  const issuedDate = new Date(ticket.createdAtIso);
  const issuedAtFa = Number.isNaN(issuedDate.getTime())
    ? '—'
    : issuedDate.toLocaleString('fa-IR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });

  const suffix = ticket.ticketNumber.replace(/^TKT-/, '');
  return {
    invoiceNumber: `INV-${suffix}`,
    issuedAtFa,
    lines,
    grossSubtotal,
    discountAmount,
    discountCode: ticket.discount?.code,
    discountLabel: ticket.discount?.label,
    subtotal: safeSubtotal,
    taxAmount: safeTax,
    vatCore6,
    duties3,
    totalAmount: safeTotal,
    totalAmountRial: safeTotal * 10,
  };
}

export function buildOfficialInvoiceHtml(ticket: TicketRecord): string {
  const b = computeInvoiceBreakdown(ticket);
  const qrSvg = buildQrSvgMarkup(
    `${b.invoiceNumber}|${ticket.ticketNumber}|${ticket.trackingCode}|${ticket.seats.join(',')}`,
  );

  const rowsHtml = b.lines
    .map(
      (line, idx) => `
      <tr>
        <td style="text-align:center">${escapeHtml(toPersianDigits(idx + 1))}</td>
        <td>
          <strong>${escapeHtml(ticket.performanceTitle)}</strong><br/>
          <span style="color:#4b5563;font-size:11px">${escapeHtml(line.label)} — ${escapeHtml(line.tierLabel)}</span>
        </td>
        <td style="text-align:center">${escapeHtml(toPersianDigits(1))}</td>
        <td style="text-align:left;font-variant-numeric:tabular-nums">${escapeHtml(formatToman(line.basePrice))}</td>
        <td style="text-align:left;font-variant-numeric:tabular-nums">${escapeHtml(formatToman(line.vatAmount))}</td>
        <td style="text-align:left;font-variant-numeric:tabular-nums;font-weight:700">${escapeHtml(formatToman(line.lineTotal))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>فاکتور رسمی ${escapeHtml(b.invoiceNumber)} | تالار هنر پارس</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #f3f4f6;
      color: #111827;
      font-family: 'Vazirmatn', Tahoma, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.65;
    }
    .sheet {
      max-width: 900px;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #1f2937;
      border-radius: 10px;
      padding: 28px 32px;
    }
    .toolbar {
      max-width: 900px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .btn {
      background: #111827;
      color: #f9fafb;
      border: none;
      border-radius: 6px;
      padding: 8px 18px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #111827;
      padding-bottom: 16px;
      margin-bottom: 18px;
    }
    .title { margin: 0; font-size: 20px; font-weight: 800; color: #111827; }
    .subtitle { margin: 4px 0 0; font-size: 12px; color: #6b7280; }
    .meta {
      text-align: left;
      font-size: 12px;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 10px 14px;
      background: #f9fafb;
      min-width: 240px;
    }
    .meta div { display: flex; justify-content: space-between; gap: 16px; }
    .parties {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 20px;
    }
    .party-box {
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 12px 14px;
      font-size: 12px;
    }
    .party-box h3 {
      margin: 0 0 8px;
      font-size: 12px;
      color: #92400e;
      border-bottom: 1px solid #e5e7eb;
      padding-bottom: 4px;
    }
    .party-row { display: flex; justify-content: space-between; gap: 12px; margin: 3px 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      font-size: 12px;
    }
    th, td {
      border: 1px solid #d1d5db;
      padding: 9px 10px;
      vertical-align: middle;
    }
    th {
      background: #f3f4f6;
      color: #111827;
      font-weight: 700;
      white-space: nowrap;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 18px;
      align-items: start;
      margin-bottom: 20px;
    }
    .cert-box {
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 14px;
      background: #fffbeb;
      font-size: 12px;
      color: #374151;
    }
    .totals {
      border: 1.5px solid #111827;
      border-radius: 8px;
      overflow: hidden;
      font-size: 12px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 12px;
      border-bottom: 1px solid #e5e7eb;
      font-variant-numeric: tabular-nums;
    }
    .totals-row.final {
      background: #111827;
      color: #f9fafb;
      font-weight: 800;
      font-size: 13px;
      border-bottom: none;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px dashed #9ca3af;
      padding-top: 14px;
      font-size: 11px;
      color: #4b5563;
    }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; direction: ltr; unicode-bidi: embed; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet { border-width: 1px; border-radius: 0; padding: 18px 20px; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn" onclick="window.print()">چاپ یا ذخیره به عنوان PDF</button>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="title">صورت‌حساب رسمی مالیاتی و گواهی خرید بلیط</h1>
        <p class="subtitle">سامانه رسمی فروش بلیط تالار هنر پارس · صادرشده به صورت الکترونیکی</p>
      </div>
      <div class="meta">
        <div><span>شماره فاکتور:</span><strong class="mono">${escapeHtml(b.invoiceNumber)}</strong></div>
        <div><span>شماره بلیط:</span><strong class="mono">${escapeHtml(ticket.ticketNumber)}</strong></div>
        <div><span>کد پیگیری بانکی:</span><strong class="mono">${escapeHtml(ticket.trackingCode)}</strong></div>
        <div><span>تاریخ صدور:</span><span>${escapeHtml(b.issuedAtFa)}</span></div>
      </div>
    </div>

    <div class="parties">
      <div class="party-box">
        <h3>مشخصات فروشنده / ارائه‌دهنده خدمت</h3>
        <div class="party-row"><span>نام شخص حقوقی:</span><strong>مجموعه فرهنگی و هنری تالار هنر پارس</strong></div>
        <div class="party-row"><span>مکان و سالن اجرا:</span><span>${escapeHtml(ticket.venue)} — ${escapeHtml(ticket.hallName)}</span></div>
        <div class="party-row"><span>تلفن پشتیبانی:</span><span class="mono">021-88901234</span></div>
        <div class="party-row"><span>سانس اجرا:</span><span>${escapeHtml(ticket.dateLabel)} · ساعت ${escapeHtml(toPersianDigits(ticket.timeLabel))}</span></div>
      </div>
      <div class="party-box">
        <h3>مشخصات خریدار / دارنده گواهی خرید</h3>
        <div class="party-row"><span>نام و نام خانوادگی:</span><strong>${escapeHtml(ticket.buyerName)}</strong></div>
        <div class="party-row"><span>موبایل ثبت‌نام‌شده:</span><span class="mono">${escapeHtml(ticket.buyerPhone)}</span></div>
        <div class="party-row"><span>نشانی ایمیل:</span><span class="mono">${escapeHtml(ticket.buyerEmail || '—')}</span></div>
        <div class="party-row"><span>روش پرداخت:</span><span>${escapeHtml(ticket.bankName)} (<span class="mono">${escapeHtml(ticket.cardMasked)}</span>)</span></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:44px">ردیف</th>
          <th>شرح خدمت، ردیف، شماره صندلی و تراز جایگاه</th>
          <th style="width:54px">تعداد</th>
          <th style="width:130px">مبلغ پایه (تومان)</th>
          <th style="width:130px">ارزش افزوده ۹٪</th>
          <th style="width:140px">جمع کل ردیف</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="summary-grid">
      <div class="cert-box">
        <strong style="color:#92400e">گواهی خرید قطعی:</strong>
        <p style="margin:6px 0 0">
          بدینوسیله گواهی می‌شود بلیط‌های مندرج در این صورت‌حساب برای اجرای
          <strong>${escapeHtml(ticket.performanceTitle)}</strong>
          در تاریخ <strong>${escapeHtml(ticket.dateLabel)}</strong>
          ساعت <strong>${escapeHtml(toPersianDigits(ticket.timeLabel))}</strong>
          پس از ثبت‌نام و تایید پرداخت اینترنتی صادر و به نام خریدار ثبت قطعی شده است.
        </p>
      </div>

      <div class="totals">
        ${
          b.discountAmount > 0
            ? `<div class="totals-row">
          <span>جمع کل قبل از تخفیف:</span>
          <span>${escapeHtml(formatToman(b.grossSubtotal))}</span>
        </div>
        <div class="totals-row" style="color:#047857">
          <span>تخفیف (${escapeHtml(b.discountCode || 'بن')}):</span>
          <span>−${escapeHtml(formatToman(b.discountAmount))}</span>
        </div>`
            : ''
        }
        <div class="totals-row">
          <span>جمع کل مبلغ پایه (مشمول مالیات):</span>
          <strong>${escapeHtml(formatToman(b.subtotal))}</strong>
        </div>
        <div class="totals-row">
          <span>مالیات بر ارزش افزوده (۶٪):</span>
          <span>${escapeHtml(formatToman(b.vatCore6))}</span>
        </div>
        <div class="totals-row">
          <span>عوارض ارزش افزوده (۳٪):</span>
          <span>${escapeHtml(formatToman(b.duties3))}</span>
        </div>
        <div class="totals-row">
          <span>جمع کل مالیات و عوارض (۹٪):</span>
          <strong>${escapeHtml(formatToman(b.taxAmount))}</strong>
        </div>
        <div class="totals-row final">
          <span>جمع کل پرداخت‌شده:</span>
          <span>${escapeHtml(formatToman(b.totalAmount))}</span>
        </div>
        <div class="totals-row" style="background:#f9fafb;font-size:11px;color:#4b5563">
          <span>معادل ریالی:</span>
          <span>${escapeHtml(toPersianDigits(b.totalAmountRial.toLocaleString('en-US')))} ریال</span>
        </div>
      </div>
    </div>

    <div class="footer">
      <div>
        <div>این سند بدون نیاز به مهر فیزیکی و با استناد به شماره بلیط و کد پیگیری بانکی معتبر است.</div>
        <div style="margin-top:4px">شناسه اصالت سند: <span class="mono">${escapeHtml(b.invoiceNumber)}-${escapeHtml(ticket.trackingCode)}</span></div>
      </div>
      ${qrSvg}
    </div>
  </div>
</body>
</html>`;
}

export function downloadOfficialInvoice(ticket: TicketRecord): void {
  const html = buildOfficialInvoiceHtml(ticket);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = ticket.ticketNumber.replace(/[^a-zA-Z0-9_-]/g, '');
  const link = document.createElement('a');
  link.href = url;
  link.download = `invoice-${safeName || 'ticket'}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printOfficialInvoice(ticket: TicketRecord): boolean {
  try {
    const html = buildOfficialInvoiceHtml(ticket);
    const frameId = 'invoice-print-iframe';
    const existing = document.getElementById(frameId);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    const iframe = document.createElement('iframe');
    iframe.id = frameId;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    let triggered = false;
    const triggerPrint = () => {
      if (triggered) return;
      triggered = true;
      try {
        const win = iframe.contentWindow;
        if (!win || typeof win.print !== 'function') {
          downloadOfficialInvoice(ticket);
          return;
        }
        win.focus();
        win.print();
      } catch {
        downloadOfficialInvoice(ticket);
      } finally {
        window.setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 60_000);
      }
    };

    iframe.onload = () => {
      window.setTimeout(triggerPrint, 80);
    };

    document.body.appendChild(iframe);
    iframe.srcdoc = html;
    return true;
  } catch {
    downloadOfficialInvoice(ticket);
    return false;
  }
}
