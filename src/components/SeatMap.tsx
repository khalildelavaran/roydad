import { useMemo, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import {
  ROW_PERSIAN_LABELS,
  SEATS_PER_ROW,
  buildSeatMap,
  formatToman,
  getRowTier,
  toPersianDigits,
} from '../data/performances.ts';
import type { Performance, SeatItem } from '../types/ticket.ts';

interface SeatMapProps {
  performance: Performance;
  selectedSessionId: string;
  onChangeSession: (sessionId: string) => void;
  bookedSeats: string[];
  selectedSeats: string[];
  onToggleSeat: (seatId: string) => void;
  onClearSeats: () => void;
  onProceedToRegistration: () => void;
}

export function SeatMap({
  performance,
  selectedSessionId,
  onChangeSession,
  bookedSeats,
  selectedSeats,
  onToggleSeat,
  onClearSeats,
  onProceedToRegistration,
}: SeatMapProps) {
  const [hoveredSeat, setHoveredSeat] = useState<SeatItem | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const allSeats = useMemo(() => buildSeatMap(performance), [performance]);
  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const selectedSeatObjects = useMemo(
    () => allSeats.filter((s) => selectedSet.has(s.id)),
    [allSeats, selectedSet],
  );

  const subtotal = selectedSeatObjects.reduce((sum, s) => sum + s.price, 0);
  const taxAmount = Math.round(subtotal * 0.09);
  const totalAmount = subtotal + taxAmount;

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
      <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-7 lg:col-span-8">
        {/* Session Selector */}
        <div className="mb-6 flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-[#F5F2EB]">
              {performance.title}
            </h3>
            <p className="mt-1 text-xs text-[#9E978B]">
              {performance.venue} · {performance.hallName} · {performance.directorOrMaestro}
            </p>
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

        {/* Seat Legend & Pricing Key */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#1A1A20] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-[#D0C9BC]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#D4A34C]/70 bg-[#1E1E26] text-[10px] text-[#F5F2EB]">
                ۱
              </span>
              <span>جایگاه ویژه ({formatToman(performance.pricing.vip)})</span>
            </div>
            <div className="flex items-center gap-2 text-[#D0C9BC]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/25 bg-[#1E1E26] text-[10px] text-[#F5F2EB]">
                ۴
              </span>
              <span>همکف ({formatToman(performance.pricing.standard)})</span>
            </div>
            <div className="flex items-center gap-2 text-[#D0C9BC]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-sky-400/40 bg-[#1E1E26] text-[10px] text-[#F5F2EB]">
                ۸
              </span>
              <span>بالکن ({formatToman(performance.pricing.balcony)})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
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

        {/* Stage Arc */}
        <div className="mb-8 flex flex-col items-center">
          <div className="relative h-10 w-full max-w-lg overflow-hidden">
            <div className="mx-auto h-20 w-full rounded-t-[100%] border-t-2 border-[#D4A34C] bg-gradient-to-b from-[#D4A34C]/20 to-transparent" />
          </div>
          <span className="text-xs font-semibold tracking-wide text-[#D4A34C]">
            صحنه اجرا (سن تالار)
          </span>
        </div>

        {/* Seat Matrix Scroll Wrapper */}
        <div className="overflow-x-auto pb-2">
          <div className="mx-auto min-w-[540px] max-w-[660px] space-y-2.5">
            {Array.from({ length: 10 }, (_, rowIdx) => {
              const rowNumber = rowIdx + 1;
              const { tier } = getRowTier(rowNumber);
              const rowLabel = ROW_PERSIAN_LABELS[rowIdx];
              const rowSeats = allSeats.filter((s) => s.row === rowNumber);
              const rightWing = rowSeats.slice(0, SEATS_PER_ROW / 2);
              const leftWing = rowSeats.slice(SEATS_PER_ROW / 2);

              return (
                <div key={rowNumber}>
                  {rowNumber === 4 && (
                    <div className="my-3 flex items-center gap-3 text-[11px] text-[#9E978B]">
                      <div className="h-px flex-1 bg-white/10" />
                      <span>بخش همکف استاندارد</span>
                      <div className="h-px flex-1 bg-white/10" />
                    </div>
                  )}
                  {rowNumber === 8 && (
                    <div className="my-3 flex items-center gap-3 text-[11px] text-[#9E978B]">
                      <div className="h-px flex-1 bg-white/10" />
                      <span>بخش بالکن طبقه اول</span>
                      <div className="h-px flex-1 bg-white/10" />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="w-12 shrink-0 text-xs font-medium text-[#9E978B]">
                      ردیف {rowLabel}
                    </span>

                    <div className="flex flex-1 items-center justify-center gap-6">
                      {/* Right Wing */}
                      <div className="flex items-center gap-1.5">
                        {rightWing.map((seat) => {
                          const isBooked = bookedSet.has(seat.id);
                          const isSelected = selectedSet.has(seat.id);
                          const tierBorder =
                            tier === 'vip'
                              ? 'border-[#D4A34C]/65'
                              : tier === 'balcony'
                                ? 'border-sky-400/40'
                                : 'border-white/25';

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              disabled={isBooked}
                              onClick={() => handleSeatClick(seat)}
                              onMouseEnter={() => setHoveredSeat(seat)}
                              onMouseLeave={() => setHoveredSeat(null)}
                              aria-label={`ردیف ${rowLabel} صندلی ${toPersianDigits(seat.number)} - ${seat.tierLabel} - ${
                                isBooked
                                  ? 'رزروشده'
                                  : isSelected
                                    ? 'انتخاب‌شده'
                                    : formatToman(seat.price)
                              }`}
                              className={`flex h-8 w-8 items-center justify-center rounded-t-lg rounded-b-sm border text-[11px] font-medium transition-all duration-150 ${
                                isBooked
                                  ? 'cursor-not-allowed border-white/10 bg-[#101014] text-[#4E4A43]'
                                  : isSelected
                                    ? 'scale-105 border-[#D4A34C] bg-[#D4A34C] font-bold text-[#0E0E11] shadow-sm'
                                    : `${tierBorder} bg-[#1E1E26] text-[#D0C9BC] hover:border-[#D4A34C] hover:text-[#F5F2EB]`
                              }`}
                            >
                              {isBooked ? (
                                <X className="h-3.5 w-3.5" />
                              ) : isSelected ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <span className="tabular-nums">
                                  {toPersianDigits(seat.number)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Central Aisle */}
                      <div className="h-5 w-px bg-white/10" aria-hidden="true" />

                      {/* Left Wing */}
                      <div className="flex items-center gap-1.5">
                        {leftWing.map((seat) => {
                          const isBooked = bookedSet.has(seat.id);
                          const isSelected = selectedSet.has(seat.id);
                          const tierBorder =
                            tier === 'vip'
                              ? 'border-[#D4A34C]/65'
                              : tier === 'balcony'
                                ? 'border-sky-400/40'
                                : 'border-white/25';

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              disabled={isBooked}
                              onClick={() => handleSeatClick(seat)}
                              onMouseEnter={() => setHoveredSeat(seat)}
                              onMouseLeave={() => setHoveredSeat(null)}
                              aria-label={`ردیف ${rowLabel} صندلی ${toPersianDigits(seat.number)} - ${seat.tierLabel} - ${
                                isBooked
                                  ? 'رزروشده'
                                  : isSelected
                                    ? 'انتخاب‌شده'
                                    : formatToman(seat.price)
                              }`}
                              className={`flex h-8 w-8 items-center justify-center rounded-t-lg rounded-b-sm border text-[11px] font-medium transition-all duration-150 ${
                                isBooked
                                  ? 'cursor-not-allowed border-white/10 bg-[#101014] text-[#4E4A43]'
                                  : isSelected
                                    ? 'scale-105 border-[#D4A34C] bg-[#D4A34C] font-bold text-[#0E0E11] shadow-sm'
                                    : `${tierBorder} bg-[#1E1E26] text-[#D0C9BC] hover:border-[#D4A34C] hover:text-[#F5F2EB]`
                              }`}
                            >
                              {isBooked ? (
                                <X className="h-3.5 w-3.5" />
                              ) : isSelected ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <span className="tabular-nums">
                                  {toPersianDigits(seat.number)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <span className="w-12 shrink-0 text-left text-xs font-medium text-[#9E978B]">
                      ردیف {rowLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Hover Status Bar */}
        <div className="mt-5 flex min-h-[36px] items-center justify-between rounded-lg border border-white/10 bg-[#1A1A20] px-4 py-2 text-xs">
          {limitNotice ? (
            <span className="font-medium text-amber-400">{limitNotice}</span>
          ) : hoveredSeat ? (
            <div className="flex flex-wrap items-center gap-2 text-[#E5DFD3]">
              <span>
                ردیف {hoveredSeat.rowLabel} · صندلی {toPersianDigits(hoveredSeat.number)}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="text-[#D4A34C]">{hoveredSeat.tierLabel}</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="tabular-nums font-semibold">
                {bookedSet.has(hoveredSeat.id)
                  ? 'قبلاً رزرو شده است'
                  : formatToman(hoveredSeat.price)}
              </span>
            </div>
          ) : (
            <span className="text-[#9E978B]">
              برای انتخاب یا لغو، روی صندلی‌های آزاد سالن کلیک کنید (حداکثر ۶ صندلی).
            </span>
          )}

          <span className="tabular-nums hidden text-[#9E978B] sm:inline">
            ظرفیت آزاد سانس: {toPersianDigits(allSeats.length - bookedSeats.length)} صندلی
          </span>
        </div>
      </div>

      {/* Left Column (RTL Sidebar): Contiguous Order Summary */}
      <aside className="rounded-xl border border-white/10 bg-[#16161B] p-6 lg:sticky lg:top-24 lg:col-span-4">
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
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-[#1C1C22] px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#F5F2EB]">
                      ردیف {seat.rowLabel} · صندلی {toPersianDigits(seat.number)}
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

        <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-xs">
          <div className="flex items-center justify-between text-[#B8B2A6]">
            <span>جمع بلیط‌ها ({toPersianDigits(selectedSeatObjects.length)} عدد)</span>
            <span className="tabular-nums">{formatToman(subtotal)}</span>
          </div>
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
          disabled={selectedSeatObjects.length === 0}
          onClick={onProceedToRegistration}
          className="mt-6 w-full rounded-lg bg-[#D4A34C] px-4 py-3 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:cursor-not-allowed disabled:bg-[#2A2930] disabled:text-[#7A756B]"
        >
          ادامه: ثبت‌نام و تایید پیامکی (2FA)
        </button>
      </aside>
    </div>
  );
}
