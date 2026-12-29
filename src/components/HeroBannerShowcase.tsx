import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Ticket } from 'lucide-react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import type { Performance } from '../types/ticket.ts';

interface HeroBannerShowcaseProps {
  performances: Performance[];
  onSelectForBooking: (performanceId: string) => void;
}

export function HeroBannerShowcase({
  performances,
  onSelectForBooking,
}: HeroBannerShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (performances.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % performances.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [performances.length]);

  const active = performances[activeIndex] ?? performances[0];
  if (!active) return null;

  const minPrice = Math.min(
    active.pricing.vip,
    active.pricing.standard,
    active.pricing.balcony,
  );

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + performances.length) % performances.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % performances.length);
  };

  return (
    <section id="top" className="relative overflow-hidden border-b border-white/10 bg-[#0E0E11]">
      <div className="relative mx-auto max-w-[1440px]">
        {/* Hero 16:9 Stage Banner */}
        <div className="relative min-h-[520px] w-full overflow-hidden lg:min-h-[600px]">
          {!imgFailed[active.id] ? (
            <img
              key={active.id}
              src={active.bannerUrl}
              alt={active.title}
              referrerPolicy="no-referrer"
              onError={() =>
                setImgFailed((prev) => ({ ...prev, [active.id]: true }))
              }
              className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#1C1B22] via-[#121217] to-[#0E0E11]">
              <Ticket className="h-20 w-20 text-[#D4A34C]/40" />
            </div>
          )}

          {/* Measured contrast scrim for WCAG AA text legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E0E11] via-[#0E0E11]/65 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-l from-[#0E0E11]/85 via-[#0E0E11]/40 to-transparent" />

          {/* Content Container */}
          <div className="relative z-10 mx-auto flex min-h-[520px] max-w-[1280px] flex-col justify-end px-6 pb-12 pt-20 lg:min-h-[600px] lg:pb-16">
            <div className="max-w-2xl space-y-5">
              {/* Unboxed typographic metadata */}
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D4A34C] sm:text-sm">
                <span>{active.category}</span>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="text-[#E5DFD3]">{active.venue}</span>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="text-[#E5DFD3]">{active.dateLabel}</span>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="tabular-nums text-[#E5DFD3]">
                  ساعت {toPersianDigits(active.timeLabel)}
                </span>
              </div>

              <h1
                className="font-display text-3xl font-bold leading-tight text-[#F5F2EB] sm:text-4xl lg:text-[44px]"
                style={{ textWrap: 'balance' }}
              >
                {active.title}
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-[#D0C9BC] sm:text-base">
                {active.description}
              </p>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectForBooking(active.id)}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#D4A34C] px-6 py-3 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A34C]"
                >
                  <span>انتخاب صندلی و خرید بلیط</span>
                </button>

                <div className="text-sm text-[#B8B2A6]">
                  <span>شروع قیمت بلیط: </span>
                  <span className="tabular-nums font-semibold text-[#F5F2EB]">
                    {formatToman(minPrice)}
                  </span>
                </div>
              </div>
            </div>

            {/* Banner Switcher Strip */}
            <div className="mt-10 flex flex-col gap-4 border-t border-white/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                {performances.map((perf, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={perf.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`group flex items-center gap-3 rounded-lg border px-3 py-2 text-right transition-colors ${
                        isActive
                          ? 'border-[#D4A34C] bg-[#1A191F]/95 text-[#F5F2EB]'
                          : 'border-white/10 bg-[#141418]/75 text-[#B8B2A6] hover:border-white/25 hover:text-[#F5F2EB]'
                      }`}
                    >
                      <img
                        src={perf.bannerUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="hidden h-9 w-14 shrink-0 rounded object-cover sm:block"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold max-w-[160px]">
                          {perf.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#9E978B]">
                          {perf.venue}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="بنر قبلی"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#141418]/80 text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="tabular-nums px-2 text-xs text-[#B8B2A6]">
                  {toPersianDigits(activeIndex + 1)} / {toPersianDigits(performances.length)}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="بنر بعدی"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#141418]/80 text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
