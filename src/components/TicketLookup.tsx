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
    <section id="lookup" className="no-print border-b border-white/10 bg-[#0E0E11] py-16">
      <div className="mx-auto max-w-[1280px] px-6">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#D4A34C]">استعلام و چاپ مجدد</p>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
              پیگیری شماره بلیط و سوابق خرید
            </h2>
          </div>

          {firebaseUser ? (
            <div className="flex items-center gap-3 text-xs text-[#B8B2A6]">
              <span>حساب متصل: {firebaseUser.email}</span>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-[#F5F2EB] hover:border-[#D4A34C]"
              >
                خروج
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="shrink-0 whitespace-nowrap rounded-lg border border-white/20 bg-[#16161B] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
            >
              ورود با گوگل برای مشاهده بلیط‌های ذخیره‌شده
            </button>
          )}
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleLookup}
          className="rounded-xl border border-white/10 bg-[#141418] p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                شماره بلیط
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                placeholder="TKT-1405-123456"
                className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                شماره موبایل خریدار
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

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4A34C] px-4 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                <span>{loading ? 'جستجو...' : 'استعلام'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9E978B]">
          <span>
            برای مشاهده پروفایل، آمار خریدهای قبلی و تاریخچه کامل تراکنش‌های بانکی به بخش حساب کاربری مراجعه کنید.
          </span>
          <a
            href="#profile"
            className="shrink-0 font-medium text-[#D4A34C] hover:underline"
          >
            رفتن به پروفایل خریدار
          </a>
        </div>
      </div>
    </section>
  );
}
