import { useState } from 'react';
import {
  ChevronDown,
  HelpCircle,
  MapPin,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  PROMO_CODES,
  formatToman,
  toPersianDigits,
} from '../data/performances.ts';
import type { ManagedVenue, Performance } from '../types/ticket.ts';
import {
  BOOKING_HOWTO_STEPS,
  DEFAULT_SEEDED_VENUES,
  SEO_FAQ_ITEMS,
  TRUST_SIGNALS,
} from '../utils/seoSchema.ts';

interface SeoFaqVenueHubProps {
  performances: Performance[];
  venues?: ManagedVenue[];
  onSelectPerformance: (performanceId: string) => void;
  activeVenueId?: string | null;
  onSelectVenue?: (venueId: string | null) => void;
}

export function SeoFaqVenueHub({
  performances,
  venues = DEFAULT_SEEDED_VENUES,
  onSelectPerformance,
  activeVenueId = null,
  onSelectVenue,
}: SeoFaqVenueHubProps) {
  const [openFaqId, setOpenFaqId] = useState<string>(SEO_FAQ_ITEMS[0].id);
  const [activeCategory, setActiveCategory] = useState<string>('همه');
  const [activeCity, setActiveCity] = useState<string>('همه');

  const categories = [
    'همه',
    ...Array.from(new Set(SEO_FAQ_ITEMS.map((item) => item.category))),
  ];

  const cities = [
    'همه',
    ...Array.from(new Set(venues.map((v) => v.city))),
  ];

  const visibleVenues =
    activeCity === 'همه'
      ? venues
      : venues.filter((v) => v.city === activeCity);

  const visibleFaqs =
    activeCategory === 'همه'
      ? SEO_FAQ_ITEMS
      : SEO_FAQ_ITEMS.filter((item) => item.category === activeCategory);

  const activePerfs = performances.filter((p) => p.isActive);

  return (
    <section
      id="faq-guide"
      aria-labelledby="seo-faq-heading"
      className="no-print section-band-alt"
    >
      <div className="container-shell space-y-14 lg:space-y-16">
        {/* How-To Booking Guide (Matches HowTo Schema.org) */}
        <div>
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="section-kicker">راهنمای سریع و شفاف</p>
              <h2
                id="seo-faq-heading"
                className="section-heading mt-2"
              >
                راهنمای خرید بلیط کنسرت و تئاتر، سالن‌های ایران و پرسش‌های متداول
              </h2>
            </div>
            <p className="max-w-md text-xs leading-6 text-[var(--text-muted)]">
              اطلاعات ساختاریافته و به‌روز اجراهای ایران برای تصمیم‌گیری سریع خریداران و
              موتورهای جست‌وجو و هوش مصنوعی.
            </p>
          </div>

          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {BOOKING_HOWTO_STEPS.map((step, idx) => (
              <li
                key={step.name}
                className="surface-card p-5 transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[var(--border-accent)]"
              >
                <div className="mb-3 flex items-center gap-3">
                  <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-accent)] bg-[var(--accent-gold-soft)] text-xs font-bold text-[var(--accent-gold-bright)]">
                    {toPersianDigits(idx + 1)}
                  </span>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">{step.name}</h3>
                </div>
                <p className="text-xs leading-6 text-[var(--text-secondary)]">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* E-E-A-T Trust & Verification Signals */}
        <div className="surface-elevated border-[var(--border-accent)]/70 p-6 sm:p-7">
          <div className="mb-5 flex items-center gap-2.5 text-[var(--accent-gold-bright)]">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
            <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-[15px]">
              تضمین اصالت بلیط، امنیت پرداخت و استانداردهای شفافیت تالار هنر پارس
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_SIGNALS.map((sig) => (
              <div key={sig.title} className="surface-inset p-4">
                <h4 className="text-xs font-bold text-[#F2CF88]">{sig.title}</h4>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">{sig.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Live Structured Comparison Summary Table */}
        <div className="surface-elevated p-6 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#D4A34C]" />
              <h3 className="text-base font-bold text-[#F5F2EB]">
                جدول مقایسه سریع برنامه اجراها و بازه قیمت بلیط
              </h3>
            </div>
            <span className="text-[11px] text-[#9E978B]">
              قیمت‌ها به تومان · به‌روزرسانی آنی از سامانه فروش
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#9E978B]">
                  <th className="py-2.5 pl-3 font-medium">نام اجرا</th>
                  <th className="py-2.5 px-3 font-medium">سبک</th>
                  <th className="py-2.5 px-3 font-medium">سالن برگزاری</th>
                  <th className="py-2.5 px-3 font-medium">تاریخ و ساعت</th>
                  <th className="py-2.5 px-3 font-medium">بازه قیمت (تومان)</th>
                  <th className="py-2.5 pr-3 text-left font-medium">رزرو</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activePerfs.map((perf) => (
                  <tr key={perf.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-3 pl-3 font-semibold text-[#F5F2EB]">
                      <a
                        href={`/events/${encodeURIComponent(perf.id)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onSelectPerformance(perf.id);
                        }}
                        className="hover:text-[#E5BA68]"
                      >
                        {perf.title}
                      </a>
                    </td>
                    <td className="py-3 px-3 text-[#C8C1B4]">{perf.category}</td>
                    <td className="py-3 px-3 text-[#B8B2A6]">
                      {perf.venue} · {perf.hallName}
                    </td>
                    <td className="tabular-nums py-3 px-3 text-[#B8B2A6]">
                      {perf.dateLabel} — {toPersianDigits(perf.timeLabel)}
                    </td>
                    <td className="tabular-nums py-3 px-3 font-medium text-[#E5BA68]">
                      {formatToman(perf.pricing.balcony)} تا {formatToman(perf.pricing.vip)}
                    </td>
                    <td className="py-3 pr-3 text-left">
                      <button
                        type="button"
                        onClick={() => onSelectPerformance(perf.id)}
                        className="shrink-0 whitespace-nowrap rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-1.5 text-[11px] font-semibold text-[#F2CF88] transition-colors hover:bg-[#D4A34C]/25"
                      >
                        انتخاب صندلی
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-[#9E978B]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D4A34C]" />
            <span>کدهای تخفیف فعال:</span>
            {PROMO_CODES.map((c) => (
              <span
                key={c.code}
                className="rounded border border-white/10 bg-[#0E0E11] px-2 py-0.5 font-mono text-[10px] text-[#E5BA68]"
                dir="ltr"
              >
                {c.code}
              </span>
            ))}
          </div>
        </div>

        {/* Multi-City Iran Venue Coverage Directory (GEO Signals) */}
        <div id="iran-venues">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#D4A34C]" />
              <h3 className="text-lg font-bold text-[#F5F2EB]">
                سالن‌ها و تالارهای تحت پوشش در شهرهای ایران
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {cities.map((city) => {
                const isSelected = activeCity === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setActiveCity(city)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[#D4A34C] bg-[#D4A34C]/20 text-[#F2CF88]'
                        : 'border-white/10 bg-[#131319] text-[#A8A195] hover:border-white/25 hover:text-[#F5F2EB]'
                    }`}
                  >
                    {city === 'همه' ? 'همه شهرها' : city}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {visibleVenues.map((venue) => {
              const isFocused = activeVenueId === venue.id;
              return (
                <article
                  key={venue.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-[transform,border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 ${
                    isFocused
                      ? 'border-[var(--accent-gold)] bg-[#1A1612] shadow-[var(--shadow-gold-rim)]'
                      : 'border-[var(--border-default)] bg-[linear-gradient(180deg,#181820_0%,#131318_100%)] shadow-[var(--shadow-soft)] hover:border-[var(--border-accent)]/70'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#F5F2EB]">
                        <a
                          href={`/venues/${encodeURIComponent(venue.id)}`}
                          onClick={(e) => {
                            if (onSelectVenue) {
                              e.preventDefault();
                              onSelectVenue(isFocused ? null : venue.id);
                            }
                          }}
                          className="hover:text-[#E5BA68]"
                        >
                          {venue.name}
                        </a>
                      </h4>
                      <span className="shrink-0 text-[10px] font-medium text-[#D4A34C]">
                        {venue.city}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#9E978B]">{venue.district}</p>
                    <p className="mt-2.5 text-xs leading-relaxed text-[#A8A195]">
                      {venue.summary}
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2.5 text-[10px] text-[#9E978B]">
                    <div>سالن‌ها: {venue.halls.join('، ')}</div>
                    <div className="flex items-center justify-between gap-2">
                      <span>ظرفیت: {toPersianDigits(venue.capacity)} صندلی</span>
                      <a
                        href={`https://maps.google.com/?q=${venue.latitude},${venue.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#E5BA68] underline-offset-4 hover:underline"
                      >
                        مسیریابی نقشه
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Interactive FAQ Accordion */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2 text-[#D4A34C]">
              <HelpCircle className="h-4 w-4" />
              <span className="text-xs font-semibold">پاسخ به سوالات رایج خریداران</span>
            </div>
            <h3 className="font-display mt-2 text-xl font-bold text-[#F5F2EB]">
              پرسش‌های متداول خرید بلیط
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#9E978B]">
              پاسخ شفاف و دقیق درباره انتخاب صندلی‌های کنار هم، چیدمان بلوکی سالن،
              تخفیف‌های گروهی، ثبت‌نام و پیگیری بلیط.
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'border-[#D4A34C] bg-[#D4A34C]/20 text-[#F2CF88]'
                        : 'border-white/10 bg-[#131319] text-[#A8A195] hover:border-white/25 hover:text-[#F5F2EB]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {visibleFaqs.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition-[border-color,background-color,box-shadow] duration-200 ${
                    isOpen
                      ? 'border-[var(--border-accent)] bg-[#181821] shadow-[var(--shadow-soft)]'
                      : 'border-[var(--border-default)] bg-[var(--surface-1)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-4 text-right"
                  >
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--accent-gold)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div className="accordion-panel" data-open={isOpen}>
                    <div className="accordion-panel-inner">
                      <div className="border-t border-[var(--border-subtle)] px-5 pb-4 pt-3.5 text-xs leading-7 text-[var(--text-secondary)]">
                        {item.answer}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
