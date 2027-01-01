import { useMemo, useState } from 'react';
import { Columns3, Grid3x3, LayoutGrid, Plus, RotateCcw, Rows3, Trash2 } from 'lucide-react';
import {
  BLOCK_LAYOUT_PRESETS,
  DEFAULT_SEAT_LAYOUT,
  ROW_PERSIAN_LABELS,
  TIER_LABELS,
  getRowTier,
  getSeatLayoutMetrics,
  normalizeSeatLayout,
  toPersianDigits,
} from '../data/performances.ts';
import type { HallBlockConfig, SeatLayoutConfig, SeatTier } from '../types/ticket.ts';

interface SeatLayoutConfiguratorProps {
  value: SeatLayoutConfig;
  onChange: (next: SeatLayoutConfig) => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  onReset?: () => void;
  resetLabel?: string;
}

const LAYOUT_PRESETS: { id: string; label: string; config: SeatLayoutConfig }[] = [
  {
    id: 'standard',
    label: 'استاندارد (۱۰×۱۴)',
    config: DEFAULT_SEAT_LAYOUT,
  },
  {
    id: 'intimate',
    label: 'تالار کوچک (۶×۱۰)',
    config: {
      rows: 6,
      columns: 10,
      aisleAfterColumn: 5,
      seatsPerRow: [10, 10, 10, 10, 10, 10],
      tierRows: { vip: 2, standard: 2, balcony: 2 },
    },
  },
  {
    id: 'amphitheater',
    label: 'آمفی‌تئاتر (متغیر)',
    config: {
      rows: 8,
      columns: 16,
      aisleAfterColumn: 8,
      seatsPerRow: [10, 12, 12, 14, 14, 16, 16, 16],
      tierRows: { vip: 2, standard: 3, balcony: 3 },
    },
  },
];

const TIER_ACCENT: Record<SeatTier, { border: string; badge: string }> = {
  vip: {
    border: 'border-[#D4A34C]/40',
    badge: 'bg-[#D4A34C]/15 text-[#F2CF88] border-[#D4A34C]/40',
  },
  standard: {
    border: 'border-white/15',
    badge: 'bg-white/10 text-[#E5DFD3] border-white/15',
  },
  balcony: {
    border: 'border-sky-400/35',
    badge: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
  },
};

