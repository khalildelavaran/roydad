import { useEffect, useState } from 'react';
import { ArrowRight, CreditCard, Lock } from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import { syncUserAndTicketToFirestore } from '../firebase.ts';
import type {
  BuyerRegistration,
  Performance,
  SmsPreviewMessage,
  TicketRecord,
} from '../types/ticket.ts';

interface PaymentGatewayProps {
  performance: Performance;
  sessionId: string;
  selectedSeats: string[];
  vipLoungeEnabled: boolean;
  promoCode: string;
  totalAmount: number;
  buyer: BuyerRegistration;
  verificationToken: string;
  firebaseUser: User | null;
  quickFillPin: string | null;
  onConsumeQuickFillPin: () => void;
  onSmsPreview: (msg: SmsPreviewMessage) => void;
  onBackToRegistration: () => void;
  onPaymentSuccess: (ticket: TicketRecord) => void;
}

export function PaymentGateway({
  performance,
  sessionId,
  selectedSeats,
  vipLoungeEnabled,
  promoCode,
  totalAmount,
  buyer,
  verificationToken,
  firebaseUser,
  quickFillPin,
  onConsumeQuickFillPin,
  onSmsPreview,
  onBackToRegistration,
  onPaymentSuccess,
}: PaymentGatewayProps) {
  const [cardNumber, setCardNumber] = useState('');
  const [cvv2, setCvv2] = useState('');
  const [expMonth, setExpMonth] = useState('');
  const [expYear, setExpYear] = useState('');
  const [dynamicPin, setDynamicPin] = useState('');
  const [bankHint, setBankHint] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [pinLoading, setPinLoading] = useState(false);
  const [payLoading, setPayLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (quickFillPin && /^\d{5,8}$/.test(quickFillPin)) {
      setDynamicPin(quickFillPin);
      onConsumeQuickFillPin();
    }
  }, [quickFillPin, onConsumeQuickFillPin]);

  const rawCardDigits = cardNumber.replace(/\D/g, '').slice(0, 16);

  const handleCardInput = (val: string) => {
    const digits = val
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/\D/g, '')
      .slice(0, 16);
    const grouped = digits.replace(/(.{4})/g, '$1 ').trim();
    setCardNumber(grouped);
  };

  const requestDynamicPin = async () => {
    setError(null);
    if (rawCardDigits.length !== 16) {
      setError('ابتدا شماره کارت ۱۶ رقمی خود را وارد کنید.');
      return;
    }
    setPinLoading(true);
    try {
      const res = await fetch('/api/payment/dynamic-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationToken,
          cardNumber: rawCardDigits,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        bankName?: string;
        previewSms?: SmsPreviewMessage;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'خطا در درخواست رمز پویا.');
        return;
      }
      if (data.bankName) {
        setBankHint(data.bankName);
      }
      if (data.previewSms) {
        onSmsPreview(data.previewSms);
      }
    } catch {
      setError('ارتباط با سامانه رمز پویا برقرار نشد.');
    } finally {
      setPinLoading(false);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPayLoading(true);
    try {
      const res = await fetch('/api/payment/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationToken,
          performanceId: performance.id,
          sessionId,
          seats: selectedSeats,
          vipLoungeEnabled,
          promoCode: promoCode || undefined,
          cardNumber: rawCardDigits,
          cvv2,
          expMonth,
          expYear,
          dynamicPin,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        ticket?: TicketRecord;
        error?: string;
      };
      if (!res.ok || !data.ticket) {
        setError(data.error ?? 'پرداخت با خطا مواجه شد.');
        return;
      }

      if (firebaseUser) {
        try {
          await syncUserAndTicketToFirestore(firebaseUser, buyer, data.ticket);
        } catch (syncErr) {
          console.error('Firestore ticket sync error:', syncErr);
        }
      }

      onPaymentSuccess(data.ticket);
    } catch {
      setError('ارتباط با درگاه پرداخت برقرار نشد.');
    } finally {
      setPayLoading(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTimer = `${toPersianDigits(String(mins).padStart(2, '0'))}:${toPersianDigits(
    String(secs).padStart(2, '0'),
  )}`;

  return (
    <div className="surface-elevated mx-auto max-w-3xl p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-accent)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-bright)]">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              درگاه پرداخت اینترنتی امن شاپرک
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              پذیرنده: سامانه فروش بلیط تالار هنر پارس · خریدار تاییدشده: {buyer.fullName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="surface-inset px-3 py-1.5 text-xs text-[var(--text-secondary)]">
            <span>زمان باقی‌مانده: </span>
            <span className="tabular-nums font-bold text-[var(--accent-gold-bright)]">{formattedTimer}</span>
          </div>
          <button
            type="button"
            onClick={onBackToRegistration}
            className="btn-secondary-modern inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>بازگشت</span>
          </button>
        </div>
      </div>

      {/* Payment Summary Banner */}
      <div className="surface-inset mb-6 flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="text-xs text-[var(--text-secondary)]">
          <div className="text-sm font-bold text-[var(--text-primary)]">{performance.title}</div>
          <div className="mt-1">
            تعداد بلیط: {toPersianDigits(selectedSeats.length)} عدد · شماره موبایل:{' '}
            <span className="font-mono-tabular" dir="ltr">
              {buyer.phone}
            </span>
          </div>
          {vipLoungeEnabled && (
            <div className="mt-1.5 text-[11px] font-medium text-[#D4A34C]">
              شامل پکیج پذیرایی و لانج اختصاصی VIP و ورود اولویت‌دار
            </div>
          )}
          {promoCode && (
            <div className="mt-1 text-[11px] font-medium text-emerald-300">
              کد تخفیف اعمال‌شده: <span className="font-mono-tabular">{promoCode}</span>
            </div>
          )}
        </div>
        <div className="text-left">
          <div className="text-xs text-[#9E978B]">مبلغ قابل پرداخت</div>
          <div className="tabular-nums mt-0.5 text-lg font-bold text-[#D4A34C]">
            {formatToman(totalAmount)}
          </div>
          <div className="tabular-nums text-[11px] text-[#9E978B]">
            ({toPersianDigits((totalAmount * 10).toLocaleString('en-US'))} ریال)
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      <form onSubmit={handlePaySubmit} className="space-y-5">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-[#D0C9BC]">
              شماره کارت ۱۶ رقمی <span className="text-[#D4A34C]">*</span>
            </label>
            {bankHint && <span className="text-xs text-[#D4A34C]">{bankHint}</span>}
          </div>
          <input
            type="text"
            required
            dir="ltr"
            value={cardNumber}
            onChange={(e) => handleCardInput(e.target.value)}
            placeholder="6037 9912 3456 7890"
            className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-3 text-left text-base tracking-wider text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
              شماره شناسایی دوم (CVV2) <span className="text-[#D4A34C]">*</span>
            </label>
            <input
              type="password"
              required
              dir="ltr"
              maxLength={4}
              value={cvv2}
              onChange={(e) => setCvv2(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
              ماه انقضا <span className="text-[#D4A34C]">*</span>
            </label>
            <input
              type="text"
              required
              dir="ltr"
              maxLength={2}
              value={expMonth}
              onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, '').slice(0, 2))}
              placeholder="08"
              className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
              سال انقضا <span className="text-[#D4A34C]">*</span>
            </label>
            <input
              type="text"
              required
              dir="ltr"
              maxLength={2}
              value={expYear}
              onChange={(e) => setExpYear(e.target.value.replace(/\D/g, '').slice(0, 2))}
              placeholder="07"
              className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
            رمز دوم پویا (یک‌بار مصرف) <span className="text-[#D4A34C]">*</span>
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              required
              dir="ltr"
              maxLength={8}
              value={dynamicPin}
              onChange={(e) => setDynamicPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="رمز ۶ رقمی پویا"
              className="font-mono-tabular flex-1 rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
            <button
              type="button"
              disabled={pinLoading}
              onClick={requestDynamicPin}
              className="shrink-0 whitespace-nowrap rounded-lg border border-[#D4A34C]/50 bg-[#D4A34C]/10 px-4 py-2.5 text-xs font-semibold text-[#D4A34C] transition-colors hover:bg-[#D4A34C]/20 disabled:opacity-60"
            >
              {pinLoading ? 'در حال ارسال...' : 'درخواست رمز پویا'}
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-5 sm:flex-row">
          <div className="flex items-center gap-2 text-xs text-[#9E978B]">
            <Lock className="h-4 w-4 text-[#D4A34C]" />
            <span>تراکنش رمزنگاری‌شده و متصل به صدور آنی شماره بلیط</span>
          </div>

          <button
            type="submit"
            disabled={payLoading || secondsLeft === 0}
            className="w-full shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-7 py-3 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60 sm:w-auto"
          >
            {payLoading ? 'در حال پردازش پرداخت...' : 'پرداخت آنلاین و صدور بلیط'}
          </button>
        </div>
      </form>
    </div>
  );
}
