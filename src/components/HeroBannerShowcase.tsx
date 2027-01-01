import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Ticket } from 'lucide-react';
import { buildPerformanceImageAlt, formatToman, toPersianDigits } from '../data/performances.ts';
import type { Performance } from '../types/ticket.ts';
import { ConcertShareButtons } from './ConcertShareButtons.tsx';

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
    <section
      id="top"
      className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
    >
      <div className="relative mx-auto max-w-[1440px]">
        {/* Hero 16:9 Stage Banner */}
        <div className="relative min-h-[500px] w-full overflow-hidden sm:min-h-[560px] lg:min-h-[620px]">
          {!imgFailed[active.id] ? (
            <img
              key={active.id}
              src={active.bannerUrl}
              alt={buildPerformanceImageAlt(active)}
              title={active.title}
              width={1280}
              height={720}
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              onError={() =>
                setImgFailed((prev) => ({ ...prev, [active.id]: true }))
              }
              className="hero-ken-burns absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#1C1B22] via-[#121217] to-[#0A0A0D]">
              <Ticket className="h-20 w-20 text-[#D4A34C]/40" />
            </div>
          )}

          {/* Multi-layered theatrical contrast scrim for crisp WCAG AA+ legibility */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0D] via-[#0A0A0D]/72 to-black/35" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#0A0A0D]/90 via-[#0A0A0D]/48 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0A0A0D]/60 to-transparent" />

          {/* Content Container */}
          <div className="container-shell relative z-10 flex min-h-[500px] flex-col justify-end pb-10 pt-20 sm:min-h-[560px] sm:pb-12 lg:min-h-[620px] lg:pb-14">
            <div key={active.id} className="hero-content-enter max-w-2xl space-y-5">
              {/* Unboxed typographic metadata */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium sm:text-sm">
                <span className="font-semibold text-[var(--accent-gold-bright)]">
                  {active.category}
                </span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span className="text-[#EAE4D8]">{active.venue}</span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span className="text-[#EAE4D8]">{active.dateLabel}</span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span className="tabular-nums text-[#EAE4D8]">
                  ساعت {toPersianDigits(active.timeLabel)}
                </span>
              </div>

              <h1 className="display-heading drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
                {active.title}
              </h1>

              <p className="max-w-[60ch] text-sm leading-7 text-[#DDD6C8] sm:text-[15px]">
                {active.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectForBooking(active.id)}
                  className="btn-gold-modern inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-6 py-3 text-sm font-bold text-[#0E0E11]"
                >
                  <span>انتخاب صندلی و خرید بلیط</span>
                </button>

                <div className="text-sm text-[var(--text-secondary)]">
                  <span>شروع قیمت بلیط: </span>
                  <span className="tabular-nums font-bold text-[var(--text-primary)]">
                    {formatToman(minPrice)}
                  </span>
                </div>
              </div>

              <ConcertShareButtons performance={active} variant="bar" className="pt-1" />
            </div>

            {/* Banner Switcher Strip */}
            <div className="mt-9 flex flex-col gap-4 border-t border-white/12 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:flex md:flex-wrap md:items-center md:gap-3">
                {performances.map((perf, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={perf.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`group relative flex min-h-[48px] items-center gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-right backdrop-blur-md transition-[transform,border-color,background-color,box-shadow,color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 ${
                        isActive
                          ? 'border-[var(--accent-gold)] bg-[#1B1916]/95 text-[var(--text-primary)] shadow-[0_14px_30px_-16px_rgba(212,163,76,0.52),inset_0_1px_0_rgba(247,224,168,0.2)]'
                          : 'border-white/12 bg-[#121217]/80 text-[var(--text-secondary)] hover:border-white/28 hover:bg-[#191922]/90 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <img
                        src={perf.bannerUrl}
                        alt={`بنر ${perf.title} — ${perf.category}`}
                        width={112}
                        height={64}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="hidden h-9 w-14 shrink-0 rounded-md object-cover transition-transform duration-300 group-hover:scale-105 sm:block"
                      />
                      <div className="min-w-0">
                        <div className="max-w-[180px] truncate text-xs font-semibold">
                          {perf.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          {perf.venue}
                        </div>
                      </div>
                      {isActive && (
                        <span
                          key={`progress-${active.id}`}
                          aria-hidden="true"
                          className="hero-progress-bar absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-l from-[#F0C875] via-[#D4A34C] to-transparent"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="بنر قبلی"
                  className="btn-secondary-modern flex h-11 w-11 items-center justify-center rounded-xl backdrop-blur-md sm:h-10 sm:w-10"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="tabular-nums min-w-[3.5rem] px-1 text-center text-xs font-medium text-[var(--text-secondary)]">
                  {toPersianDigits(activeIndex + 1)} / {toPersianDigits(performances.length)}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="بنر بعدی"
                  className="btn-secondary-modern flex h-11 w-11 items-center justify-center rounded-xl backdrop-blur-md sm:h-10 sm:w-10"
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