export function SeatLayoutConfigurator({
  value,
  onChange,
  title = 'تعریف ردیف، ستون و بلوک‌های سالن',
  subtitle = 'می‌توانید چیدمان ساده ردیف و ستون یا چیدمان بلوکی با ردیف و ستون اختصاصی برای هر بلوک را تعریف کنید.',
  compact = false,
  onReset,
  resetLabel = 'بازنشانی',
}: SeatLayoutConfiguratorProps) {
  const metrics = useMemo(() => getSeatLayoutMetrics(value), [value]);
  const { layout, isBlockMode } = metrics;
  const [customPerRowOpen, setCustomPerRowOpen] = useState<boolean>(metrics.hasVariableRowCounts);

  const emit = (partial: Partial<SeatLayoutConfig>) => {
    onChange(normalizeSeatLayout({ ...layout, ...partial }));
  };

  const switchToSimpleMode = () => {
    if (!isBlockMode) return;
    const { blocks: _ignored, ...rest } = layout;
    onChange(normalizeSeatLayout(rest));
  };

  const switchToBlockMode = () => {
    if (isBlockMode) return;
    emit({
      blocks: BLOCK_LAYOUT_PRESETS[0].blocks.map((b) => ({ ...b })),
    });
  };

  const handleUpdateBlock = (index: number, patch: Partial<HallBlockConfig>) => {
    const current = layout.blocks ?? [];
    const nextBlocks = current.map((blk, idx) => (idx === index ? { ...blk, ...patch } : blk));
    emit({ blocks: nextBlocks });
  };

  const handleAddBlock = () => {
    const current = layout.blocks ?? [];
    if (current.length >= 8) return;
    const nextNum = current.length + 1;
    const newBlock: HallBlockConfig = {
      id: `blk-${Date.now().toString(36)}`,
      name: `بلوک ${toPersianDigits(nextNum)}`,
      tier: 'standard',
      rows: 3,
      columns: 4,
    };
    emit({ blocks: [...current, newBlock] });
  };

  const handleRemoveBlock = (index: number) => {
    const current = layout.blocks ?? [];
    if (current.length <= 1) return;
    emit({ blocks: current.filter((_, idx) => idx !== index) });
  };

  const handleRowsChange = (nextRowsRaw: number) => {
    const nextRows = Math.min(20, Math.max(3, Math.round(nextRowsRaw || layout.rows)));
    const fallbackCols = layout.seatsPerRow[layout.seatsPerRow.length - 1] ?? layout.columns;
    const nextPerRow = Array.from({ length: nextRows }, (_, idx) =>
      layout.seatsPerRow[idx] ?? fallbackCols,
    );
    emit({ rows: nextRows, seatsPerRow: nextPerRow });
  };

  const handleUniformColumnsChange = (nextColsRaw: number) => {
    const nextCols = Math.min(24, Math.max(4, Math.round(nextColsRaw || layout.columns)));
    const nextPerRow = Array.from({ length: layout.rows }, () => nextCols);
    emit({
      columns: nextCols,
      aisleAfterColumn: Math.min(
        nextCols - 1,
        Math.max(1, Math.floor(nextCols / 2)),
      ),
      seatsPerRow: nextPerRow,
    });
  };

  const handleSingleRowCountChange = (rowIdx: number, countRaw: number) => {
    const count = Math.min(24, Math.max(2, Math.round(countRaw || 2)));
    const nextPerRow = [...layout.seatsPerRow];
    nextPerRow[rowIdx] = count;
    const nextMaxCols = Math.max(...nextPerRow);
    emit({
      columns: nextMaxCols,
      aisleAfterColumn: Math.min(nextMaxCols - 1, layout.aisleAfterColumn),
      seatsPerRow: nextPerRow,
    });
  };

  const adjustTierRows = (tier: 'vip' | 'standard' | 'balcony', delta: 1 | -1) => {
    const current = { ...layout.tierRows };
    const nextVal = current[tier] + delta;
    if (nextVal < 0 || nextVal > layout.rows) return;

    const donors: ('vip' | 'standard' | 'balcony')[] =
      tier === 'standard'
        ? ['balcony', 'vip']
        : tier === 'vip'
          ? ['standard', 'balcony']
          : ['standard', 'vip'];

    const donor = donors.find((d) => (delta > 0 ? current[d] > 0 : true));
    if (!donor) return;
    current[tier] = nextVal;
    current[donor] = current[donor] - delta;
    if (current[donor] < 0) return;
    emit({ tierRows: current });
  };

  return (
    <div className={`rounded-xl border border-[#D4A34C]/30 bg-[#14141A] ${compact ? 'p-3.5' : 'p-4'}`}>
      {/* Header & Mode Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/15 text-[#E5BA68]">
            {isBlockMode ? <LayoutGrid className="h-3.5 w-3.5" /> : <Grid3x3 className="h-3.5 w-3.5" />}
          </span>
          <div>
            <h4 className="text-xs font-bold text-[#F5F2EB]">{title}</h4>
            <p className="mt-0.5 text-[11px] text-[#9E978B]">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/15 bg-[#0E0E11] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={switchToSimpleMode}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                !isBlockMode
                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
              }`}
            >
              <Grid3x3 className="h-3 w-3" />
              <span>ساده (ردیف و ستون)</span>
            </button>
            <button
              type="button"
              onClick={switchToBlockMode}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                isBlockMode
                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
              }`}
            >
              <LayoutGrid className="h-3 w-3" />
              <span>بلوکی (تعریف بلوک‌ها)</span>
            </button>
          </div>

          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/15 bg-[#1B1B24] px-2.5 py-1 text-[10px] font-medium text-[#E5BA68] transition-colors hover:border-[#D4A34C]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{resetLabel}</span>
            </button>
          )}
        </div>
      </div>

      {isBlockMode && layout.blocks ? (
        <div className="mt-3 space-y-3">
          {/* Block Presets + Add Block Action */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-[#9E978B]">الگوهای آماده:</span>
              {BLOCK_LAYOUT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    emit({
                      blocks: preset.blocks.map((b) => ({ ...b })),
                    })
                  }
                  className="shrink-0 whitespace-nowrap rounded-md border border-white/15 bg-[#1B1B24] px-2.5 py-1 text-[10px] font-medium text-[#D0C9BC] transition-colors hover:border-[#D4A34C]/60 hover:text-[#F5F2EB]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAddBlock}
              disabled={layout.blocks.length >= 8}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#D4A34C]/50 bg-[#D4A34C]/15 px-2.5 py-1 text-[11px] font-semibold text-[#F2CF88] transition-colors hover:bg-[#D4A34C]/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>افزودن بلوک</span>
            </button>
          </div>

          {/* Editable Block Cards */}
          <div className="grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pl-1 md:grid-cols-2">
            {layout.blocks.map((blk, idx) => {
              const accent = TIER_ACCENT[blk.tier];
              const blkCap = blk.rows * blk.columns;
              return (
                <div
                  key={`${blk.id}-${idx}`}
                  className={`rounded-lg border bg-[#0E0E11] p-3 ${accent.border}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${accent.badge}`}
                      >
                        بلوک {toPersianDigits(idx + 1)}
                      </span>
                      <span className="tabular-nums text-[10px] text-[#9E978B]">
                        {toPersianDigits(blk.rows)}×{toPersianDigits(blk.columns)} ={' '}
                        <strong className="text-[#F5F2EB]">{toPersianDigits(blkCap)} صندلی</strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveBlock(idx)}
                      disabled={layout.blocks!.length <= 1}
                      aria-label={`حذف ${blk.name}`}
                      className="rounded p-1 text-[#9E978B] transition-colors hover:bg-white/10 hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="col-span-2 block space-y-1 sm:col-span-1">
                      <span className="block text-[10px] text-[#9E978B]">نام بلوک</span>
                      <input
                        type="text"
                        maxLength={36}
                        value={blk.name}
                        onChange={(e) => handleUpdateBlock(idx, { name: e.target.value })}
                        className="w-full rounded-md border border-white/15 bg-[#15151C] px-2.5 py-1 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      />
                    </label>

                    <label className="col-span-2 block space-y-1 sm:col-span-1">
                      <span className="block text-[10px] text-[#9E978B]">تراز قیمتی</span>
                      <select
                        value={blk.tier}
                        onChange={(e) =>
                          handleUpdateBlock(idx, { tier: e.target.value as SeatTier })
                        }
                        className="w-full rounded-md border border-white/15 bg-[#15151C] px-2 py-1 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      >
                        <option value="vip">{TIER_LABELS.vip}</option>
                        <option value="standard">{TIER_LABELS.standard}</option>
                        <option value="balcony">{TIER_LABELS.balcony}</option>
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="flex items-center gap-1 text-[10px] text-[#9E978B]">
                        <Rows3 className="h-3 w-3 text-[#D4A34C]" />
                        <span>ردیف (۱ تا ۱۲)</span>
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        aria-label={`تعداد ردیف ${blk.name}`}
                        value={blk.rows}
                        onChange={(e) =>
                          handleUpdateBlock(idx, { rows: Number(e.target.value) || 1 })
                        }
                        className="tabular-nums w-full rounded-md border border-white/15 bg-[#15151C] px-2.5 py-1 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="flex items-center gap-1 text-[10px] text-[#9E978B]">
                        <Columns3 className="h-3 w-3 text-[#D4A34C]" />
                        <span>ستون (۲ تا ۱۶)</span>
                      </span>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        aria-label={`تعداد ستون ${blk.name}`}
                        value={blk.columns}
                        onChange={(e) =>
                          handleUpdateBlock(idx, { columns: Number(e.target.value) || 2 })
                        }
                        className="tabular-nums w-full rounded-md border border-white/15 bg-[#15151C] px-2.5 py-1 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Grand Total Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px] text-[#B8B2A6]">
            <span>
              حداکثر ۸ بلوک قابل تعریف است ({toPersianDigits(layout.blocks.length)} از ۸)
            </span>
            <span className="tabular-nums">
              مجموع کل:{' '}
              <strong className="text-[#F5F2EB]">
                {toPersianDigits(metrics.blockCount)} بلوک · {toPersianDigits(metrics.totalSeats)}{' '}
                صندلی
              </strong>
              {' · '}ویژه {toPersianDigits(metrics.tierCounts.vip)}
              {' · '}همکف {toPersianDigits(metrics.tierCounts.standard)}
              {' · '}بالکن {toPersianDigits(metrics.tierCounts.balcony)}
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* Simple Mode Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-[#9E978B]">الگوهای آماده:</span>
            {LAYOUT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onChange(normalizeSeatLayout(preset.config));
                  if (preset.id === 'amphitheater') setCustomPerRowOpen(true);
                }}
                className="shrink-0 whitespace-nowrap rounded-md border border-white/15 bg-[#1B1B24] px-2.5 py-1 text-[10px] font-medium text-[#D0C9BC] transition-colors hover:border-[#D4A34C]/60 hover:text-[#F5F2EB]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Core Dimensions Grid */}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#D0C9BC]">
                <Rows3 className="h-3.5 w-3.5 text-[#D4A34C]" />
                <span>تعداد ردیف‌ها (۳ تا ۲۰)</span>
              </span>
              <input
                type="number"
                min={3}
                max={20}
                value={layout.rows}
                onChange={(e) => handleRowsChange(Number(e.target.value))}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-1.5 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#D0C9BC]">
                <Columns3 className="h-3.5 w-3.5 text-[#D4A34C]" />
                <span>تعداد ستون در هر ردیف (۴ تا ۲۴)</span>
              </span>
              <input
                type="number"
                min={4}
                max={24}
                value={layout.columns}
                onChange={(e) => handleUniformColumnsChange(Number(e.target.value))}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-1.5 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-[#D0C9BC]">
                محل راهرو (پس از ستون)
              </span>
              <input
                type="number"
                min={1}
                max={Math.max(1, metrics.maxColumns - 1)}
                value={layout.aisleAfterColumn}
                onChange={(e) => emit({ aisleAfterColumn: Number(e.target.value) })}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-1.5 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </label>
          </div>

          {/* Tier Row Allocation */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { key: 'vip' as const, label: 'ردیف‌های ویژه', color: 'text-[#F2CF88] border-[#D4A34C]/40' },
                { key: 'standard' as const, label: 'ردیف‌های همکف', color: 'text-[#E5DFD3] border-white/15' },
                { key: 'balcony' as const, label: 'ردیف‌های بالکن', color: 'text-sky-200 border-sky-400/35' },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className={`flex items-center justify-between gap-2 rounded-lg border bg-[#0E0E11] px-2.5 py-1.5 ${item.color}`}
              >
                <span className="truncate text-[10px] font-medium">{item.label}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`کاهش ${item.label}`}
                    onClick={() => adjustTierRows(item.key, -1)}
                    disabled={layout.tierRows[item.key] <= 0}
                    className="flex h-5 w-5 items-center justify-center rounded border border-white/15 bg-[#1B1B22] text-[11px] hover:border-[#D4A34C] disabled:opacity-35"
                  >
                    −
                  </button>
                  <span className="tabular-nums w-5 text-center text-xs font-bold">
                    {toPersianDigits(layout.tierRows[item.key])}
                  </span>
                  <button
                    type="button"
                    aria-label={`افزایش ${item.label}`}
                    onClick={() => adjustTierRows(item.key, 1)}
                    disabled={layout.tierRows[item.key] >= layout.rows}
                    className="flex h-5 w-5 items-center justify-center rounded border border-white/15 bg-[#1B1B22] text-[11px] hover:border-[#D4A34C] disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Per-Row Custom Seat Count Editor Toggle */}
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCustomPerRowOpen((prev) => !prev)}
                className="text-[11px] font-semibold text-[#E5BA68] underline-offset-4 hover:underline"
              >
                {customPerRowOpen
                  ? 'بستن جدول تعداد صندلی اختصاصی هر ردیف'
                  : 'تنظیم تعداد صندلی اختصاصی برای هر ردیف'}
              </button>

              <span className="tabular-nums text-[11px] text-[#B8B2A6]">
                مجموع ظرفیت:{' '}
                <strong className="text-[#F5F2EB]">{toPersianDigits(metrics.totalSeats)} صندلی</strong>
                {' · '}ویژه {toPersianDigits(metrics.tierCounts.vip)}
                {' · '}همکف {toPersianDigits(metrics.tierCounts.standard)}
                {' · '}بالکن {toPersianDigits(metrics.tierCounts.balcony)}
              </span>
            </div>

            {customPerRowOpen && (
              <div className="mt-2.5 grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pl-1 sm:grid-cols-4 md:grid-cols-5">
                {layout.seatsPerRow.map((count, rowIdx) => {
                  const rowNumber = rowIdx + 1;
                  const { tier } = getRowTier(rowNumber, layout);
                  const badgeColor =
                    tier === 'vip'
                      ? 'text-[#F2CF88]'
                      : tier === 'balcony'
                        ? 'text-sky-300'
                        : 'text-[#C8C1B4]';
                  return (
                    <label
                      key={rowNumber}
                      className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-[#0E0E11] px-2 py-1.5"
                    >
                      <span className={`shrink-0 text-[10px] font-medium ${badgeColor}`}>
                        ردیف {ROW_PERSIAN_LABELS[rowIdx] ?? toPersianDigits(rowNumber)}
                      </span>
                      <input
                        type="number"
                        min={2}
                        max={24}
                        aria-label={`تعداد صندلی ردیف ${toPersianDigits(rowNumber)}`}
                        value={count}
                        onChange={(e) => handleSingleRowCountChange(rowIdx, Number(e.target.value))}
                        className="tabular-nums w-12 rounded border border-white/15 bg-[#18181F] px-1.5 py-0.5 text-center text-[11px] text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Seats-Per-Column Summary Strip */}
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#9E978B]">
              <span>تعداد صندلی در هر ستون ({toPersianDigits(metrics.maxColumns)} ستون)</span>
              <span>
                {metrics.hasVariableRowCounts
                  ? 'دارای ردیف‌های با ظرفیت متفاوت'
                  : `همه ستون‌ها ${toPersianDigits(layout.rows)} صندلی`}
              </span>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {metrics.seatsPerColumn.map((colCount, idx) => (
                <div
                  key={idx}
                  className="flex min-w-[34px] shrink-0 flex-col items-center rounded border border-white/10 bg-[#0E0E11] px-1 py-1 text-[10px]"
                >
                  <span className="text-[#9E978B]">س{toPersianDigits(idx + 1)}</span>
                  <span className="tabular-nums font-semibold text-[#E5BA68]">
                    {toPersianDigits(colCount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
