import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithGoogle, signOutUser } from '../firebase.ts';
import type { TicketRecord } from '../types/ticket.ts';
import { TicketConfirmation } from './TicketConfirmation.tsx';

interface TicketLookupProps {
  firebaseUser: User | null;
  lastIssuedTicket: TicketRecord | null;
}

export function TicketLookup({ firebaseUser, lastIssuedTicket }: TicketLookupProps) {
  const [ticketNumber, setTicketNumber] = useState(
    lastIssuedTicket?.ticketNumber ?? '',
  );
  const [phone, setPhone] = useState(lastIssuedTicket?.buyerPhone ?? '');
  const [foundTicket, setFoundTicket] = useState<TicketRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (lastIssuedTicket) {
      setTicketNumber(lastIssuedTicket.ticketNumber);
      setPhone(lastIssuedTicket.buyerPhone);
    }
  }, [lastIssuedTicket]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFoundTicket(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        ticketNumber: ticketNumber.trim(),
        phone: phone.trim(),
      });
      const res = await fetch(`/api/tickets/lookup?${params.toString()}`);
      const data = (await res.json()) as { ticket?: TicketRecord; error?: string };
      if (!res.ok || !data.ticket) {
        setError(data.error ?? 'بلیطی با مشخصات واردشده یافت نشد.');
        return;
      }
      setFoundTicket(data.ticket);
    } catch {
      setError('خطا در ارتباط با سامانه استعلام بلیط.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="lookup" className="no-print section-band">
      <div className="container-shell">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="section-kicker">استعلام و چاپ مجدد</p>
            <h2 className="section-heading mt-2">
              پیگیری شماره بلیط و سوابق خرید
            </h2>
          </div>

          {firebaseUser ? (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span>حساب متصل: {firebaseUser.email}</span>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="btn-secondary-modern min-h-[38px] rounded-lg px-3.5 py-1.5 font-medium"
              >
                خروج
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="btn-secondary-modern min-h-[42px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium"
            >
              ورود با گوگل برای مشاهده بلیط‌های ذخیره‌شده
            </button>
          )}
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleLookup}
          className="surface-elevated p-6 sm:p-7"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                شماره بلیط
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                placeholder="TKT-1405-123456"
                className="field-control font-mono-tabular min-h-[44px] w-full px-4 py-2.5 text-left text-sm"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                شماره موبایل خریدار
              </label>
              <input
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className="field-control font-mono-tabular min-h-[44px] w-full px-4 py-2.5 text-left text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={loading}
                className="btn-gold-modern inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-[#0E0E11] disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                <span>{loading ? 'جستجو...' : 'استعلام'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-400/40 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
            >
              {error}
            </div>
          )}
        </form>

        {foundTicket && (
          <div className="mt-8">
            <TicketConfirmation ticket={foundTicket} />
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <span>
            برای مشاهده پروفایل، آمار خریدهای قبلی و تاریخچه کامل تراکنش‌های بانکی به بخش حساب کاربری مراجعه کنید.
          </span>
          <a
            href="#profile"
            className="shrink-0 font-semibold text-[var(--accent-gold-bright)] underline-offset-4 hover:underline"
          >
            رفتن به پروفایل خریدار
          </a>
        </div>
      </div>
    </section>
  );
}
