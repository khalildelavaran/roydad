import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import {
  computeInvoiceBreakdown,
  downloadOfficialInvoice,
} from '../utils/invoiceGenerator.ts';
import type { TicketRecord } from '../types/ticket.ts';

interface TicketConfirmationProps {
  ticket: TicketRecord;
  onBookAnother?: () => void;
}

function TicketQrSvg({ seedText }: { seedText: string }) {
  const matrix = useMemo(() => {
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
    return grid;
  }, [seedText]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="h-32 w-32 rounded-lg bg-white p-2"
      role="img"
      aria-label="کد QR بلیط"
    >
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell ? (
            <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0E0E11" />
          ) : null,
        ),
      )}
    </svg>
  );
}

export function TicketConfirmation({ ticket, onBookAnother }: TicketConfirmationProps) {
  const [copied, setCopied] = useState(false);
  const [showInvoicePreview, setShowInvoicePreview] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const invoice = useMemo(() => computeInvoiceBreakdown(ticket), [ticket]);

  const handleCopyTicketNumber = async () => {
    try {
      await navigator.clipboard.writeText(ticket.ticketNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadInvoice = () => {
    downloadOfficialInvoice(ticket);
    setDownloadedNotice(true);
    window.setTimeout(() => setDownloadedNotice(false), 3000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Success Header */}
      <div className="no-print flex items-center gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-emerald-200">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
        <div>
          <h3 className="text-base font-bold text-[#F5F2EB]">
            خرید شما با موفقیت ثبت و شماره بلیط صادر شد
          </h3>
          <p className="mt-1 text-xs text-emerald-200/80">
            صندلی‌های انتخاب‌شده به نام شما رزرو قطعی شد. می‌توانید بلیط خود را چاپ یا فاکتور رسمی مالیاتی و گواهی خرید را دانلود کنید.
          </p>
        </div>
      </div>

      {/* Printable Official Ticket Card */}
      <div className="print-ticket surface-elevated overflow-hidden border-[var(--border-accent)] shadow-[var(--shadow-gold-rim)]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] bg-[#1C1C25] px-6 py-5 sm:flex-row sm:items-center">
          <div>
            <div className="section-kicker">
              بلیط رسمی ورود به سالن · تالار هنر پارس
            </div>
            <h4 className="font-display mt-1.5 text-xl font-bold text-[var(--text-primary)]">
              {ticket.performanceTitle}
            </h4>
          </div>

          <div className="surface-inset flex items-center gap-3 border-[var(--border-accent)]/70 px-4 py-2.5">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">شماره بلیط</div>
              <div
                className="font-mono-tabular text-base font-bold tracking-wider text-[var(--accent-gold-bright)]"
                dir="ltr"
              >
                {ticket.ticketNumber}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyTicketNumber}
              aria-label="کپی شماره بلیط"
              className="no-print rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-12">
          <div className="space-y-4 sm:col-span-8">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[#9E978B]">مکان و سالن اجرا</span>
                <div className="mt-1 font-semibold text-[#F5F2EB]">
                  {ticket.venue} · {ticket.hallName}
                </div>
              </div>
              <div>
                <span className="text-[#9E978B]">تاریخ و ساعت سانس</span>
                <div className="mt-1 font-semibold text-[#F5F2EB]">
                  {ticket.dateLabel} · ساعت {toPersianDigits(ticket.timeLabel)}
                </div>
              </div>
              <div>
                <span className="text-[#9E978B]">نام دارنده بلیط</span>
                <div className="mt-1 font-semibold text-[#F5F2EB]">{ticket.buyerName}</div>
              </div>
              <div>
                <span className="text-[#9E978B]">شماره موبایل ثبت‌نام‌شده</span>
                <div className="font-mono-tabular mt-1 font-semibold text-[#F5F2EB]" dir="ltr">
                  {ticket.buyerPhone}
                </div>
              </div>
              <div>
                <span className="text-[#9E978B]">کد پیگیری بانکی</span>
                <div className="font-mono-tabular mt-1 font-semibold text-[#D4A34C]" dir="ltr">
                  {ticket.trackingCode}
                </div>
              </div>
              <div>
                <span className="text-[#9E978B]">مبلغ پرداخت‌شده</span>
                <div className="tabular-nums mt-1 font-semibold text-[#F5F2EB]">
                  {formatToman(ticket.totalAmount)}
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="mb-2 text-xs text-[#9E978B]">صندلی‌های صادرشده:</div>
              <div className="flex flex-wrap gap-2">
                {ticket.seatDetails.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-md border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-1.5 text-xs font-semibold text-[#F5F2EB]"
                  >
                    {s.label} ({s.tierLabel})
                  </span>
                ))}
              </div>
              {ticket.vipLounge?.enabled && (
                <div className="mt-3 rounded-lg border border-[#D4A34C]/45 bg-[#D4A34C]/10 px-3.5 py-2.5 text-xs text-[#F2CF88]">
                  <span className="font-bold">{ticket.vipLounge.label}</span>
                  <span className="text-[#D0C9BC]">
                    {' '}
                    · ورود اولویت‌دار بدون صف، پذیرایی لانج و بروشور یادبود (
                    {toPersianDigits(ticket.vipLounge.quantity)} نفر)
                  </span>
                </div>
              )}
              {ticket.discount && ticket.discount.discountAmount > 0 && (
                <div className="mt-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
                  تخفیف اعمال‌شده (<span className="font-mono-tabular font-semibold">{ticket.discount.code}</span>):{' '}
                  <span className="tabular-nums font-bold">−{formatToman(ticket.discount.discountAmount)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center border-t border-white/10 pt-4 sm:col-span-4 sm:border-r sm:border-t-0 sm:pr-6 sm:pt-0">
            <TicketQrSvg
              seedText={`${ticket.ticketNumber}|${ticket.trackingCode}|${ticket.seats.join(',')}`}
            />
            <span className="mt-2.5 text-[11px] text-[#9E978B]">
              ارائه هنگام ورود به سالن
            </span>
          </div>
        </div>
      </div>

      {/* Inline Official Tax Invoice Preview */}
      {showInvoicePreview && (
        <div className="print-ticket overflow-hidden rounded-2xl border border-white/15 bg-[#141418]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#1B1B22] px-6 py-4">
            <div>
              <h4 className="text-sm font-bold text-[#F5F2EB]">
                فاکتور رسمی مالیاتی و گواهی خرید
              </h4>
              <p className="mt-0.5 text-[11px] text-[#9E978B]">
                شماره فاکتور:{' '}
                <span className="font-mono-tabular text-[#D4A34C]" dir="ltr">
                  {invoice.invoiceNumber}
                </span>{' '}
                · تاریخ صدور: {invoice.issuedAtFa}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInvoicePreview(false)}
              aria-label="بستن پیش‌نمایش فاکتور"
              className="no-print rounded-lg border border-white/15 p-1.5 text-[#B8B2A6] hover:border-[#D4A34C] hover:text-[#F5F2EB]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-right text-xs">
                <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">ردیف</th>
                    <th className="px-3 py-2.5 font-medium">صندلی و جایگاه</th>
                    <th className="px-3 py-2.5 font-medium">مبلغ پایه</th>
                    <th className="px-3 py-2.5 font-medium">ارزش افزوده ۹٪</th>
                    <th className="px-3 py-2.5 font-medium">جمع ردیف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {invoice.lines.map((line, idx) => (
                    <tr key={line.id}>
                      <td className="tabular-nums px-3 py-2.5 text-[#B8B2A6]">
                        {toPersianDigits(idx + 1)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#F5F2EB]">{line.label}</div>
                        <div className="text-[11px] text-[#9E978B]">{line.tierLabel}</div>
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[#D0C9BC]">
                        {formatToman(line.basePrice)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[#D0C9BC]">
                        {formatToman(line.vatAmount)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-semibold text-[#F5F2EB]">
                        {formatToman(line.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#1A1A21] p-4 text-xs leading-relaxed text-[#B8B2A6]">
                <div className="font-semibold text-[#D4A34C]">گواهی خرید قطعی</div>
                <p className="mt-1.5">
                  صندلی‌های فوق پس از ثبت‌نام ({ticket.buyerPhone}) و تسویه با کد پیگیری بانکی{' '}
                  <span className="font-mono-tabular text-[#F5F2EB]" dir="ltr">
                    {ticket.trackingCode}
                  </span>{' '}
                  از بانک {ticket.bankName} ثبت نهایی شده‌اند.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-white/10 bg-[#1A1A21] p-4 text-xs">
                <div className="flex items-center justify-between text-[#B8B2A6]">
                  <span>جمع کل مبلغ پایه:</span>
                  <span className="tabular-nums text-[#F5F2EB]">
                    {formatToman(invoice.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#B8B2A6]">
                  <span>مالیات بر ارزش افزوده (۶٪):</span>
                  <span className="tabular-nums">{formatToman(invoice.vatCore6)}</span>
                </div>
                <div className="flex items-center justify-between text-[#B8B2A6]">
                  <span>عوارض ارزش افزوده (۳٪):</span>
                  <span className="tabular-nums">{formatToman(invoice.duties3)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-2 font-semibold text-[#F5F2EB]">
                  <span>جمع کل پرداخت‌شده:</span>
                  <span className="tabular-nums text-[#D4A34C]">
                    {formatToman(invoice.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#9E978B]">
                  <span>معادل ریالی:</span>
                  <span className="tabular-nums">
                    {toPersianDigits(invoice.totalAmountRial.toLocaleString('en-US'))} ریال
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D4A34C]/60 bg-[#D4A34C]/15 px-4 py-2.5 text-xs font-semibold text-[#D4A34C] transition-colors hover:bg-[#D4A34C]/25"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloadedNotice
                ? 'فاکتور رسمی دانلود شد'
                : 'دانلود فاکتور رسمی مالیاتی و گواهی خرید'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowInvoicePreview((v) => !v)}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/20 bg-[#1A1A20] px-4 py-2.5 text-xs font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
          >
            <FileText className="h-4 w-4" />
            <span>{showInvoicePreview ? 'بستن جزئیات فاکتور' : 'مشاهده تفکیک ارزش افزوده'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/20 bg-[#1A1A20] px-4 py-2.5 text-xs font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
          >
            <Printer className="h-4 w-4" />
            <span>چاپ بلیط</span>
          </button>
        </div>

        {onBookAnother && (
          <button
            type="button"
            onClick={onBookAnother}
            className="shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A]"
          >
            انتخاب و خرید بلیط جدید
          </button>
        )}
      </div>
    </div>
  );
}

