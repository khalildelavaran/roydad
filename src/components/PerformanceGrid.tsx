import { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Filter, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { buildPerformanceImageAlt, formatToman, toPersianDigits } from '../data/performances.ts';
import type { Performance } from '../types/ticket.ts';
import { ConcertShareButtons } from './ConcertShareButtons.tsx';

interface PerformanceGridProps {
  performances: Performance[];
  selectedPerformanceId: string;
  onSelectPerformance: (performanceId: string) => void;
  searchQuery?: string;
  onChangeSearchQuery?: (next: string) => void;
}

type DatePreset = 'all' | 'weekend' | 'specific';

const STAGGER_CLASSES = [
  'perf-stagger-0',
  'perf-stagger-1',
  'perf-stagger-2',
  'perf-stagger-3',
  'perf-stagger-4',
  'perf-stagger-5',
  'perf-stagger-6',
  'perf-stagger-7',
];

function isMusicCategory(category: string): boolean {
  return /کنسرت|موسیقی|ارکستر|سمفونیک|رسیتال|نوازی|جز|پاپ|سنتی|اصیل|تلفیقی|پیانو|ویولن/.test(category);
}

function getSessionDateKey(dateLabel: string, startIso?: string): string {
  if (startIso) {
    const dt = new Date(startIso);
    if (!Number.isNaN(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Tehran',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(dt);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    }
  }
  return dateLabel.trim();
}

function isWeekendSession(dateLabel: string, startIso?: string): boolean {
  if (startIso) {
    const dt = new Date(startIso);
    if (!Number.isNaN(dt.getTime())) {
      const weekday = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tehran',
        weekday: 'short',
      }).format(dt);
      if (weekday === 'Thu' || weekday === 'Fri') return true;
      return false;
    }
  }
  return dateLabel.includes('پنج‌شنبه') || dateLabel.includes('پنجشنبه') || dateLabel.includes('جمعه');
}

export function PerformanceGrid({
  performances,
  selectedPerformanceId,
  onSelectPerformance,
  searchQuery = '',
  onChangeSearchQuery,
}: PerformanceGridProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('همه');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [localSearch, setLocalSearch] = useState<string>(searchQuery);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const effectiveSearch = onChangeSearchQuery ? searchQuery : localSearch;
  const setEffectiveSearch = (val: string) => {
    if (onChangeSearchQuery) onChangeSearchQuery(val);
    else setLocalSearch(val);
  };

  const hasMusicShows = useMemo(
    () => performances.some((p) => isMusicCategory(p.category)),
    [performances],
  );

  const categories = useMemo(() => {
    const uniqueCats = Array.from(new Set(performances.map((p) => p.category)));
    const items = ['همه'];
    if (hasMusicShows && uniqueCats.length > 2) {
      items.push('موسیقی و کنسرت');
    }
    return [...items, ...uniqueCats];
  }, [hasMusicShows, performances]);

  const upcomingDates = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; sortTs: number; perfIds: Set<string> }
    >();
    for (const perf of performances) {
      for (const session of perf.sessions) {
        const key = getSessionDateKey(session.dateLabel, session.startIso);
        const dt = session.startIso ? new Date(session.startIso) : null;
        const sortTs = dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : Number.MAX_SAFE_INTEGER;
        const existing = map.get(key);
        if (existing) {
          existing.perfIds.add(perf.id);
          if (sortTs < existing.sortTs) existing.sortTs = sortTs;
        } else {
          map.set(key, {
            key,
            label: session.dateLabel,
            sortTs,
            perfIds: new Set([perf.id]),
          });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.sortTs - b.sortTs)
      .map((item) => ({
        key: item.key,
        label: item.label,
        count: item.perfIds.size,
      }));
  }, [performances]);

  const hasWeekendShows = useMemo(
    () =>
      performances.some((p) =>
        p.sessions.some((s) => isWeekendSession(s.dateLabel, s.startIso)),
      ),
    [performances],
  );

  const filtered = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return performances.filter((perf) => {
      if (q) {
        const hay = `${perf.title} ${perf.subtitle} ${perf.category} ${perf.venue} ${perf.hallName} ${perf.directorOrMaestro}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (categoryFilter === 'موسیقی و کنسرت') {
        if (!isMusicCategory(perf.category)) return false;
      } else if (categoryFilter !== 'همه' && perf.category !== categoryFilter) {
        return false;
      }

      if (datePreset === 'weekend') {
        return perf.sessions.some((s) => isWeekendSession(s.dateLabel, s.startIso));
      }
      if (datePreset === 'specific' && selectedDateKey) {
        return perf.sessions.some(
          (s) => getSessionDateKey(s.dateLabel, s.startIso) === selectedDateKey,
        );
      }
      return true;
    });
  }, [categoryFilter, datePreset, effectiveSearch, performances, selectedDateKey]);

  const hasActiveFilters =
    categoryFilter !== 'همه' || datePreset !== 'all' || effectiveSearch.trim().length > 0;

  const resetFilters = () => {
    setCategoryFilter('همه');
    setDatePreset('all');
    setSelectedDateKey('');
    setEffectiveSearch('');
  };

  const gridAnimKey = `${categoryFilter}|${datePreset}|${selectedDateKey}|${effectiveSearch.trim()}`;

  return (
    <section id="performances" className="section-band">
      <div className="container-shell">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="section-kicker">برنامه فصل زمستان ۱۴۰۵</p>
            <h2 className="section-heading mt-2">
              اجراهای در حال فروش
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="tabular-nums">
              نمایش <strong className="font-semibold text-[var(--text-primary)]">{toPersianDigits(filtered.length)}</strong> از{' '}
              {toPersianDigits(performances.length)} اجرا
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-secondary-modern inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 font-medium text-[var(--accent-gold-bright)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}
          </div>
        </div>

        {/* Genre, Search & Upcoming Date Filter Bar */}
        <div className="surface-card mb-10 flex flex-col gap-4 p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={effectiveSearch}
              onChange={(e) => setEffectiveSearch(e.target.value)}
              aria-label="جست‌وجوی کنسرت، تئاتر، هنرمند یا تالار"
              placeholder="جست‌وجوی کنسرت، تئاتر، سالن (وحدت، برج میلاد، تئاتر شهر...) یا نام هنرمند..."
              className="field-control min-h-[44px] w-full py-2.5 pr-10 pl-10 text-xs sm:min-h-[42px] sm:text-sm"
            />
            {effectiveSearch && (
              <button
                type="button"
                aria-label="پاک کردن عبارت جست‌وجو"
                onClick={() => setEffectiveSearch('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Genre / Style Filter */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Filter className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              <span>سبک اجرا:</span>
            </span>
            <div className="surface-inset flex flex-wrap items-center gap-1 p-1">
              {categories.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.97] ${
                      active
                        ? 'bg-[var(--accent-gold)] font-bold text-[#0E0E11] shadow-[0_6px_16px_-6px_rgba(212,163,76,0.6)]'
                        : 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upcoming Date Filter */}
          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center lg:border-t-0 lg:border-r lg:pr-4 lg:pt-0">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              <span>تاریخ:</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="surface-inset flex items-center gap-1 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setDatePreset('all');
                    setSelectedDateKey('');
                  }}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.97] ${
                    datePreset === 'all'
                      ? 'bg-white/14 text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  همه روزها
                </button>
                {hasWeekendShows && (
                  <button
                    type="button"
                    onClick={() => {
                      setDatePreset('weekend');
                      setSelectedDateKey('');
                    }}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.97] ${
                      datePreset === 'weekend'
                        ? 'bg-[var(--accent-gold)] font-bold text-[#0E0E11] shadow-[0_6px_16px_-6px_rgba(212,163,76,0.6)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    آخر هفته
                  </button>
                )}
              </div>

              {upcomingDates.length > 0 && (
                <select
                  aria-label="فیلتر بر اساس تاریخ اجرای پیش رو"
                  value={datePreset === 'specific' ? selectedDateKey : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setDatePreset('all');
                      setSelectedDateKey('');
                    } else {
                      setDatePreset('specific');
                      setSelectedDateKey(val);
                    }
                  }}
                  className={`field-control min-h-[40px] px-3 py-2 text-xs font-medium ${
                    datePreset === 'specific' && selectedDateKey
                      ? 'border-[var(--accent-gold)] bg-[#1A1812] text-[#F2CF88]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <option value="">انتخاب تاریخ مشخص...</option>
                  {upcomingDates.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label} ({toPersianDigits(d.count)} اجرا)
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          </div>
        </div>

        {performances.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] px-6 py-12 text-center">
            <Calendar className="mx-auto h-8 w-8 text-[#D4A34C]" />
            <p className="mt-3 text-sm font-medium text-[#E5DFD3]">
              در حال حاضر هیچ کنسرت یا نمایشی در سامانه ثبت نشده است.
            </p>
            <p className="mt-1 text-xs text-[#9E978B]">
              برای افزودن اجرای جدید، از داشبورد برگزارکننده یا داشبورد ادمین گزینه «تعریف اجرای جدید» را انتخاب کنید.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] px-6 py-12 text-center">
            <Calendar className="mx-auto h-8 w-8 text-[#6B665D]" />
            <p className="mt-3 text-sm font-medium text-[#E5DFD3]">
              اجرایی مطابق با فیلتر سبک و تاریخ انتخاب‌شده یافت نشد.
            </p>
            <p className="mt-1 text-xs text-[#9E978B]">
              می‌توانید تاریخ دیگری انتخاب کنید یا تمام برنامه‌های فعال را ببینید.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>نمایش همه اجراها</span>
            </button>
          </div>
        ) : (
        <div
          key={gridAnimKey}
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6"
        >
          {filtered.map((perf, idx) => {
            const isSelected = perf.id === selectedPerformanceId;
            const minPrice = Math.min(
              perf.pricing.vip,
              perf.pricing.standard,
              perf.pricing.balcony,
            );
            const staggerClass = STAGGER_CLASSES[idx % STAGGER_CLASSES.length];
            const sessionsCount = perf.sessions.length;
            const matchingSession =
              datePreset === 'specific' && selectedDateKey
                ? perf.sessions.find(
                    (s) => getSessionDateKey(s.dateLabel, s.startIso) === selectedDateKey,
                  )
                : datePreset === 'weekend'
                  ? perf.sessions.find((s) => isWeekendSession(s.dateLabel, s.startIso))
                  : undefined;
            const displayDateLabel = matchingSession?.dateLabel ?? perf.dateLabel;
            const displayTimeLabel = matchingSession?.timeLabel ?? perf.timeLabel;
            return (
              <div
                key={perf.id}
                className={`animate-perf-card ${staggerClass} flex`}
              >
                <article
                  className={`group relative flex w-full flex-col overflow-hidden rounded-2xl border bg-[linear-gradient(180deg,#191921_0%,#131318_100%)] transition-[transform,border-color,box-shadow,background-color] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 focus-within:-translate-y-1 ${
                    isSelected
                      ? 'border-[var(--accent-gold)] shadow-[var(--shadow-gold-rim)]'
                      : 'border-[var(--border-default)] shadow-[var(--shadow-soft)] hover:border-[var(--border-accent)] hover:shadow-[0_22px_42px_-20px_rgba(0,0,0,0.9),0_10px_28px_-18px_rgba(212,163,76,0.28)]'
                  }`}
                >
                {/* Animated golden stage hairline at top edge */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] origin-right bg-gradient-to-l from-[#D4A34C] via-[#F2CF88] to-transparent transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isSelected
                      ? 'scale-x-100'
                      : 'scale-x-0 group-hover:scale-x-100 group-focus-within:scale-x-100'
                  }`}
                />

                {/* Banner image with zoom, sheen & quick action cue */}
                <button
                  type="button"
                  onClick={() => onSelectPerformance(perf.id)}
                  aria-label={`انتخاب صندلی برای ${perf.title}`}
                  className="relative block aspect-video w-full overflow-hidden bg-[#1D1D24] text-right focus:outline-none"
                >
                  {!failedImages[perf.id] ? (
                    <img
                      src={perf.bannerUrl}
                      alt={buildPerformanceImageAlt(perf)}
                      title={`${perf.title} · ${perf.venue}`}
                      width={1280}
                      height={720}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [perf.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[#9E978B]">
                      {perf.category}
                    </div>
                  )}

                  {/* Cinematic gradient veil */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E0E11]/85 via-[#0E0E11]/20 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-95"
                  />

                  {/* Subtle diagonal warm light sheen on hover */}
                  <div
                    aria-hidden="true"
                    className="perf-card-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#F5E0B0]/18 to-transparent opacity-0 group-hover:opacity-100"
                  />

                  {/* Active selection indicator on banner (no decorative pulsing dot) */}
                  {isSelected && (
                    <span className="absolute right-3 top-3 z-10 inline-flex items-center rounded-md border border-[var(--accent-gold)]/55 bg-[#0C0C10]/88 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold-bright)] backdrop-blur-sm">
                      انتخاب فعال
                    </span>
                  )}

                  {/* Hover reveal bar showing session count & quick cue */}
                  <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-10 flex translate-y-2 items-center justify-between text-[11px] font-medium text-[#F5F2EB] opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1 text-[#F2CF88]">
                      <Sparkles className="h-3 w-3" />
                      <span>{toPersianDigits(sessionsCount)} سانس فعال</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span>رزرو سریع</span>
                      <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-1" />
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--accent-gold-bright)] transition-colors duration-150">
                        {perf.category}
                      </span>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="truncate transition-colors duration-150 group-hover:text-[var(--text-secondary)]">
                        {perf.venue}
                      </span>
                    </div>

                    <h3 className="mt-2 line-clamp-2 text-[15px] font-bold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[#FFF8E8]">
                      {perf.title}
                    </h3>

                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]/85" />
                      <span>{displayDateLabel}</span>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="tabular-nums">
                        ساعت {toPersianDigits(displayTimeLabel)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 transition-colors duration-200 group-hover:border-[var(--border-accent)]/60">
                    <div className="text-xs text-[var(--text-muted)]">
                      <span>از </span>
                      <span className="tabular-nums text-[13px] font-bold text-[var(--text-primary)]">
                        {formatToman(minPrice)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectPerformance(perf.id)}
                      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.96] ${
                        isSelected
                          ? 'bg-[var(--accent-gold)] font-bold text-[#0E0E11] shadow-[0_6px_16px_-6px_rgba(212,163,76,0.65)]'
                          : 'btn-secondary-modern hover:bg-[var(--accent-gold)] hover:text-[#0E0E11]'
                      }`}
                    >
                      <span>{isSelected ? 'در حال انتخاب' : 'انتخاب صندلی'}</span>
                      {!isSelected && (
                        <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
                      )}
                    </button>
                  </div>

                  <ConcertShareButtons
                    performance={perf}
                    variant="compact"
                    className="mt-3.5 border-t border-[var(--border-subtle)] pt-3 transition-opacity duration-200 md:opacity-90 md:group-hover:opacity-100"
                  />
                </div>
                </article>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </section>
  );
}
