import { useState } from 'react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import type { Performance } from '../types/ticket.ts';

interface PerformanceGridProps {
  performances: Performance[];
  selectedPerformanceId: string;
  onSelectPerformance: (performanceId: string) => void;
}

export function PerformanceGrid({
  performances,
  selectedPerformanceId,
  onSelectPerformance,
}: PerformanceGridProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('همه');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const categories = ['همه', ...Array.from(new Set(performances.map((p) => p.category)))];

  const filtered =
    categoryFilter === 'همه'
      ? performances
      : performances.filter((p) => p.category === categoryFilter);

  return (
    <section id="performances" className="border-b border-white/10 bg-[#0E0E11] py-16">
      <div className="mx-auto max-w-[1280px] px-6">
        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#D4A34C]">برنامه فصل زمستان ۱۴۰۵</p>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
              اجراهای در حال فروش
            </h2>
          </div>

          {/* Interactive category filter segmented buttons */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#16161B] p-1">
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#D4A34C] text-[#0E0E11]'
                      : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {filtered.map((perf) => {
            const isSelected = perf.id === selectedPerformanceId;
            const minPrice = Math.min(
              perf.pricing.vip,
              perf.pricing.standard,
              perf.pricing.balcony,
            );
            return (
              <article
                key={perf.id}
                className={`group flex flex-col overflow-hidden rounded-xl border bg-[#16161B] transition-transform duration-200 hover:-translate-y-0.5 ${
                  isSelected ? 'border-[#D4A34C]' : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#1D1D24]">
                  {!failedImages[perf.id] ? (
                    <img
                      src={perf.bannerUrl}
                      alt={perf.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [perf.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[#9E978B]">
                      {perf.category}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-[#9E978B]">
                      <span className="text-[#D4A34C]">{perf.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{perf.venue}</span>
                    </div>

                    <h3 className="mt-2 line-clamp-2 text-base font-semibold leading-snug text-[#F5F2EB]">
                      {perf.title}
                    </h3>

                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#B8B2A6]">
                      <span>{perf.dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        ساعت {toPersianDigits(perf.timeLabel)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <div className="text-xs text-[#B8B2A6]">
                      <span>از </span>
                      <span className="tabular-nums font-semibold text-[#F5F2EB]">
                        {formatToman(minPrice)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectPerformance(perf.id)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#D4A34C] text-[#0E0E11]'
                          : 'border border-white/15 bg-[#1F1F26] text-[#F5F2EB] hover:border-[#D4A34C] hover:text-[#D4A34C]'
                      }`}
                    >
                      {isSelected ? 'در حال انتخاب صندلی' : 'انتخاب صندلی'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
