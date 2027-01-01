import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coffee,
  Crown,
  Grid3x3,
  Info,
  LayoutGrid,
  Link2,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  PROMO_CODES,
  ROW_PERSIAN_LABELS,
  TIER_LABELS,
  VIP_LOUNGE_LABEL,
  VIP_LOUNGE_PRICE_PER_SEAT,
  buildSeatMap,
  evaluatePromoCode,
  formatSeatPersian,
  formatToman,
  getRowTier,
  getSeatLayoutMetrics,
  isValidSeatIdForLayout,
  normalizePromoCode,
  normalizeSeatLayout,
  toPersianDigits,
} from '../data/performances.ts';
import type {
  Performance,
  SeatItem,
  SeatLayoutConfig,
  SeatTier,
  SmsPreviewMessage,
} from '../types/ticket.ts';
import { ConcertShareButtons } from './ConcertShareButtons.tsx';
import { SeatLayoutConfigurator } from './SeatLayoutConfigurator.tsx';

interface SeatMapProps {
  performance: Performance;
  selectedSessionId: string;
  onChangeSession: (sessionId: string) => void;
  bookedSeats: string[];
  selectedSeats: string[];
  vipLoungeEnabled: boolean;
  onToggleVipLounge: () => void;
  appliedPromoCode: string;
  onChangePromoCode: (code: string) => void;
  onToggleSeat: (seatId: string) => void;
  onSetSeats: (seatIds: string[]) => void;
  onClearSeats: () => void;
  onSmsPreview: (msg: SmsPreviewMessage) => void;
  onProceedToRegistration: () => void;
}

type TierFilter = 'any' | SeatTier;

interface SentFriendInvite {
  id: string;
  friendName: string;
  maskedPhone: string;
  sentAt: string;
}

function buildGroupInviteUrl(
  performanceId: string,
  sessionId: string,
  seats: string[],
): string {
  if (typeof window === 'undefined') {
    return `https://talar-honar-pars.example/?show=${encodeURIComponent(performanceId)}&session=${encodeURIComponent(sessionId)}&seats=${encodeURIComponent(seats.join(','))}#booking`;
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('show', performanceId);
    url.searchParams.set('session', sessionId);
    if (seats.length > 0) {
      url.searchParams.set('seats', seats.join(','));
    } else {
      url.searchParams.delete('seats');
    }
    url.hash = 'booking';
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return url.toString();
    }
  } catch {
    // Fallback below
  }
  return `${window.location.origin}/?show=${encodeURIComponent(performanceId)}&session=${encodeURIComponent(sessionId)}#booking`;
}

