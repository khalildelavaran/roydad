import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ShieldCheck, Smartphone } from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import { signInWithGoogle } from '../firebase.ts';
import type { BuyerRegistration, SmsPreviewMessage } from '../types/ticket.ts';

interface Registration2FAProps {
  initialBuyer: BuyerRegistration;
  selectedSeatsCount: number;
  totalAmount: number;
  firebaseUser: User | null;
  quickFillOtp: string | null;
  onConsumeQuickFillOtp: () => void;
  onSmsPreview: (msg: SmsPreviewMessage) => void;
  onBackToSeats: () => void;
  onVerified: (buyer: BuyerRegistration, verificationToken: string) => void;
}

export function Registration2FA({
  initialBuyer,
  selectedSeatsCount,
  totalAmount,
  firebaseUser,
  quickFillOtp,
  onConsumeQuickFillOtp,
  onSmsPreview,
  onBackToSeats,
  onVerified,
}: Registration2FAProps) {
  const [fullName, setFullName] = useState(
    initialBuyer.fullName || firebaseUser?.displayName || '',
  );
  const [phone, setPhone] = useState(initialBuyer.phone || '');
  const [nationalId, setNationalId] = useState(initialBuyer.nationalId || '');
  const [email, setEmail] = useState(
    initialBuyer.email || firebaseUser?.email || '',
  );

  const [phase, setPhase] = useState<'register' | 'otp'>('register');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (firebaseUser) {
      if (!fullName && firebaseUser.displayName) {
        setFullName(firebaseUser.displayName);
      }
      if (!email && firebaseUser.email) {
        setEmail(firebaseUser.email);
      }
    }
  }, [firebaseUser, fullName, email]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (phase === 'otp' && quickFillOtp && /^\d{6}$/.test(quickFillOtp)) {
      setOtpDigits(quickFillOtp.split(''));
      onConsumeQuickFillOtp();
    }
  }, [phase, quickFillOtp, onConsumeQuickFillOtp]);

  const handleGoogleConnect = async () => {
    setAuthLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? 'اتصال حساب گوگل لغو شد یا با خطا مواجه شد.'
          : 'خطا در اتصال حساب گوگل.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const requestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone, nationalId, email }),
      });
      const data = (await res.json()) as {
        error?: string;
        expiresInSeconds?: number;
        previewSms?: SmsPreviewMessage;
      };
      if (!res.ok) {
        setError(data.error ?? 'خطا در ارسال کد تایید پیامکی.');
        return;
      }
      if (data.previewSms) {
        onSmsPreview(data.previewSms);
      }
      setPhase('otp');
      setCountdown(30);
      setOtpDigits(['', '', '', '', '', '']);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 100);
    } catch {
      setError('ارتباط با سرور پیامک برقرار نشد.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/[^\d۰-۹]/g, '').replace(/[۰-۹]/g, (d) =>
      String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)),
    );
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, idx) => {
        next[idx] = c;
      });
      setOtpDigits(next);
      const targetIdx = Math.min(chars.length, 5);
      inputRefs.current[targetIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('لطفاً کد ۶ رقمی ارسال‌شده به موبایل را کامل وارد کنید.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        verificationToken?: string;
        buyer?: BuyerRegistration;
        error?: string;
      };
      if (!res.ok || !data.verified || !data.verificationToken || !data.buyer) {
        setError(data.error ?? 'کد تایید نامعتبر است.');
        return;
      }
      onVerified(data.buyer, data.verificationToken);
    } catch {
      setError('خطا در بررسی کد تایید.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-[#141418] p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h3 className="text-lg font-bold text-[#F5F2EB]">
            {phase === 'register'
              ? 'ثبت‌نام خریدار و دریافت کد پیامکی (2FA)'
              : 'احراز هویت دو مرحله‌ای با پیامک (2FA)'}
          </h3>
          <p className="mt-1 text-xs text-[#9E978B]">
            {toPersianDigits(selectedSeatsCount)} صندلی انتخاب‌شده · مبلغ قابل پرداخت:{' '}
            <span className="tabular-nums font-semibold text-[#D4A34C]">
              {formatToman(totalAmount)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={phase === 'otp' ? () => setPhase('register') : onBackToSeats}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#D0C9BC] transition-colors hover:border-[#D4A34C] hover:text-[#F5F2EB]"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>{phase === 'otp' ? 'ویرایش اطلاعات ثبت‌نام' : 'بازگشت به انتخاب صندلی'}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {phase === 'register' ? (
        <form onSubmit={requestOtp} className="space-y-5">
          {/* Optional Google account linking */}
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/10 bg-[#1A1A20] p-4 sm:flex-row sm:items-center">
            <div className="text-xs">
              <div className="font-medium text-[#F5F2EB]">
                {firebaseUser
                  ? `متصل به حساب کاربری: ${firebaseUser.email}`
                  : 'ذخیره ابری بلیط در حساب گوگل (اختیاری)'}
              </div>
              <div className="mt-0.5 text-[#9E978B]">
                {firebaseUser
                  ? 'بلیط‌های شما پس از خرید در حساب ابری نیز نگهداری می‌شوند.'
                  : 'برای دسترسی دائمی به سوابق خرید، می‌توانید حساب خود را متصل کنید.'}
              </div>
            </div>
            {!firebaseUser && (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleConnect}
                className="shrink-0 whitespace-nowrap rounded-lg border border-white/20 bg-[#23232B] px-3.5 py-2 text-xs font-medium text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
              >
                {authLoading ? 'در حال اتصال...' : 'اتصال حساب گوگل'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                نام و نام خانوادگی <span className="text-[#D4A34C]">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: سهراب سپهری"
                className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                شماره موبایل (جهت ارسال کد 2FA و بلیط) <span className="text-[#D4A34C]">*</span>
              </label>
              <input
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                کد ملی (۱۰ رقمی) <span className="text-[#D4A34C]">*</span>
              </label>
              <input
                type="text"
                required
                dir="ltr"
                maxLength={10}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="0012345678"
                className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                ایمیل (اختیاری)
              </label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 text-xs text-[#9E978B]">
              <ShieldCheck className="h-4 w-4 text-[#D4A34C]" />
              <span>پس از ثبت‌نام، کد تایید دو مرحله‌ای پیامک می‌شود.</span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-6 py-3 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
            >
              {loading ? 'در حال ارسال پیامک...' : 'ثبت‌نام و ارسال پیامک تایید'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="space-y-6">
          <div className="rounded-lg border border-[#D4A34C]/30 bg-[#1A1A20] p-4 text-xs leading-relaxed text-[#E5DFD3]">
            <div className="flex items-center gap-2 font-semibold text-[#D4A34C]">
              <Smartphone className="h-4 w-4" />
              <span>کد تایید ۶ رقمی پیامک شد</span>
            </div>
            <p className="mt-1.5 text-[#B8B2A6]">
              کد احراز هویت دو مرحله‌ای (2FA) به شماره{' '}
              <span className="font-mono-tabular font-semibold text-[#F5F2EB]" dir="ltr">
                {phone}
              </span>{' '}
              ارسال شد. لطفاً کد ۶ رقمی را در کادر زیر وارد کنید.
            </p>
          </div>

          <div className="flex flex-col items-center">
            <div className="flex items-center gap-2.5 sm:gap-3" dir="ltr">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  aria-label={`رقم ${idx + 1} کد تایید`}
                  className="font-mono-tabular h-12 w-11 rounded-lg border border-white/20 bg-[#0E0E11] text-center text-lg font-bold text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none sm:h-14 sm:w-12"
                />
              ))}
            </div>

            <div className="mt-4 text-xs text-[#9E978B]">
              {countdown > 0 ? (
                <span className="tabular-nums">
                  امکان ارسال مجدد کد تا {toPersianDigits(countdown)} ثانیه دیگر
                </span>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => requestOtp()}
                  className="font-medium text-[#D4A34C] hover:underline"
                >
                  ارسال مجدد کد تایید پیامکی
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end border-t border-white/10 pt-5">
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#D4A34C] px-6 py-3 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60 sm:w-auto"
            >
              {loading ? 'در حال بررسی کد...' : 'تایید کد و انتقال به درگاه پرداخت'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