async function copyInviteText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function SeatMap({
  performance,
  selectedSessionId,
  onChangeSession,
  bookedSeats,
  selectedSeats,
  vipLoungeEnabled,
  onToggleVipLounge,
  appliedPromoCode,
  onChangePromoCode,
  onToggleSeat,
  onSetSeats,
  onClearSeats,
  onSmsPreview,
  onProceedToRegistration,
}: SeatMapProps) {
  const [hoveredSeat, setHoveredSeat] = useState<SeatItem | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState<string>(appliedPromoCode);
  const [promoLoading, setPromoLoading] = useState<boolean>(false);
  const [promoFeedback, setPromoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [groupSize, setGroupSize] = useState<number>(2);
  const [groupTierPref, setGroupTierPref] = useState<TierFilter>('any');
  const [adjacentNotice, setAdjacentNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [friendName, setFriendName] = useState<string>('');
  const [friendPhone, setFriendPhone] = useState<string>('');
  const [inviteLoading, setInviteLoading] = useState<boolean>(false);
  const [inviteFeedback, setInviteFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [sentInvites, setSentInvites] = useState<SentFriendInvite[]>([]);
  const [inviteLinkCopied, setInviteLinkCopied] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [guideTab, setGuideTab] = useState<'pricing' | 'guide'>('pricing');
  const [guideHighlightTier, setGuideHighlightTier] = useState<SeatTier | null>(null);
  const [legendTierFilter, setLegendTierFilter] = useState<'all' | SeatTier>('all');
  const [maxPriceFilter, setMaxPriceFilter] = useState<number | null>(null);
  const [hoveredHistTier, setHoveredHistTier] = useState<SeatTier | null>(null);
  const [layoutOpen, setLayoutOpen] = useState<boolean>(false);
  const [previewLayout, setPreviewLayout] = useState<SeatLayoutConfig | null>(null);
  const guideRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLegendTierFilter('all');
    setMaxPriceFilter(null);
    setHoveredHistTier(null);
    setPreviewLayout(null);
  }, [performance.id]);

  useEffect(() => {
    if (!guideOpen) {
      setGuideHighlightTier(null);
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (guideRef.current && !guideRef.current.contains(event.target as Node)) {
        setGuideOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [guideOpen]);

  const officialLayout = useMemo(
    () => normalizeSeatLayout(performance.seatLayout),
    [performance.seatLayout],
  );
  const activeLayout = useMemo(
    () => normalizeSeatLayout(previewLayout ?? performance.seatLayout),
    [previewLayout, performance.seatLayout],
  );
  const layoutMetrics = useMemo(() => getSeatLayoutMetrics(activeLayout), [activeLayout]);
  const isCustomPreview = useMemo(() => {
    if (!previewLayout) return false;
    return JSON.stringify(activeLayout) !== JSON.stringify(officialLayout);
  }, [previewLayout, activeLayout, officialLayout]);

  const allSeats = useMemo(
    () => buildSeatMap(performance, activeLayout),
    [performance, activeLayout],
  );
  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const tierStats = useMemo(() => {
    const counts: Record<SeatTier, { total: number; free: number }> = {
      vip: { total: 0, free: 0 },
      standard: { total: 0, free: 0 },
      balcony: { total: 0, free: 0 },
    };
    for (const s of allSeats) {
      counts[s.tier].total += 1;
      if (!bookedSet.has(s.id)) {
        counts[s.tier].free += 1;
      }
    }
    return counts;
  }, [allSeats, bookedSet]);

  const priceHistogram = useMemo(() => {
    const order: SeatTier[] = ['balcony', 'standard', 'vip'];
    const labels: Record<SeatTier, string> = {
      balcony: 'بالکن',
      standard: 'همکف',
      vip: 'ویژه (VIP)',
    };
    const buckets = order
      .map((t) => {
        const price = performance.pricing[t];
        const total = tierStats[t].total;
        const free = tierStats[t].free;
        const booked = Math.max(0, total - free);
        return {
          tier: t,
          label: labels[t],
          price,
          total,
          free,
          booked,
          occupancyPct: total > 0 ? Math.round((booked / total) * 100) : 0,
        };
      })
      .sort((a, b) => a.price - b.price);
    const maxTotal = Math.max(1, ...buckets.map((b) => b.total));
    const minPrice = buckets[0]?.price ?? 0;
    const maxPrice = buckets[buckets.length - 1]?.price ?? minPrice;
    return { buckets, maxTotal, minPrice, maxPrice };
  }, [performance.pricing, tierStats]);

  const effectiveMaxPrice = maxPriceFilter ?? priceHistogram.maxPrice;
  const hasLegendFilter =
    legendTierFilter !== 'all' ||
    (maxPriceFilter !== null && maxPriceFilter < priceHistogram.maxPrice);

  const matchingFreeCount = useMemo(() => {
    return allSeats.reduce((count, seat) => {
      if (bookedSet.has(seat.id)) return count;
      if (legendTierFilter !== 'all' && seat.tier !== legendTierFilter) return count;
      if (maxPriceFilter !== null && seat.price > maxPriceFilter) return count;
      return count + 1;
    }, 0);
  }, [allSeats, bookedSet, legendTierFilter, maxPriceFilter]);

  const selectedSeatObjects = useMemo(
    () => allSeats.filter((s) => selectedSet.has(s.id)),
    [allSeats, selectedSet],
  );

  const seatsSubtotal = selectedSeatObjects.reduce((sum, s) => sum + s.price, 0);
  const vipLoungeFee =
    vipLoungeEnabled && selectedSeatObjects.length > 0
      ? selectedSeatObjects.length * VIP_LOUNGE_PRICE_PER_SEAT
      : 0;
  const grossSubtotal = seatsSubtotal + vipLoungeFee;
  const promoEval = useMemo(() => {
    if (!appliedPromoCode) return null;
    return evaluatePromoCode(appliedPromoCode, grossSubtotal, selectedSeatObjects.length);
  }, [appliedPromoCode, grossSubtotal, selectedSeatObjects.length]);
  const discountAmount = promoEval && promoEval.valid ? promoEval.discountAmount : 0;
  const subtotal = Math.max(0, grossSubtotal - discountAmount);
  const taxAmount = Math.round(subtotal * 0.09);
  const totalAmount = subtotal + taxAmount;

  const handleApplyPromo = async (codeOverride?: string) => {
    const candidate = normalizePromoCode(codeOverride ?? promoInput);
    if (!candidate) {
      setPromoFeedback({ type: 'err', text: 'لطفاً کد تخفیف یا بن گروهی را وارد کنید.' });
      return;
    }
    setPromoInput(candidate);
    setPromoLoading(true);
    setPromoFeedback(null);
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: candidate,
          performanceId: performance.id,
          seats: selectedSeats,
          vipLoungeEnabled,
        }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        error?: string;
        promo?: { code: string; label: string; type: 'percent' | 'fixed'; value: number; discountAmount: number };
      };
      if (!res.ok || !data.valid || !data.promo) {
        onChangePromoCode('');
        setPromoFeedback({
          type: 'err',
          text: data.error ?? 'کد تخفیف معتبر نیست.',
        });
        return;
      }
      onChangePromoCode(data.promo.code);
      setPromoFeedback({
        type: 'ok',
        text: `${data.promo.label} (${formatToman(data.promo.discountAmount)} کسر شد).`,
      });
    } catch {
      const localCheck = evaluatePromoCode(candidate, grossSubtotal, selectedSeatObjects.length);
      if (!localCheck.valid) {
        onChangePromoCode('');
        setPromoFeedback({ type: 'err', text: localCheck.error });
      } else {
        onChangePromoCode(localCheck.promo.code);
        setPromoFeedback({
          type: 'ok',
          text: `${localCheck.promo.label} (${formatToman(localCheck.discountAmount)} کسر شد).`,
        });
      }
    } finally {
      setPromoLoading(false);
    }
  };

  const handleRemovePromo = () => {
    onChangePromoCode('');
    setPromoInput('');
    setPromoFeedback(null);
  };

  const activeSession =
    performance.sessions.find((s) => s.id === selectedSessionId) ??
    performance.sessions[0];

  const handleSeatClick = (seat: SeatItem) => {
    if (bookedSet.has(seat.id)) return;
    if (!selectedSet.has(seat.id) && selectedSeats.length >= 6) {
      setLimitNotice('در هر سفارش حداکثر ۶ صندلی می‌توانید انتخاب کنید.');
      window.setTimeout(() => setLimitNotice(null), 3500);
      return;
    }
    setLimitNotice(null);
    onToggleSeat(seat.id);
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Right Column (RTL Main): Stage & Seat Matrix */}
      <div className="hall-surface rounded-2xl border border-white/10 p-5 sm:p-7 lg:col-span-8">
        {/* Session Selector */}
        <div className="mb-6 flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-semibold text-[#F5F2EB]">
                {performance.title}
              </h3>

              {/* Interactive Seat Guide & Pricing Legend Trigger + Popup */}
              <div ref={guideRef} className="relative">
                <button
                  type="button"
                  onClick={() => setGuideOpen((prev) => !prev)}
                  aria-expanded={guideOpen}
                  aria-haspopup="dialog"
                  aria-controls="seat-guide-popup"
                  aria-label="راهنمای صندلی‌ها و جدول تعرفه‌ها"
                  title="راهنمای صندلی‌ها و تعرفه‌ها"
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A34C]/60 ${
                    guideOpen
                      ? 'border-[#D4A34C] bg-[#D4A34C]/20 text-[#F2CF88] shadow-[0_0_12px_rgba(212,163,76,0.28)]'
                      : 'border-white/15 bg-[#1B1B22] text-[#C8C1B4] hover:border-[#D4A34C]/60 hover:text-[#F5F2EB]'
                  }`}
                >
                  <Info className="h-3.5 w-3.5 text-[#D4A34C]" />
                  <span>راهنما و تعرفه</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLayoutOpen((prev) => !prev)}
                  aria-expanded={layoutOpen}
                  className={`mr-1.5 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A34C]/60 ${
                    layoutOpen || isCustomPreview
                      ? 'border-[#D4A34C] bg-[#D4A34C]/20 text-[#F2CF88] shadow-[0_0_12px_rgba(212,163,76,0.28)]'
                      : 'border-white/15 bg-[#1B1B22] text-[#C8C1B4] hover:border-[#D4A34C]/60 hover:text-[#F5F2EB]'
                  }`}
                >
                  {layoutMetrics.isBlockMode ? (
                    <LayoutGrid className="h-3.5 w-3.5 text-[#D4A34C]" />
                  ) : (
                    <Grid3x3 className="h-3.5 w-3.5 text-[#D4A34C]" />
                  )}
                  <span>
                    {layoutMetrics.isBlockMode
                      ? `بلوک و چیدمان (${toPersianDigits(layoutMetrics.blockCount)} بلوک)`
                      : `ردیف و ستون (${toPersianDigits(layoutMetrics.layout.rows)}×${toPersianDigits(layoutMetrics.maxColumns)})`}
                  </span>
                </button>

                {guideOpen && (
                  <div
                    id="seat-guide-popup"
                    role="dialog"
                    aria-label="راهنمای صندلی‌ها و تعرفه‌های تالار"
                    className="guide-popup-enter fixed inset-x-4 top-24 z-50 rounded-2xl border border-[#D4A34C]/40 bg-[#16161D]/95 p-4 text-right shadow-[0_24px_60px_-12px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(245,222,173,0.16)] backdrop-blur-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:z-40 sm:mt-2.5 sm:w-[410px]"
                  >
                    {/* Top Pointer Arrow */}
                    <span
                      aria-hidden="true"
                      className="hidden sm:block absolute -top-1.5 right-6 h-3 w-3 rotate-45 border-r border-t border-[#D4A34C]/35 bg-[#17171D]"
                    />

                    {/* Popup Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                      <div>
                        <h4 className="text-sm font-bold text-[#F5F2EB]">
                          راهنمای صندلی‌ها و تعرفه جایگاه‌ها
                        </h4>
                        <p className="mt-0.5 text-[11px] text-[#9E978B]">
                          ظرفیت کل: {toPersianDigits(allSeats.length)} صندلی · آزاد:{' '}
                          <span className="font-semibold text-emerald-300 tabular-nums">
                            {toPersianDigits(allSeats.length - bookedSeats.length)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGuideOpen(false)}
                        aria-label="بستن راهنما"
                        className="rounded-lg border border-white/10 bg-[#1F1F27] p-1 text-[#9E978B] transition-colors hover:border-white/25 hover:text-[#F5F2EB]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Interactive Tabs */}
                    <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setGuideTab('pricing')}
                        className={`rounded-md py-1.5 font-medium transition-colors ${
                          guideTab === 'pricing'
                            ? 'bg-[#D4A34C] text-[#0E0E11]'
                            : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                        }`}
                      >
                        تعرفه و جایگاه‌ها
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGuideTab('guide');
                          setGuideHighlightTier(null);
                        }}
                        className={`rounded-md py-1.5 font-medium transition-colors ${
                          guideTab === 'guide'
                            ? 'bg-[#D4A34C] text-[#0E0E11]'
                            : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                        }`}
                      >
                        قوانین و راهنمای انتخاب
                      </button>
                    </div>

                    {guideTab === 'pricing' ? (
                      <div className="mt-3 space-y-2">
                        <p className="text-[11px] text-[#9E978B]">
                          برای برجسته‌کردن صندلی‌های هر جایگاه روی نقشه، نشانگر را روی آن ببرید یا کلیک کنید.
                        </p>
                        {(
                          [
                            {
                              tier: 'vip' as SeatTier,
                              title: 'جایگاه ویژه (VIP)',
                              rows: layoutMetrics.isBlockMode && activeLayout.blocks
                                ? (() => {
                                    const cnt = activeLayout.blocks.filter((b) => b.tier === 'vip').length;
                                    return cnt > 0
                                      ? `${toPersianDigits(cnt)} بلوک · ${toPersianDigits(layoutMetrics.tierCounts.vip)} صندلی`
                                      : 'بدون بلوک';
                                  })()
                                : activeLayout.tierRows.vip > 0
                                  ? `ردیف ۱ تا ${toPersianDigits(activeLayout.tierRows.vip)}`
                                  : 'بدون ردیف',
                              desc: 'نزدیک‌ترین دید به صحنه با بهترین تفکیک صوتی',
                              price: performance.pricing.vip,
                              swatch: 'border-[#D4A34C]/80 bg-[#2A2316] text-[#F2CF88]',
                              activeRing: 'border-[#D4A34C] bg-[#241E13]',
                            },
                            {
                              tier: 'standard' as SeatTier,
                              title: 'همکف استاندارد',
                              rows: layoutMetrics.isBlockMode && activeLayout.blocks
                                ? (() => {
                                    const cnt = activeLayout.blocks.filter((b) => b.tier === 'standard').length;
                                    return cnt > 0
                                      ? `${toPersianDigits(cnt)} بلوک · ${toPersianDigits(layoutMetrics.tierCounts.standard)} صندلی`
                                      : 'بدون بلوک';
                                  })()
                                : activeLayout.tierRows.standard > 0
                                  ? `ردیف ${toPersianDigits(activeLayout.tierRows.vip + 1)} تا ${toPersianDigits(activeLayout.tierRows.vip + activeLayout.tierRows.standard)}`
                                  : 'بدون ردیف',
                              desc: 'زاویه دید متعادل و تعادل ایده‌آل آکوستیک',
                              price: performance.pricing.standard,
                              swatch: 'border-white/30 bg-[#1E1E26] text-[#F5F2EB]',
                              activeRing: 'border-[#D4A34C]/70 bg-[#201E1B]',
                            },
                            {
                              tier: 'balcony' as SeatTier,
                              title: 'بالکن طبقه اول',
                              rows: layoutMetrics.isBlockMode && activeLayout.blocks
                                ? (() => {
                                    const cnt = activeLayout.blocks.filter((b) => b.tier === 'balcony').length;
                                    return cnt > 0
                                      ? `${toPersianDigits(cnt)} بلوک · ${toPersianDigits(layoutMetrics.tierCounts.balcony)} صندلی`
                                      : 'بدون بلوک';
                                  })()
                                : activeLayout.tierRows.balcony > 0
                                  ? `ردیف ${toPersianDigits(activeLayout.tierRows.vip + activeLayout.tierRows.standard + 1)} تا ${toPersianDigits(activeLayout.rows)}`
                                  : 'بدون ردیف',
                              desc: 'چشم‌انداز مرتفع و پانوراما به تمام صحنه',
                              price: performance.pricing.balcony,
                              swatch: 'border-sky-400/60 bg-[#182430] text-sky-200',
                              activeRing: 'border-sky-400/80 bg-[#17212C]',
                            },
                          ] as const
                        ).map((item) => {
                          const isSpot = guideHighlightTier === item.tier;
                          const stat = tierStats[item.tier];
                          return (
                            <button
                              key={item.tier}
                              type="button"
                              onMouseEnter={() => setGuideHighlightTier(item.tier)}
                              onMouseLeave={() => setGuideHighlightTier(null)}
                              onClick={() =>
                                setGuideHighlightTier((prev) =>
                                  prev === item.tier ? null : item.tier,
                                )
                              }
                              className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-right transition-all ${
                                isSpot
                                  ? item.activeRing
                                  : 'border-white/10 bg-[#121217] hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-t-md rounded-b-sm border text-[10px] font-bold ${item.swatch}`}
                                >
                                  {item.tier === 'vip' ? '۱' : item.tier === 'standard' ? '۴' : '۸'}
                                </span>
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#F5F2EB]">
                                    <span>{item.title}</span>
                                    <span className="text-[10px] font-normal text-[#9E978B]">
                                      ({item.rows})
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[10px] text-[#9E978B]">{item.desc}</p>
                                </div>
                              </div>
                              <div className="shrink-0 text-left">
                                <div className="tabular-nums text-xs font-bold text-[#D4A34C]">
                                  {formatToman(item.price)}
                                </div>
                                <div className="tabular-nums mt-0.5 text-[10px] text-emerald-300/90">
                                  {toPersianDigits(stat.free)} صندلی آزاد
                                </div>
                              </div>
                            </button>
                          );
                        })}

                        <div className="mt-2 rounded-lg border border-white/10 bg-[#111115] px-3 py-2 text-[11px] leading-relaxed text-[#B8B2A6]">
                          <div>
                            <span className="font-semibold text-[#F2CF88]">پکیج {VIP_LOUNGE_LABEL}: </span>
                            افزودنی اختیاری {formatToman(VIP_LOUNGE_PRICE_PER_SEAT)} برای هر صندلی
                          </div>
                          <div className="mt-1 text-[10px] text-[#9E978B]">
                            ۹٪ مالیات بر ارزش افزوده و عوارض در خلاصه سفارش روی مبلغ نهایی محاسبه می‌شود.
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-[#111115] p-2.5 text-center text-[11px]">
                          <div className="flex flex-col items-center gap-1.5 text-[#D0C9BC]">
                            <span className="flex h-6 w-6 items-center justify-center rounded-t-md rounded-b-sm border border-[#D4A34C]/65 bg-[#1E1E26] text-[10px]">
                              ۲
                            </span>
                            <span>آزاد</span>
                          </div>
                          <div className="flex flex-col items-center gap-1.5 text-[#D4A34C]">
                            <span className="flex h-6 w-6 items-center justify-center rounded-t-md rounded-b-sm border border-[#F0C975] bg-[#D4A34C] text-[#0E0E11]">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                            <span>انتخاب شما</span>
                          </div>
                          <div className="flex flex-col items-center gap-1.5 text-[#7A756B]">
                            <span className="flex h-6 w-6 items-center justify-center rounded-t-md rounded-b-sm border border-white/10 bg-[#101014]">
                              <X className="h-3.5 w-3.5" />
                            </span>
                            <span>رزروشده</span>
                          </div>
                        </div>

                        <ul className="space-y-2 text-[11px] leading-relaxed text-[#C8C1B4]">
                          <li className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A34C]" />
                            <span>در هر سفارش می‌توانید بین ۱ تا ۶ صندلی آزاد را همزمان انتخاب کنید.</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A34C]" />
                            <span>
                              ابزار <strong className="text-[#F5F2EB]">انتخاب صندلی کنار هم</strong> نزدیک‌ترین ردیف به مرکز صحنه بدون فاصله راهرو را پیدا می‌کند.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A34C]" />
                            <span>
                              با انتخاب ۳ صندلی یا بیشتر، کد تخفیف گروهی <strong className="font-mono text-[#F2CF88]">GROUP15</strong> قابل اعمال است.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A34C]" />
                            <span>
                              لینک دعوت دوستان دقیقاً همین اجرا، سانس و صندلی‌ها را برای آن‌ها باز می‌کند.
                            </span>
                          </li>
                        </ul>

                        <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#111115] px-3 py-2 text-[11px]">
                          <span className="text-[#9E978B]">نسبت اشغال سانس فعلی</span>
                          <span className="tabular-nums font-semibold text-[#F5F2EB]">
                            {toPersianDigits(
                              Math.round((bookedSeats.length / Math.max(1, allSeats.length)) * 100),
                            )}
                            ٪ تکمیل
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <p className="mt-1 text-xs text-[#9E978B]">
              {performance.venue} · {performance.hallName} · {performance.directorOrMaestro}
            </p>
            <ConcertShareButtons performance={performance} variant="bar" className="mt-3" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
            {performance.sessions.map((session) => {
              const active = session.id === selectedSessionId;
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => onChangeSession(session.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#D4A34C] text-[#0E0E11]'
                      : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  {session.dateLabel} · {toPersianDigits(session.timeLabel)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Hall Row & Column Configurator (Live Preview) */}
        {(layoutOpen || isCustomPreview) && (
          <div className="mb-6 space-y-2">
            {layoutOpen && (
              <SeatLayoutConfigurator
                value={activeLayout}
                onChange={(next) => {
                  const normalized = normalizeSeatLayout(next);
                  setPreviewLayout(normalized);
                  const pruned = selectedSeats.filter((s) =>
                    isValidSeatIdForLayout(s, normalized),
                  );
                  if (pruned.length !== selectedSeats.length) {
                    onSetSeats(pruned);
                  }
                }}
                compact
                onReset={
                  isCustomPreview
                    ? () => {
                        setPreviewLayout(null);
                        onSetSeats(
                          selectedSeats.filter((s) => isValidSeatIdForLayout(s, officialLayout)),
                        );
                      }
                    : undefined
                }
                resetLabel="بازگشت به چیدمان رسمی"
              />
            )}
            {isCustomPreview && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <span>
                  {layoutMetrics.isBlockMode
                    ? `در حال مشاهده پیش‌نمایش چیدمان بلوکی سفارشی (${toPersianDigits(layoutMetrics.blockCount)} بلوک · ${toPersianDigits(layoutMetrics.totalSeats)} صندلی). برای ثبت دائمی روی یک اجرا از داشبورد برگزارکننده استفاده کنید.`
                    : `در حال مشاهده پیش‌نمایش چیدمان سفارشی (${toPersianDigits(activeLayout.rows)} ردیف × ${toPersianDigits(layoutMetrics.maxColumns)} ستون · ${toPersianDigits(layoutMetrics.totalSeats)} صندلی). برای ثبت دائمی روی یک اجرا از داشبورد برگزارکننده استفاده کنید.`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewLayout(null);
                    onSetSeats(
                      selectedSeats.filter((s) => isValidSeatIdForLayout(s, officialLayout)),
                    );
                  }}
                  className="shrink-0 whitespace-nowrap rounded-md border border-amber-300/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/25"
                >
                  بازگشت به چیدمان رسمی
                </button>
              </div>
            )}
          </div>
        )}

        {/* Interactive Seat Legend, Tier Breakdown Filter & Price Range Histogram */}
        <div className="mb-6 space-y-4 rounded-xl border border-white/10 bg-[#16161C]/90 p-4 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
          {/* Top Row: Interactive Tier Breakdown Filter + Seat State Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={legendTierFilter === 'all'}
                onClick={() => setLegendTierFilter('all')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-all duration-150 ${
                  legendTierFilter === 'all'
                    ? 'border-[#D4A34C] bg-[#D4A34C]/20 text-[#F5DFB0]'
                    : 'border-white/10 bg-[#1E1E26] text-[#B8B2A6] hover:border-white/25 hover:text-[#F5F2EB]'
                }`}
              >
                <span>همه ترازها</span>
                <span className="tabular-nums text-[10px] opacity-80">
                  ({toPersianDigits(allSeats.length - bookedSeats.length)})
                </span>
              </button>

              {(
                [
                  {
                    tier: 'vip' as SeatTier,
                    label: 'جایگاه ویژه',
                    num: '۱',
                    swatch: 'border-[#D4A34C]/75 bg-[#2A2316] text-[#F2CF88]',
                    activeClass: 'border-[#D4A34C] bg-[#2B2314] text-[#F5E1B5] shadow-[0_0_12px_-4px_rgba(212,163,76,0.5)]',
                    barColor: '#E5BA68',
                  },
                  {
                    tier: 'standard' as SeatTier,
                    label: 'همکف',
                    num: '۴',
                    swatch: 'border-white/25 bg-[#1E1E26] text-[#F5F2EB]',
                    activeClass: 'border-[#D4A34C]/80 bg-[#24221E] text-[#F5F2EB] shadow-[0_0_12px_-4px_rgba(212,163,76,0.35)]',
                    barColor: '#C8C1B4',
                  },
                  {
                    tier: 'balcony' as SeatTier,
                    label: 'بالکن',
                    num: '۸',
                    swatch: 'border-sky-400/50 bg-[#182430] text-sky-200',
                    activeClass: 'border-sky-400 bg-[#172634] text-sky-100 shadow-[0_0_12px_-4px_rgba(56,189,248,0.45)]',
                    barColor: '#38BDF8',
                  },
                ] as const
              ).map((item) => {
                const stat = tierStats[item.tier];
                const isSelectedFilter = legendTierFilter === item.tier;
                const price = performance.pricing[item.tier];
                const freePct = stat.total > 0 ? Math.round((stat.free / stat.total) * 100) : 0;

                return (
                  <button
                    key={item.tier}
                    type="button"
                    aria-pressed={isSelectedFilter}
                    onMouseEnter={() => setHoveredHistTier(item.tier)}
                    onMouseLeave={() => setHoveredHistTier(null)}
                    onClick={() =>
                      setLegendTierFilter((prev) => (prev === item.tier ? 'all' : item.tier))
                    }
                    className={`group flex flex-col gap-1 rounded-lg border px-2.5 py-1.5 text-right transition-all duration-150 ${
                      isSelectedFilter
                        ? item.activeClass
                        : 'border-white/10 bg-[#1D1D24] text-[#D0C9BC] hover:border-white/25 hover:text-[#F5F2EB]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] font-bold ${item.swatch}`}
                      >
                        {item.num}
                      </span>
                      <span className="text-[11px] font-medium whitespace-nowrap">
                        {item.label}
                      </span>
                      <span className="tabular-nums text-[10px] text-[#D4A34C]">
                        {formatToman(price)}
                      </span>
                      <span className="tabular-nums text-[10px] text-emerald-300/90">
                        {toPersianDigits(stat.free)}/{toPersianDigits(stat.total)}
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 100 3"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="h-[3px] w-full overflow-hidden rounded-full bg-white/10"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={freePct}
                        height={3}
                        rx={1.5}
                        fill={item.barColor}
                        className="hist-bar-rect"
                      />
                    </svg>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-1.5 text-[#D4A34C]">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#D4A34C] text-[#0E0E11]">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span>انتخاب شما</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#7A756B]">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/10 bg-[#121216] text-[#7A756B]">
                  <X className="h-3.5 w-3.5" />
                </span>
                <span>رزروشده</span>
              </div>
            </div>
          </div>

          {/* Bottom Row: Interactive Price Range Histogram + Max Price Filter Slider */}
          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-3.5 md:grid-cols-12 md:items-center">
            {/* SVG Price Histogram */}
            <div className="md:col-span-6">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#C8C1B4]">توزیع قیمت و ظرفیت آزاد</span>
                <span className="tabular-nums text-[#9E978B]">
                  {(() => {
                    const activeBucket = hoveredHistTier
                      ? priceHistogram.buckets.find((b) => b.tier === hoveredHistTier)
                      : null;
                    if (!activeBucket) {
                      return `${toPersianDigits(matchingFreeCount)} صندلی مطابق فیلتر`;
                    }
                    return `${activeBucket.label}: ${toPersianDigits(activeBucket.free)} آزاد · ${toPersianDigits(activeBucket.occupancyPct)}٪ اشغال`;
                  })()}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-white/10 bg-[#101015] px-3 pb-2 pt-3">
                {priceHistogram.buckets.map((bucket) => {
                  const totalH = Math.max(10, Math.round((bucket.total / priceHistogram.maxTotal) * 36));
                  const freeH =
                    bucket.free > 0
                      ? Math.max(4, Math.round((bucket.free / priceHistogram.maxTotal) * 36))
                      : 0;
                  const inTier = legendTierFilter === 'all' || legendTierFilter === bucket.tier;
                  const inPrice = bucket.price <= effectiveMaxPrice;
                  const isActiveBar = inTier && inPrice;
                  const barFill =
                    bucket.tier === 'vip'
                      ? '#E5BA68'
                      : bucket.tier === 'balcony'
                        ? '#38BDF8'
                        : '#C8C1B4';

                  return (
                    <button
                      key={bucket.tier}
                      type="button"
                      onClick={() =>
                        setLegendTierFilter((prev) => (prev === bucket.tier ? 'all' : bucket.tier))
                      }
                      onMouseEnter={() => setHoveredHistTier(bucket.tier)}
                      onMouseLeave={() => setHoveredHistTier(null)}
                      aria-label={`فیلتر ${bucket.label} - ${formatToman(bucket.price)} - ${toPersianDigits(bucket.free)} صندلی آزاد`}
                      aria-pressed={legendTierFilter === bucket.tier}
                      className="hist-bar-btn group flex flex-col items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A34C]/60"
                    >
                      <svg
                        viewBox="0 0 60 56"
                        className="h-14 w-full max-w-[78px] overflow-visible"
                        aria-hidden="true"
                      >
                        <rect
                          x={8}
                          y={54 - totalH}
                          width={44}
                          height={totalH}
                          rx={4}
                          fill="rgba(255,255,255,0.09)"
                        />
                        {freeH > 0 && (
                          <rect
                            x={8}
                            y={54 - freeH}
                            width={44}
                            height={freeH}
                            rx={4}
                            fill={barFill}
                            opacity={isActiveBar ? 0.92 : 0.22}
                            className="hist-bar-rect"
                          />
                        )}
                        <text
                          x={30}
                          y={Math.max(11, 54 - totalH - 5)}
                          textAnchor="middle"
                          fontSize="10"
                          fill={isActiveBar ? '#F5F2EB' : '#6E695F'}
                          className="tabular-nums font-semibold"
                        >
                          {toPersianDigits(bucket.free)}
                        </text>
                      </svg>
                      <span
                        className={`text-[10px] font-medium transition-colors ${
                          isActiveBar ? 'text-[#E5DFD3]' : 'text-[#6E695F]'
                        }`}
                      >
                        {bucket.label}
                      </span>
                      <span
                        className={`tabular-nums text-[9px] transition-colors ${
                          isActiveBar ? 'text-[#D4A34C]' : 'text-[#5A564E]'
                        }`}
                      >
                        {formatToman(bucket.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Max Price Range Filter Slider */}
            <div className="space-y-2.5 md:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="seat-max-price-slider"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C8C1B4]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#D4A34C]" />
                  <span>سقف قیمت صندلی</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-xs font-bold text-[#E5BA68]">
                    {formatToman(effectiveMaxPrice)}
                  </span>
                  {hasLegendFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setLegendTierFilter('all');
                        setMaxPriceFilter(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#1F1F27] px-2 py-0.5 text-[10px] font-medium text-[#D0C9BC] transition-colors hover:border-[#D4A34C]/60 hover:text-[#F5F2EB]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>بازنشانی</span>
                    </button>
                  )}
                </div>
              </div>

              <input
                id="seat-max-price-slider"
                type="range"
                min={priceHistogram.minPrice}
                max={priceHistogram.maxPrice}
                step={10000}
                value={effectiveMaxPrice}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setMaxPriceFilter(next >= priceHistogram.maxPrice ? null : next);
                }}
                aria-label="فیلتر سقف قیمت صندلی"
                className="price-range-slider w-full"
              />

              <div className="flex items-center justify-between text-[10px] text-[#9E978B]">
                <span className="tabular-nums">از {formatToman(priceHistogram.minPrice)}</span>
                <span className="tabular-nums text-[#C8C1B4]">
                  نمایش {toPersianDigits(matchingFreeCount)} صندلی آزاد
                </span>
                <span className="tabular-nums">تا {formatToman(priceHistogram.maxPrice)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Group Adjacent Seat Auto-Finder Toolbar */}
        <div className="mb-6 rounded-xl border border-[#D4A34C]/25 bg-[#191714] p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/15 text-[#D4A34C]">
                <Users className="h-4 w-4" />
              </span>
              <div>
                <h4 className="text-xs font-bold text-[#F5F2EB]">
                  انتخاب سریع صندلی‌های مجاور برای دوستان
                </h4>
                <p className="text-[11px] text-[#9E978B]">
                  بهترین ردیف آزاد کنار هم (بدون فاصله راهرو در اولویت) به‌صورت خودکار انتخاب می‌شود
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1 text-[11px]">
                {[2, 3, 4, 5, 6].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setGroupSize(cnt)}
                    className={`tabular-nums rounded-md px-2.5 py-1 font-medium transition-colors ${
                      groupSize === cnt
                        ? 'bg-[#D4A34C] text-[#0E0E11]'
                        : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {toPersianDigits(cnt)} نفر
                  </button>
                ))}
              </div>

              <select
                aria-label="انتخاب تراز صندلی‌های مجاور"
                value={groupTierPref}
                onChange={(e) => setGroupTierPref(e.target.value as TierFilter)}
                className="rounded-lg border border-white/15 bg-[#0E0E11] px-2.5 py-1.5 text-xs text-[#E5DFD3] focus:border-[#D4A34C] focus:outline-none"
              >
                <option value="any">هر تراز</option>
                <option value="vip">ویژه (VIP)</option>
                <option value="standard">همکف</option>
                <option value="balcony">بالکن</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  const rowCandidates: { seats: SeatItem[]; score: number }[] = [];

                  if (layoutMetrics.isBlockMode && activeLayout.blocks) {
                    const tierRank: Record<SeatTier, number> = { vip: 0, standard: 1, balcony: 2 };
                    activeLayout.blocks.forEach((blk, idx) => {
                      const blockIndex = idx + 1;
                      if (groupTierPref !== 'any' && blk.tier !== groupTierPref) return;
                      for (let row = 1; row <= blk.rows; row++) {
                        const rowSeats = allSeats
                          .filter((s) => s.blockIndex === blockIndex && s.row === row)
                          .sort((a, b) => a.number - b.number);
                        const mid = (rowSeats.length + 1) / 2;
                        for (let start = 0; start <= rowSeats.length - groupSize; start++) {
                          const slice = rowSeats.slice(start, start + groupSize);
                          if (slice.some((s) => bookedSet.has(s.id))) continue;
                          const avgPos =
                            slice.reduce((acc, s) => acc + s.number, 0) / slice.length;
                          const centerDist = Math.abs(avgPos - mid);
                          const score = tierRank[blk.tier] * 40 + row * 1.5 + centerDist;
                          rowCandidates.push({ seats: slice, score });
                        }
                      }
                    });
                  } else {
                    const aisleCol = activeLayout.aisleAfterColumn;

                    for (let row = 1; row <= activeLayout.rows; row++) {
                      const { tier } = getRowTier(row, activeLayout);
                      if (groupTierPref !== 'any' && tier !== groupTierPref) continue;
                      const rowSeats = allSeats
                        .filter((s) => s.row === row)
                        .sort((a, b) => a.number - b.number);
                      const mid = (rowSeats.length + 1) / 2;

                      for (let start = 0; start <= rowSeats.length - groupSize; start++) {
                        const slice = rowSeats.slice(start, start + groupSize);
                        if (slice.some((s) => bookedSet.has(s.id))) continue;
                        const sameWing =
                          slice.every((s) => s.number <= aisleCol) ||
                          slice.every((s) => s.number > aisleCol);
                        const avgPos =
                          slice.reduce((acc, s) => acc + s.number, 0) / slice.length;
                        const centerDist = Math.abs(avgPos - mid);
                        const score = (sameWing ? 0 : 100) + centerDist + row * 0.2;
                        rowCandidates.push({ seats: slice, score });
                      }
                    }
                  }

                  if (rowCandidates.length === 0) {
                    setAdjacentNotice({
                      type: 'err',
                      text: `در حال حاضر ${toPersianDigits(groupSize)} صندلی کنار هم در این تراز موجود نیست. تراز «هر تراز» یا تعداد کمتر را امتحان کنید.`,
                    });
                    return;
                  }

                  rowCandidates.sort((a, b) => a.score - b.score);
                  const best = rowCandidates[0].seats;
                  onSetSeats(best.map((s) => s.id));
                  setInviteOpen(true);
                  const first = best[0];
                  const last = best[best.length - 1];
                  const blockPrefix = first.blockName ? `${first.blockName} · ` : '';
                  setAdjacentNotice({
                    type: 'ok',
                    text: `${toPersianDigits(groupSize)} صندلی کنار هم در ${blockPrefix}ردیف ${first.rowLabel} (شماره ${toPersianDigits(first.number)} تا ${toPersianDigits(last.number)}) انتخاب شد.${groupSize >= 3 ? ' کد تخفیف گروهی GROUP15 فعال است!' : ''}`,
                  });
                }}
                className="btn-gold-modern inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-bold text-[#0E0E11]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>انتخاب صندلی کنار هم</span>
              </button>
            </div>
          </div>

          {adjacentNotice && (
            <p
              className={`mt-2.5 text-[11px] font-medium ${
                adjacentNotice.type === 'ok' ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {adjacentNotice.text}
            </p>
          )}
        </div>

        {/* Modern Architectural Stage Arc & Ambient Spotlight */}
        <div className="relative mb-9 flex flex-col items-center">
          <div
            aria-hidden="true"
            className="stage-beam pointer-events-none absolute -top-2 h-24 w-full max-w-xl rounded-b-full bg-gradient-to-b from-[#D4A34C]/22 via-[#D4A34C]/6 to-transparent blur-xl"
          />
          <div className="relative h-12 w-full max-w-xl overflow-hidden">
            <div className="stage-shimmer relative mx-auto h-24 w-full overflow-hidden rounded-t-[100%] border-t-2 border-[#E8BE6E] bg-gradient-to-b from-[#D4A34C]/28 via-[#D4A34C]/8 to-transparent shadow-[0_-6px_28px_rgba(212,163,76,0.38)]" />
            <div className="pointer-events-none mx-auto -mt-[86px] h-20 w-[84%] rounded-t-[100%] border-t border-[#F5DFB0]/35" />
          </div>
          <span className="-mt-1 text-xs font-semibold tracking-wide text-[#E8BE6E]">
            صحنه اجرا (سن تالار)
          </span>
        </div>

        {/* Seat Matrix Scroll Wrapper */}
        <div className="overflow-x-auto px-2 py-3">
          {(() => {
            const renderSeatButton = (seat: SeatItem) => {
              const tier = seat.tier;
              const isBooked = bookedSet.has(seat.id);
              const isSelected = selectedSet.has(seat.id);
              const tierBorder =
                tier === 'vip'
                  ? 'border-[#D4A34C]/65'
                  : tier === 'balcony'
                    ? 'border-sky-400/40'
                    : 'border-white/25';

              const matchesLegendFilter =
                (legendTierFilter === 'all' || seat.tier === legendTierFilter) &&
                (maxPriceFilter === null || seat.price <= maxPriceFilter);
              const matchesGuideSpotlight =
                guideHighlightTier === null || tier === guideHighlightTier;

              const isDimmedByFilter =
                !isSelected &&
                ((guideHighlightTier !== null && !matchesGuideSpotlight) ||
                  (hasLegendFilter && !matchesLegendFilter));
              const isHighlightedByFilter =
                !isBooked &&
                !isSelected &&
                ((guideHighlightTier !== null && matchesGuideSpotlight) ||
                  (hasLegendFilter && matchesLegendFilter));

              const isAdjacentToHover =
                !isBooked &&
                !isSelected &&
                hoveredSeat !== null &&
                !bookedSet.has(hoveredSeat.id) &&
                hoveredSeat.rowLabel === seat.rowLabel &&
                hoveredSeat.blockId === seat.blockId &&
                Math.abs(hoveredSeat.number - seat.number) === 1;

              const blockPrefix = seat.blockName ? `${seat.blockName} ` : '';
              return (
                <button
                  key={seat.id}
                  type="button"
                  disabled={isBooked}
                  onClick={() => handleSeatClick(seat)}
                  onMouseEnter={() => setHoveredSeat(seat)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  onFocus={() => setHoveredSeat(seat)}
                  onBlur={() => setHoveredSeat(null)}
                  aria-pressed={isSelected}
                  aria-label={`${blockPrefix}ردیف ${seat.rowLabel} صندلی ${toPersianDigits(seat.number)} - ${seat.tierLabel} - ${
                    isBooked
                      ? 'رزروشده'
                      : isSelected
                        ? 'انتخاب‌شده'
                        : formatToman(seat.price)
                  }`}
                  className={`seat-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-t-lg rounded-b-sm border text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A34C]/60 ${
                    isDimmedByFilter ? 'opacity-25' : ''
                  } ${
                    isHighlightedByFilter
                      ? tier === 'balcony'
                        ? 'ring-2 ring-sky-400/70'
                        : 'ring-2 ring-[#D4A34C]/70'
                      : ''
                  } ${isAdjacentToHover ? 'seat-btn-neighbor' : ''} ${
                    isBooked
                      ? 'cursor-not-allowed border-white/10 bg-[#101014] text-[#4E4A43]'
                      : isSelected
                        ? 'seat-btn-selected border-[#F0C975] bg-[#D4A34C] font-bold text-[#0E0E11]'
                        : `seat-btn-available seat-tier-${tier} ${tierBorder} bg-[#1E1E26] text-[#D0C9BC] hover:text-[#F5F2EB]`
                  }`}
                >
                  {isBooked ? (
                    <X className="h-3.5 w-3.5" />
                  ) : isSelected ? (
                    <Check className="seat-check-pop h-3.5 w-3.5" />
                  ) : (
                    <span className="tabular-nums">
                      {toPersianDigits(seat.number)}
                    </span>
                  )}
                </button>
              );
            };

            if (layoutMetrics.isBlockMode && activeLayout.blocks) {
              const tierOrder: SeatTier[] = ['vip', 'standard', 'balcony'];
              const tierStyles: Record<
                SeatTier,
                { card: string; badge: string; divider: string }
              > = {
                vip: {
                  card: 'border-[#D4A34C]/40 bg-[#181511]/90',
                  badge: 'border-[#D4A34C]/40 bg-[#D4A34C]/15 text-[#F2CF88]',
                  divider: 'text-[#F2CF88]',
                },
                standard: {
                  card: 'border-white/15 bg-[#13131A]/90',
                  badge: 'border-white/15 bg-white/10 text-[#E5DFD3]',
                  divider: 'text-[#B8B2A6]',
                },
                balcony: {
                  card: 'border-sky-400/35 bg-[#111720]/90',
                  badge: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
                  divider: 'text-sky-300',
                },
              };

              return (
                <div
                  key={`${performance.id}-${selectedSessionId}-blocks-${activeLayout.blocks.length}-${layoutMetrics.totalSeats}`}
                  className="mx-auto w-full space-y-6"
                >
                  {tierOrder.map((tierKey) => {
                    const blocksInTier = activeLayout.blocks!
                      .map((blk, idx) => ({ blk, blockIndex: idx + 1 }))
                      .filter((entry) => entry.blk.tier === tierKey);
                    if (blocksInTier.length === 0) return null;
                    const style = tierStyles[tierKey];

                    return (
                      <div key={tierKey} className="space-y-3">
                        <div className={`flex items-center gap-3 text-[11px] font-medium ${style.divider}`}>
                          <div className="h-px flex-1 bg-white/10" />
                          <span>
                            {TIER_LABELS[tierKey]} · {toPersianDigits(blocksInTier.length)} بلوک
                          </span>
                          <div className="h-px flex-1 bg-white/10" />
                        </div>

                        <div className="flex flex-wrap items-start justify-center gap-5">
                          {blocksInTier.map(({ blk, blockIndex }, bandIdx) => {
                            const blkSeats = allSeats.filter((s) => s.blockIndex === blockIndex);
                            const blkFree = blkSeats.filter((s) => !bookedSet.has(s.id)).length;
                            const animIdx = Math.min(9, bandIdx);

                            return (
                              <div
                                key={`${blk.id}-${blockIndex}`}
                                className={`seat-row-reveal seat-row-${animIdx} rounded-2xl border p-3.5 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)] ${style.card}`}
                              >
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${style.badge}`}
                                    >
                                      {blk.name}
                                    </span>
                                    <span className="tabular-nums text-[10px] text-[#9E978B]">
                                      {toPersianDigits(blk.rows)} ردیف × {toPersianDigits(blk.columns)} ستون
                                    </span>
                                  </div>
                                  <span className="tabular-nums text-[10px] font-medium text-emerald-300">
                                    {toPersianDigits(blkFree)} آزاد از {toPersianDigits(blkSeats.length)}
                                  </span>
                                </div>

                                <div className="space-y-1.5">
                                  {/* Block Column Headers */}
                                  <div className="flex items-center gap-2 text-[10px] text-[#9E978B]">
                                    <span className="w-7 shrink-0" />
                                    <div className="flex items-center gap-1.5">
                                      {Array.from({ length: blk.columns }, (_, colIdx) => (
                                        <span
                                          key={colIdx}
                                          className="inline-flex h-4 w-8 shrink-0 items-center justify-center tabular-nums"
                                        >
                                          س{toPersianDigits(colIdx + 1)}
                                        </span>
                                      ))}
                                    </div>
                                  </div>

                                  {Array.from({ length: blk.rows }, (_, rowIdx) => {
                                    const rowNumber = rowIdx + 1;
                                    const rowLabel =
                                      ROW_PERSIAN_LABELS[rowIdx] ?? toPersianDigits(rowNumber);
                                    const rowSeats = blkSeats
                                      .filter((s) => s.row === rowNumber)
                                      .sort((a, b) => a.number - b.number);
                                    return (
                                      <div
                                        key={rowNumber}
                                        className="relative flex items-center gap-2 hover:z-30 focus-within:z-30"
                                      >
                                        <span className="w-7 shrink-0 text-[10px] font-medium text-[#9E978B]">
                                          ر{rowLabel}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                          {rowSeats.map((seat) => renderSeatButton(seat))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            }

            return (
              <div
                key={`${performance.id}-${selectedSessionId}-${activeLayout.rows}-${layoutMetrics.maxColumns}-${activeLayout.aisleAfterColumn}`}
                className="mx-auto min-w-[540px] w-fit space-y-2.5"
              >
                {/* Column Numbers Header */}
                <div className="flex items-center justify-between gap-3 pb-1 text-[10px] font-medium text-[#9E978B]">
                  <span className="w-16 shrink-0">ردیف</span>
                  <div className="flex flex-1 items-center justify-center gap-6">
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: activeLayout.aisleAfterColumn }, (_, idx) => (
                        <span
                          key={idx}
                          className="inline-flex h-5 w-8 items-center justify-center tabular-nums text-[#B8B2A6]"
                        >
                          س{toPersianDigits(idx + 1)}
                        </span>
                      ))}
                    </div>
                    <div className="h-3 w-px bg-white/10" aria-hidden="true" />
                    <div className="flex items-center gap-1.5">
                      {Array.from(
                        { length: Math.max(0, layoutMetrics.maxColumns - activeLayout.aisleAfterColumn) },
                        (_, idx) => {
                          const colNum = activeLayout.aisleAfterColumn + idx + 1;
                          return (
                            <span
                              key={colNum}
                              className="inline-flex h-5 w-8 items-center justify-center tabular-nums text-[#B8B2A6]"
                            >
                              س{toPersianDigits(colNum)}
                            </span>
                          );
                        },
                      )}
                    </div>
                  </div>
                  <span className="w-16 shrink-0 text-left">تعداد</span>
                </div>

                {Array.from({ length: activeLayout.rows }, (_, rowIdx) => {
                  const rowNumber = rowIdx + 1;
                  const rowLabel = ROW_PERSIAN_LABELS[rowIdx] ?? toPersianDigits(rowNumber);
                  const rowSeats = allSeats.filter((s) => s.row === rowNumber);
                  const seatByCol = new Map(rowSeats.map((s) => [s.number, s]));
                  const rightColIndices = Array.from(
                    { length: activeLayout.aisleAfterColumn },
                    (_, idx) => idx + 1,
                  );
                  const leftColIndices = Array.from(
                    { length: Math.max(0, layoutMetrics.maxColumns - activeLayout.aisleAfterColumn) },
                    (_, idx) => activeLayout.aisleAfterColumn + idx + 1,
                  );
                  const standardStartRow = activeLayout.tierRows.vip + 1;
                  const balconyStartRow =
                    activeLayout.tierRows.vip + activeLayout.tierRows.standard + 1;
                  const rowAnimIdx = Math.min(9, rowIdx);

                  return (
                    <div
                      key={rowNumber}
                      className={`seat-row-reveal seat-row-${rowAnimIdx} relative hover:z-30 focus-within:z-30`}
                    >
                      {activeLayout.tierRows.standard > 0 && rowNumber === standardStartRow && (
                        <div className="my-3 flex items-center gap-3 text-[11px] text-[#9E978B]">
                          <div className="h-px flex-1 bg-white/10" />
                          <span>بخش همکف استاندارد</span>
                          <div className="h-px flex-1 bg-white/10" />
                        </div>
                      )}
                      {activeLayout.tierRows.balcony > 0 && rowNumber === balconyStartRow && (
                        <div className="my-3 flex items-center gap-3 text-[11px] text-[#9E978B]">
                          <div className="h-px flex-1 bg-white/10" />
                          <span>بخش بالکن طبقه اول</span>
                          <div className="h-px flex-1 bg-white/10" />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <span className="w-16 shrink-0 text-xs font-medium text-[#9E978B]">
                          ردیف {rowLabel}
                        </span>

                        <div className="flex flex-1 items-center justify-center gap-6">
                          {/* Right Wing */}
                          <div className="flex items-center gap-1.5">
                            {rightColIndices.map((colNum) => {
                              const seat = seatByCol.get(colNum);
                              return seat ? (
                                renderSeatButton(seat)
                              ) : (
                                <span
                                  key={`empty-r-${rowNumber}-${colNum}`}
                                  className="h-8 w-8 shrink-0"
                                  aria-hidden="true"
                                />
                              );
                            })}
                          </div>

                          {/* Central Aisle */}
                          <div className="h-5 w-px bg-white/10" aria-hidden="true" />

                          {/* Left Wing */}
                          <div className="flex items-center gap-1.5">
                            {leftColIndices.map((colNum) => {
                              const seat = seatByCol.get(colNum);
                              return seat ? (
                                renderSeatButton(seat)
                              ) : (
                                <span
                                  key={`empty-l-${rowNumber}-${colNum}`}
                                  className="h-8 w-8 shrink-0"
                                  aria-hidden="true"
                                />
                              );
                            })}
                          </div>
                        </div>

                        <span className="tabular-nums w-16 shrink-0 text-left text-[11px] text-[#9E978B]">
                          {toPersianDigits(rowSeats.length)} صندلی
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* Column Seat-Count Footer */}
                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5 text-[10px] text-[#9E978B]">
                  <span className="w-16 shrink-0 font-medium">ستون‌ها</span>
                  <div className="flex flex-1 items-center justify-center gap-6">
                    <div className="flex items-center gap-1.5">
                      {layoutMetrics.seatsPerColumn
                        .slice(0, activeLayout.aisleAfterColumn)
                        .map((cnt, idx) => (
                          <span
                            key={idx}
                            title={`تعداد صندلی در ستون ${toPersianDigits(idx + 1)}`}
                            className="inline-flex h-5 w-8 items-center justify-center rounded bg-[#1A1A22] tabular-nums text-[#E5BA68]"
                          >
                            {toPersianDigits(cnt)}
                          </span>
                        ))}
                    </div>
                    <div className="h-3 w-px bg-white/10" aria-hidden="true" />
                    <div className="flex items-center gap-1.5">
                      {layoutMetrics.seatsPerColumn
                        .slice(activeLayout.aisleAfterColumn)
                        .map((cnt, idx) => (
                          <span
                            key={idx}
                            title={`تعداد صندلی در ستون ${toPersianDigits(activeLayout.aisleAfterColumn + idx + 1)}`}
                            className="inline-flex h-5 w-8 items-center justify-center rounded bg-[#1A1A22] tabular-nums text-[#E5BA68]"
                          >
                            {toPersianDigits(cnt)}
                          </span>
                        ))}
                    </div>
                  </div>
                  <span className="tabular-nums w-16 shrink-0 text-left font-semibold text-[#F5F2EB]">
                    کل: {toPersianDigits(layoutMetrics.totalSeats)}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Hover Status Bar */}
        <div
          className={`mt-5 flex min-h-[42px] items-center justify-between gap-3 rounded-xl border px-4 py-2 text-xs backdrop-blur-sm transition-all duration-200 ${
            limitNotice
              ? 'border-amber-400/40 bg-amber-500/10'
              : hoveredSeat
                ? bookedSet.has(hoveredSeat.id)
                  ? 'border-white/15 bg-[#15151B]/95'
                  : hoveredSeat.tier === 'vip'
                    ? 'border-[#D4A34C]/45 bg-[#201B14]/90 shadow-[0_8px_24px_-16px_rgba(212,163,76,0.55)]'
                    : hoveredSeat.tier === 'balcony'
                      ? 'border-sky-400/40 bg-[#131C26]/90 shadow-[0_8px_24px_-16px_rgba(56,189,248,0.45)]'
                      : 'border-white/25 bg-[#1C1C24]/95'
                : 'border-white/10 bg-[#1A1A22]/85'
          }`}
        >
          {limitNotice ? (
            <span key="limit" className="animate-slide-up font-medium text-amber-400">
              {limitNotice}
            </span>
          ) : hoveredSeat ? (
            <div
              key={hoveredSeat.id}
              className="animate-slide-up flex flex-wrap items-center gap-2 text-[#E5DFD3]"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                  bookedSet.has(hoveredSeat.id)
                    ? 'bg-[#5A554C]'
                    : selectedSet.has(hoveredSeat.id)
                      ? 'bg-[#F0C975] shadow-[0_0_8px_rgba(240,201,117,0.85)]'
                      : hoveredSeat.tier === 'balcony'
                        ? 'bg-sky-400'
                        : 'bg-[#D4A34C]'
                }`}
              />
              <span className="font-medium text-[#F5F2EB]">
                {hoveredSeat.blockName ? `${hoveredSeat.blockName} · ` : ''}ردیف{' '}
                {hoveredSeat.rowLabel} · صندلی {toPersianDigits(hoveredSeat.number)}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span
                className={
                  hoveredSeat.tier === 'balcony' ? 'text-sky-300' : 'text-[#E5BA68]'
                }
              >
                {hoveredSeat.tierLabel}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="tabular-nums font-semibold">
                {bookedSet.has(hoveredSeat.id)
                  ? 'قبلاً رزرو شده است'
                  : formatToman(hoveredSeat.price)}
              </span>
              {!bookedSet.has(hoveredSeat.id) && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-[#F2CF88]">
                  {selectedSet.has(hoveredSeat.id) ? 'کلیک برای لغو' : 'کلیک برای انتخاب'}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[#9E978B]">
              برای انتخاب یا لغو، روی صندلی‌های آزاد سالن کلیک کنید (حداکثر ۶ صندلی).
            </span>
          )}

          <span className="tabular-nums hidden shrink-0 text-[#9E978B] sm:inline">
            ظرفیت آزاد سانس: {toPersianDigits(allSeats.length - bookedSeats.length)} صندلی
          </span>
        </div>
      </div>

      {/* Left Column (RTL Sidebar): Contiguous Order Summary */}
      <aside className="summary-surface rounded-2xl border border-white/10 p-6 lg:sticky lg:top-24 lg:col-span-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h4 className="text-base font-semibold text-[#F5F2EB]">خلاصه سفارش شما</h4>
          {selectedSeats.length > 0 && (
            <button
              type="button"
              onClick={onClearSeats}
              className="inline-flex items-center gap-1 text-xs text-[#9E978B] transition-colors hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>پاک کردن</span>
            </button>
          )}
        </div>

        <div className="mt-4 space-y-1.5 text-xs text-[#B8B2A6]">
          <div className="font-medium text-[#F5F2EB]">{performance.title}</div>
          <div>
            {performance.venue} · {activeSession?.dateLabel}
          </div>
          <div className="tabular-nums">
            ساعت {toPersianDigits(activeSession?.timeLabel ?? performance.timeLabel)}
          </div>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4">
          {selectedSeatObjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/15 bg-[#111115] px-4 py-8 text-center text-xs text-[#9E978B]">
              هنوز صندلی انتخاب نکرده‌اید. از نقشه سالن صندلی مورد نظر را انتخاب کنید.
            </div>
          ) : (
            <ul className="max-h-60 space-y-2.5 overflow-y-auto pl-1">
              {selectedSeatObjects.map((seat) => (
                <li
                  key={seat.id}
                  className="order-item-enter flex items-center justify-between rounded-xl border border-white/10 bg-[#1C1C24] px-3 py-2.5 text-xs transition-all duration-150 hover:border-[#D4A34C]/40 hover:bg-[#22222C]"
                >
                  <div>
                    <div className="font-semibold text-[#F5F2EB]">
                      {seat.blockName ? `${seat.blockName} · ` : ''}ردیف {seat.rowLabel} · صندلی{' '}
                      {toPersianDigits(seat.number)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#9E978B]">{seat.tierLabel}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-medium text-[#D4A34C]">
                      {formatToman(seat.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleSeat(seat.id)}
                      aria-label={`حذف صندلی ${seat.id}`}
                      className="rounded p-1 text-[#9E978B] hover:bg-white/10 hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* VIP Lounge Hospitality Package Toggle */}
        <div
          className={`mt-5 rounded-xl border p-4 transition-all duration-200 ${
            vipLoungeEnabled
              ? 'border-[#D4A34C]/70 bg-gradient-to-br from-[#231D12] via-[#191713] to-[#141418] shadow-[0_10px_28px_-14px_rgba(212,163,76,0.35)]'
              : 'border-white/10 bg-[#111116] hover:border-[#D4A34C]/40'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  vipLoungeEnabled
                    ? 'border-[#D4A34C]/60 bg-[#D4A34C]/20 text-[#F2CF88]'
                    : 'border-white/10 bg-[#1A1A22] text-[#D4A34C]'
                }`}
              >
                <Crown className="h-4 w-4" />
              </span>
              <div>
                <h5 className="text-xs font-bold text-[#F5F2EB]">{VIP_LOUNGE_LABEL}</h5>
                <p className="tabular-nums mt-0.5 text-[11px] text-[#D4A34C]">
                  +{formatToman(VIP_LOUNGE_PRICE_PER_SEAT)} به ازای هر صندلی
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={vipLoungeEnabled}
              aria-label={`افزودن ${VIP_LOUNGE_LABEL}`}
              onClick={onToggleVipLounge}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A34C] ${
                vipLoungeEnabled
                  ? 'border-[#D4A34C] bg-[#D4A34C]'
                  : 'border-white/20 bg-[#23232C]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full shadow transition-transform duration-200 ${
                  vipLoungeEnabled ? '-translate-x-5.5 bg-[#0E0E11]' : '-translate-x-1 bg-[#B8B2A6]'
                }`}
              />
            </button>
          </div>

          <ul className="mt-3 grid grid-cols-1 gap-1.5 border-t border-white/10 pt-3 text-[11px] text-[#C8C1B4]">
            <li className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 shrink-0 text-[#D4A34C]" />
              <span>ورود بدون صف از گیت اختصاصی VIP</span>
            </li>
            <li className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D4A34C]" />
              <span>دسترسی به سالن لانج اختصاصی ۴۵ دقیقه قبل از اجرا</span>
            </li>
            <li className="flex items-center gap-2">
              <Coffee className="h-3.5 w-3.5 shrink-0 text-[#D4A34C]" />
              <span>پذیرایی نوشیدنی گرم/سرد و شیرینی‌های دست‌ساز</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#D4A34C]" />
              <span>تحویل بروشور یادبود و اولویت پارکینگ اختصاصی</span>
            </li>
          </ul>

          {vipLoungeEnabled && selectedSeatObjects.length === 0 && (
            <p className="mt-2.5 text-[11px] font-medium text-[#F2CF88]">
              پکیج فعال شد؛ با انتخاب صندلی‌ها هزینه به ازای هر نفر محاسبه می‌شود.
            </p>
          )}
        </div>

        {/* Friends Invitation & Group Share Link Panel */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#111116] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F2EB]">
              <Users className="h-3.5 w-3.5 text-[#D4A34C]" />
              <span>دعوت دوستان و اشتراک صندلی‌ها</span>
            </div>
            <button
              type="button"
              onClick={() => setInviteOpen((prev) => !prev)}
              className="text-[11px] font-medium text-[#D4A34C] hover:underline"
            >
              {inviteOpen ? 'بستن' : 'ارسال دعوت‌نامه'}
            </button>
          </div>

          {!inviteOpen ? (
            <p className="mt-1.5 text-[11px] text-[#9E978B]">
              برای هماهنگی با دوستان، لینک مستقیم صندلی‌های انتخابی یا دعوت‌نامه ارسال کنید.
            </p>
          ) : (() => {
            const inviteUrl = buildGroupInviteUrl(
              performance.id,
              selectedSessionId,
              selectedSeats,
            );
            const activeSess =
              performance.sessions.find((s) => s.id === selectedSessionId) ??
              performance.sessions[0];
            const seatSummary =
              selectedSeats.length > 0
                ? selectedSeats.map((s) => formatSeatPersian(s, activeLayout)).join('، ')
                : 'در حال انتخاب';
            const inviteShareMsg = `🎭 دعوت به کنسرت «${performance.title}»\n📍 ${performance.venue} — ${activeSess?.dateLabel ?? performance.dateLabel} ساعت ${toPersianDigits(activeSess?.timeLabel ?? performance.timeLabel)}\n💺 صندلی‌های پیشنهادی گروه: ${seatSummary}\n\nلینک مشاهده صندلی‌ها و هماهنگی:`;
            const encUrl = encodeURIComponent(inviteUrl);
            const encText = encodeURIComponent(inviteShareMsg);
            const encFull = encodeURIComponent(`${inviteShareMsg}\n${inviteUrl}`);

            const handleCopyInviteLink = async () => {
              const ok = await copyInviteText(inviteUrl);
              if (ok) {
                setInviteLinkCopied(true);
                window.setTimeout(() => setInviteLinkCopied(false), 2400);
              }
            };

            const handleSendSmsInvite = async () => {
              setInviteFeedback(null);
              if (selectedSeats.length === 0) {
                setInviteFeedback({
                  type: 'err',
                  text: 'ابتدا حداقل یک صندلی انتخاب کنید.',
                });
                return;
              }
              const cleanPhone = friendPhone
                .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
                .replace(/\D/g, '');
              if (!/^09[0-9]{9}$/.test(cleanPhone)) {
                setInviteFeedback({
                  type: 'err',
                  text: 'شماره موبایل را به‌صورت ۱۱ رقمی (09xxxxxxxxx) وارد کنید.',
                });
                return;
              }

              setInviteLoading(true);
              try {
                const res = await fetch('/api/invitations/sms', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    phone: cleanPhone,
                    friendName: friendName.trim(),
                    performanceId: performance.id,
                    sessionId: selectedSessionId,
                    seats: selectedSeats,
                  }),
                });
                const data = (await res.json()) as {
                  success?: boolean;
                  maskedPhone?: string;
                  friendName?: string;
                  sentAt?: string;
                  previewSms?: SmsPreviewMessage;
                  error?: string;
                };
                if (!res.ok || !data.success) {
                  setInviteFeedback({
                    type: 'err',
                    text: data.error ?? 'ارسال دعوت‌نامه با خطا مواجه شد.',
                  });
                  return;
                }
                if (data.previewSms) {
                  onSmsPreview(data.previewSms);
                }
                setSentInvites((prev) => [
                  {
                    id: `${Date.now()}-${Math.random()}`,
                    friendName: data.friendName || 'دوست دعوت‌شده',
                    maskedPhone: data.maskedPhone || cleanPhone,
                    sentAt: data.sentAt || 'اکنون',
                  },
                  ...prev.slice(0, 3),
                ]);
                setFriendName('');
                setFriendPhone('');
                setInviteFeedback({
                  type: 'ok',
                  text: `دعوت‌نامه برای ${data.maskedPhone} ارسال شد.`,
                });
              } catch {
                setInviteFeedback({
                  type: 'err',
                  text: 'ارتباط با سامانه دعوت‌نامه برقرار نشد.',
                });
              } finally {
                setInviteLoading(false);
              }
            };

            return (
              <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
                {/* Shareable Deep Link & Messengers */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink()}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      inviteLinkCopied
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#D4A34C]/50 bg-[#D4A34C]/10 text-[#D4A34C] hover:bg-[#D4A34C] hover:text-[#0E0E11]'
                    }`}
                  >
                    {inviteLinkCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>لینک دعوت کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5" />
                        <span>کپی لینک صندلی‌ها</span>
                      </>
                    )}
                  </button>
                  <a
                    href={`https://t.me/share/url?url=${encUrl}&text=${encText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="ارسال دعوت در تلگرام"
                    title="تلگرام"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#181820] text-[#D0C9BC] hover:border-sky-400/50 hover:text-sky-300"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={`https://wa.me/?text=${encFull}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="ارسال دعوت در واتساپ"
                    title="واتساپ"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#181820] text-[#D0C9BC] hover:border-emerald-400/50 hover:text-emerald-300"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={`https://eitaa.com/share/url?url=${encUrl}&text=${encText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="ارسال دعوت در ایتا"
                    title="ایتا"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#181820] text-[#D0C9BC] hover:border-orange-400/50 hover:text-orange-300"
                  >
                    <Send className="h-3.5 w-3.5 -rotate-12" />
                  </a>
                </div>

                {/* SMS Invitation Form */}
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={friendName}
                      onChange={(e) => setFriendName(e.target.value)}
                      placeholder="نام دوست (اختیاری)"
                      className="rounded-lg border border-white/15 bg-[#0E0E11] px-2.5 py-2 text-[11px] text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                    />
                    <input
                      type="tel"
                      dir="ltr"
                      maxLength={11}
                      value={friendPhone}
                      onChange={(e) => setFriendPhone(e.target.value)}
                      placeholder="09123456789"
                      className="font-mono-tabular rounded-lg border border-white/15 bg-[#0E0E11] px-2.5 py-2 text-left text-[11px] text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={inviteLoading}
                    onClick={() => void handleSendSmsInvite()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#1D1D25] px-3 py-2 text-[11px] font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{inviteLoading ? 'در حال ارسال...' : 'ارسال دعوت‌نامه'}</span>
                  </button>
                </div>

                {inviteFeedback && (
                  <p
                    className={`text-[11px] font-medium ${
                      inviteFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {inviteFeedback.text}
                  </p>
                )}

                {sentInvites.length > 0 && (
                  <ul className="space-y-1 border-t border-white/10 pt-2 text-[10px] text-[#B8B2A6]">
                    {sentInvites.map((inv) => (
                      <li key={inv.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {inv.friendName} (<span className="font-mono-tabular" dir="ltr">{inv.maskedPhone}</span>)
                        </span>
                        <span className="shrink-0 text-emerald-400">ارسال شد · {inv.sentAt}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}
        </div>

        {/* Promo Code & Group Discount Voucher Box */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#111116] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <label
              htmlFor="seatmap-promo-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F2EB]"
            >
              <Tag className="h-3.5 w-3.5 text-[#D4A34C]" />
              <span>کد تخفیف و بن گروهی</span>
            </label>
            {appliedPromoCode && (
              <button
                type="button"
                onClick={handleRemovePromo}
                className="text-[11px] font-medium text-rose-300 hover:underline"
              >
                حذف کد
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              id="seatmap-promo-input"
              type="text"
              dir="ltr"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleApplyPromo();
                }
              }}
              placeholder="مثال: PARS10 یا GROUP15"
              className="font-mono-tabular min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-2 text-left text-xs uppercase text-[#F5F2EB] placeholder:normal-case placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
            <button
              type="button"
              disabled={promoLoading}
              onClick={() => void handleApplyPromo()}
              className="shrink-0 whitespace-nowrap rounded-lg border border-[#D4A34C]/60 bg-[#D4A34C]/15 px-3.5 py-2 text-xs font-semibold text-[#D4A34C] transition-colors hover:bg-[#D4A34C] hover:text-[#0E0E11] disabled:opacity-60"
            >
              {promoLoading ? 'بررسی...' : 'اعمال کد'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#9E978B]">
            <span>کدهای فعال:</span>
            {PROMO_CODES.slice(0, 3).map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => void handleApplyPromo(p.code)}
                className="font-mono-tabular rounded border border-white/10 bg-[#1A1A22] px-1.5 py-0.5 text-[#D0C9BC] transition-colors hover:border-[#D4A34C]/60 hover:text-[#D4A34C]"
                title={p.description}
              >
                {p.code}
              </button>
            ))}
          </div>

          {promoEval && promoEval.valid && discountAmount > 0 && (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
              <span>
                <strong className="font-mono-tabular">{promoEval.promo.code}</strong> فعال شد (
                {promoEval.promo.type === 'percent'
                  ? `٪${toPersianDigits(promoEval.promo.value)}`
                  : formatToman(promoEval.promo.value)}
                )
              </span>
              <span className="tabular-nums font-bold">−{formatToman(discountAmount)}</span>
            </div>
          )}

          {promoEval && !promoEval.valid && (
            <p className="mt-2.5 text-[11px] font-medium text-amber-300">
              {promoEval.error}
            </p>
          )}

          {!promoEval && promoFeedback && (
            <p
              className={`mt-2.5 text-[11px] font-medium ${
                promoFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {promoFeedback.text}
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-xs">
          <div className="flex items-center justify-between text-[#B8B2A6]">
            <span>جمع بلیط‌ها ({toPersianDigits(selectedSeatObjects.length)} عدد)</span>
            <span className="tabular-nums">{formatToman(seatsSubtotal)}</span>
          </div>
          {vipLoungeEnabled && selectedSeatObjects.length > 0 && (
            <div className="flex items-center justify-between text-[#F2CF88]">
              <span>
                لانج اختصاصی VIP ({toPersianDigits(selectedSeatObjects.length)} نفر)
              </span>
              <span className="tabular-nums">{formatToman(vipLoungeFee)}</span>
            </div>
          )}
          {discountAmount > 0 && promoEval && promoEval.valid && (
            <div className="flex items-center justify-between text-emerald-300">
              <span>تخفیف ({promoEval.promo.code})</span>
              <span className="tabular-nums font-semibold">−{formatToman(discountAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-[#B8B2A6]">
            <span>مالیات بر ارزش افزوده (۹٪)</span>
            <span className="tabular-nums">{formatToman(taxAmount)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm font-bold text-[#F5F2EB]">
            <span>مبلغ قابل پرداخت</span>
            <span className="tabular-nums text-[#D4A34C]">{formatToman(totalAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={selectedSeatObjects.length === 0 || isCustomPreview}
          onClick={onProceedToRegistration}
          className={`mt-6 w-full rounded-xl px-4 py-3 text-sm font-bold ${
            selectedSeatObjects.length === 0 || isCustomPreview
              ? 'cursor-not-allowed border border-white/10 bg-[#25242B] text-[#7A756B]'
              : 'btn-gold-modern text-[#0E0E11]'
          }`}
        >
          {isCustomPreview
            ? 'ابتدا چیدمان را به حالت رسمی بازگردانید'
            : 'ادامه: ثبت‌نام'}
        </button>
      </aside>
    </div>
  );
}
