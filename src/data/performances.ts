import type {
  HallBlockConfig,
  Performance,
  SeatItem,
  SeatLayoutConfig,
  SeatTier,
} from '../types/ticket.ts';

export const VENUE_HALL_IMAGE = '/images/venue-grand-hall.jpg';

export interface BannerAssetMeta {
  url: string;
  label: string;
  seoAlt: string;
  keywords: string[];
  width: number;
  height: number;
}

export const BANNER_CATALOG: BannerAssetMeta[] = [
  {
    url: '/images/concert-symphony-orchestra.jpg',
    label: 'ارکستر سمفونیک و کلاسیک',
    seoAlt: 'اجرای ارکستر سمفونیک بزرگ با حضور نوازندگان زهی و بادی زیر نور طلایی صحنه تالار وحدت',
    keywords: ['سمفونیک', 'ارکستر', 'کلاسیک', 'فیلارمونیک', 'همایون'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/concert-persian-traditional.jpg',
    label: 'موسیقی اصیل و سنتی ایرانی',
    seoAlt: 'کنسرت موسیقی سنتی ایرانی با نوازندگی تار، سه‌تار، سنتور و دف در فضایی آکوستیک',
    keywords: ['سنتی', 'اصیل', 'تار', 'سنتور', 'نیستان', 'آواز', 'مقامی'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/theater-dramatic-stage.jpg',
    label: 'تئاتر و نمایش صحنه‌ای',
    seoAlt: 'صحنه نمایش تئاتر دراماتیک معاصر با نورپردازی معماری و اجرای بازیگران روی صحنه',
    keywords: ['تئاتر', 'نمایش', 'صحنه', 'درام', 'پرفورمنس', 'کمدی', 'فیلم', 'سینما', 'اکران', 'مستند'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/concert-piano-recital.jpg',
    label: 'رسیتال پیانو و ویولن مجلسی',
    seoAlt: 'رسیتال دونوازی پیانو گرند و ویولن سولو در سالن کنسرت نئوکلاسیک و مجلسی',
    keywords: ['پیانو', 'ویولن', 'رسیتال', 'مجلسی', 'نئوکلاسیک', 'تکنوازی'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/concert-pop-fusion.jpg',
    label: 'کنسرت پاپ و تلفیقی مدرن',
    seoAlt: 'صحنه پرانرژی کنسرت پاپ و تلفیقی با گروه نوازندگان زنده و نورپردازی طلایی و نیلی در سالن بزرگ',
    keywords: ['پاپ', 'تلفیقی', 'راک', 'آوا', 'زنده', 'جوانان', 'فیوژن'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/concert-jazz-electronic.jpg',
    label: 'موسیقی جز و الکترونیک زنده',
    seoAlt: 'اجرای زنده موسیقی جز و الکترونیک با ساکسیفون برنجی و سینتی‌سایزر زیر نور گرم صحنه',
    keywords: ['جز', 'الکترونیک', 'ساکسیفون', 'سینت', 'بلوز', 'امبینت', 'مدرن'],
    width: 1280,
    height: 720,
  },
  {
    url: '/images/venue-grand-hall.jpg',
    label: 'نمای سالن اصلی و جایگاه‌ها',
    seoAlt: 'نمای داخلی معماری تالار اصلی و چیدمان آکوستیک صندلی‌های تالار هنر پارس',
    keywords: ['تالار', 'سالن', 'همایش', 'جشنواره', 'فستیوال', 'مسابقه', 'رقابت', 'تورنمنت', 'جام'],
    width: 1280,
    height: 720,
  },
];

export function resolveSubjectBanner(titleOrGenre: string, category = ''): BannerAssetMeta {
  const haystack = `${titleOrGenre} ${category}`.toLowerCase();
  for (const item of BANNER_CATALOG) {
    if (item.keywords.some((kw) => haystack.includes(kw))) {
      return item;
    }
  }
  return BANNER_CATALOG[0];
}

export function buildPerformanceImageAlt(perf: {
  title: string;
  category: string;
  venue: string;
  hallName?: string;
  bannerUrl: string;
  bannerAlt?: string;
}): string {
  if (perf.bannerAlt && perf.bannerAlt.trim()) {
    return perf.bannerAlt.trim();
  }
  const matched = BANNER_CATALOG.find((b) => b.url === perf.bannerUrl);
  const hall = perf.hallName ? ` (${perf.hallName})` : '';
  return matched
    ? `${perf.title} — ${perf.category} در ${perf.venue}${hall} | ${matched.seoAlt}`
    : `پوستر رسمی ${perf.title} — ${perf.category} در ${perf.venue}${hall}`;
}

export const ROW_PERSIAN_LABELS = [
  '۱',
  '۲',
  '۳',
  '۴',
  '۵',
  '۶',
  '۷',
  '۸',
  '۹',
  '۱۰',
  '۱۱',
  '۱۲',
  '۱۳',
  '۱۴',
  '۱۵',
  '۱۶',
  '۱۷',
  '۱۸',
  '۱۹',
  '۲۰',
];

export const SEATS_PER_ROW = 14;
export const DEFAULT_ROWS_COUNT = 10;

export const TIER_LABELS: Record<SeatTier, string> = {
  vip: 'جایگاه ویژه (VIP)',
  standard: 'همکف استاندارد',
  balcony: 'بالکن طبقه اول',
};

export interface NormalizedSeatLayout {
  rows: number;
  columns: number;
  aisleAfterColumn: number;
  seatsPerRow: number[];
  tierRows: {
    vip: number;
    standard: number;
    balcony: number;
  };
  blocks?: HallBlockConfig[];
}

export const BLOCK_LAYOUT_PRESETS: {
  id: string;
  label: string;
  blocks: HallBlockConfig[];
}[] = [
  {
    id: 'blocks-3',
    label: '۳ بلوک متقارن',
    blocks: [
      { id: 'blk-r', name: 'بلوک راست', tier: 'standard', rows: 5, columns: 4 },
      { id: 'blk-c', name: 'بلوک مرکزی ویژه', tier: 'vip', rows: 4, columns: 6 },
      { id: 'blk-l', name: 'بلوک چپ', tier: 'standard', rows: 5, columns: 4 },
    ],
  },
  {
    id: 'blocks-6',
    label: '۶ بلوک کنسرتی',
    blocks: [
      { id: 'blk-vr', name: 'راست ویژه', tier: 'vip', rows: 3, columns: 4 },
      { id: 'blk-vc', name: 'مرکزی ویژه', tier: 'vip', rows: 3, columns: 6 },
      { id: 'blk-vl', name: 'چپ ویژه', tier: 'vip', rows: 3, columns: 4 },
      { id: 'blk-sr', name: 'راست همکف', tier: 'standard', rows: 4, columns: 6 },
      { id: 'blk-sl', name: 'چپ همکف', tier: 'standard', rows: 4, columns: 6 },
      { id: 'blk-bc', name: 'بالکن مرکزی', tier: 'balcony', rows: 2, columns: 10 },
    ],
  },
];

export const DEFAULT_SEAT_LAYOUT: NormalizedSeatLayout = {
  rows: DEFAULT_ROWS_COUNT,
  columns: SEATS_PER_ROW,
  aisleAfterColumn: 7,
  seatsPerRow: Array.from({ length: DEFAULT_ROWS_COUNT }, () => SEATS_PER_ROW),
  tierRows: { vip: 3, standard: 4, balcony: 3 },
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeSeatLayout(
  raw?: Partial<SeatLayoutConfig> | null,
): NormalizedSeatLayout {
  if (!raw || typeof raw !== 'object') {
    return {
      rows: DEFAULT_SEAT_LAYOUT.rows,
      columns: DEFAULT_SEAT_LAYOUT.columns,
      aisleAfterColumn: DEFAULT_SEAT_LAYOUT.aisleAfterColumn,
      seatsPerRow: [...DEFAULT_SEAT_LAYOUT.seatsPerRow],
      tierRows: { ...DEFAULT_SEAT_LAYOUT.tierRows },
    };
  }

  const rows = clampInt(raw.rows, DEFAULT_ROWS_COUNT, 3, 20);
  const baseCols = clampInt(raw.columns, SEATS_PER_ROW, 4, 24);
  const rawPerRow = Array.isArray(raw.seatsPerRow) ? raw.seatsPerRow : [];
  const seatsPerRow = Array.from({ length: rows }, (_, idx) =>
    clampInt(rawPerRow[idx], baseCols, 2, 24),
  );
  const maxCols = Math.max(baseCols, ...seatsPerRow);
  const defaultAisle = Math.max(1, Math.floor(maxCols / 2));
  const aisleAfterColumn = clampInt(
    raw.aisleAfterColumn,
    defaultAisle,
    1,
    Math.max(1, maxCols - 1),
  );

  let vipRows = Math.max(1, Math.round(rows * 0.3));
  let balconyRows = Math.max(1, Math.round(rows * 0.3));
  if (rows === 10) {
    vipRows = 3;
    balconyRows = 3;
  }
  let standardRows = Math.max(1, rows - vipRows - balconyRows);
  while (vipRows + standardRows + balconyRows > rows) {
    if (standardRows > 1) standardRows -= 1;
    else if (balconyRows > 1) balconyRows -= 1;
    else if (vipRows > 1) vipRows -= 1;
    else break;
  }
  while (vipRows + standardRows + balconyRows < rows) {
    standardRows += 1;
  }

  if (raw.tierRows && typeof raw.tierRows === 'object') {
    const reqVip = clampInt(raw.tierRows.vip, vipRows, 0, rows);
    const reqStd = clampInt(raw.tierRows.standard, standardRows, 0, rows);
    const reqBal = clampInt(raw.tierRows.balcony, balconyRows, 0, rows);
    if (reqVip + reqStd + reqBal === rows) {
      vipRows = reqVip;
      standardRows = reqStd;
      balconyRows = reqBal;
    } else {
      // Preserve VIP and Balcony proportionally when user adjusts total rows
      const nextVip = Math.min(rows, reqVip);
      const nextBal = Math.min(rows - nextVip, reqBal);
      const nextStd = rows - nextVip - nextBal;
      vipRows = nextVip;
      standardRows = nextStd;
      balconyRows = nextBal;
    }
  }

  let blocks: HallBlockConfig[] | undefined;
  if (Array.isArray(raw.blocks) && raw.blocks.length > 0) {
    blocks = raw.blocks.slice(0, 8).map((b, idx) => {
      const safeTier: SeatTier =
        b && (b.tier === 'vip' || b.tier === 'standard' || b.tier === 'balcony')
          ? b.tier
          : 'standard';
      const safeName =
        b && typeof b.name === 'string' && b.name.replace(/[\r\n<>]/g, '').trim()
          ? b.name.replace(/[\r\n<>]/g, '').trim().slice(0, 36)
          : `بلوک ${toPersianDigits(idx + 1)}`;
      const safeId =
        b && typeof b.id === 'string' && b.id.trim()
          ? b.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || `blk-${idx + 1}`
          : `blk-${idx + 1}`;
      return {
        id: safeId,
        name: safeName,
        tier: safeTier,
        rows: clampInt(b?.rows, 3, 1, 12),
        columns: clampInt(b?.columns, 4, 2, 16),
      };
    });
  }

  return {
    rows,
    columns: maxCols,
    aisleAfterColumn,
    seatsPerRow,
    tierRows: { vip: vipRows, standard: standardRows, balcony: balconyRows },
    ...(blocks ? { blocks } : {}),
  };
}

export interface SeatLayoutMetrics {
  layout: NormalizedSeatLayout;
  isBlockMode: boolean;
  totalSeats: number;
  maxColumns: number;
  seatsPerColumn: number[];
  tierCounts: Record<SeatTier, number>;
  hasVariableRowCounts: boolean;
  blockCount: number;
}

export function getSeatLayoutMetrics(raw?: Partial<SeatLayoutConfig> | null): SeatLayoutMetrics {
  const layout = normalizeSeatLayout(raw);
  const tierCounts: Record<SeatTier, number> = { vip: 0, standard: 0, balcony: 0 };

  if (layout.blocks && layout.blocks.length > 0) {
    let totalSeats = 0;
    let maxColumns = 0;
    for (const blk of layout.blocks) {
      const cap = blk.rows * blk.columns;
      totalSeats += cap;
      tierCounts[blk.tier] += cap;
      if (blk.columns > maxColumns) maxColumns = blk.columns;
    }
    const seatsPerColumn = Array.from({ length: Math.max(1, maxColumns) }, (_, colIdx) => {
      const colNumber = colIdx + 1;
      return layout.blocks!.reduce(
        (acc, blk) => acc + (colNumber <= blk.columns ? blk.rows : 0),
        0,
      );
    });
    return {
      layout,
      isBlockMode: true,
      totalSeats,
      maxColumns: Math.max(1, maxColumns),
      seatsPerColumn,
      tierCounts,
      hasVariableRowCounts: false,
      blockCount: layout.blocks.length,
    };
  }

  const maxColumns = Math.max(layout.columns, ...layout.seatsPerRow);
  const seatsPerColumn = Array.from({ length: maxColumns }, (_, colIdx) => {
    const colNumber = colIdx + 1;
    return layout.seatsPerRow.reduce((acc, rowCount) => acc + (colNumber <= rowCount ? 1 : 0), 0);
  });

  let totalSeats = 0;
  for (let row = 1; row <= layout.rows; row++) {
    const count = layout.seatsPerRow[row - 1] ?? layout.columns;
    totalSeats += count;
    const { tier } = getRowTier(row, layout);
    tierCounts[tier] += count;
  }

  const firstCount = layout.seatsPerRow[0] ?? layout.columns;
  const hasVariableRowCounts = layout.seatsPerRow.some((cnt) => cnt !== firstCount);

  return {
    layout,
    isBlockMode: false,
    totalSeats,
    maxColumns,
    seatsPerColumn,
    tierCounts,
    hasVariableRowCounts,
    blockCount: 0,
  };
}

export function getSeatTierFromId(
  seatId: string,
  rawLayout?: Partial<SeatLayoutConfig> | null,
): { tier: SeatTier; tierLabel: string; row: number; col: number; blockIndex?: number; blockName?: string } {
  const layout = normalizeSeatLayout(rawLayout);
  const blockMatch = /^B(\d+)-R(\d+)-S(\d+)$/.exec(seatId);
  if (blockMatch) {
    const blockIndex = Number(blockMatch[1]);
    const row = Number(blockMatch[2]);
    const col = Number(blockMatch[3]);
    const block = layout.blocks?.[blockIndex - 1];
    const tier: SeatTier = block?.tier ?? 'standard';
    return {
      tier,
      tierLabel: TIER_LABELS[tier],
      row,
      col,
      blockIndex,
      blockName: block?.name,
    };
  }
  const rowMatch = /^R(\d+)-S(\d+)$/.exec(seatId);
  const row = rowMatch ? Number(rowMatch[1]) : 5;
  const col = rowMatch ? Number(rowMatch[2]) : 1;
  const { tier, tierLabel } = getRowTier(row, layout);
  return { tier, tierLabel, row, col };
}

export function isValidSeatIdForLayout(
  seatId: string,
  raw?: Partial<SeatLayoutConfig> | null,
): boolean {
  const layout = normalizeSeatLayout(raw);
  if (layout.blocks && layout.blocks.length > 0) {
    const match = /^B(\d+)-R(\d+)-S(\d+)$/.exec(seatId);
    if (!match) return false;
    const blockIdx = Number(match[1]);
    const row = Number(match[2]);
    const col = Number(match[3]);
    const block = layout.blocks[blockIdx - 1];
    if (!block) return false;
    return row >= 1 && row <= block.rows && col >= 1 && col <= block.columns;
  }

  const match = /^R(\d+)-S(\d+)$/.exec(seatId);
  if (!match) return false;
  const row = Number(match[1]);
  const col = Number(match[2]);
  if (row < 1 || row > layout.rows) return false;
  const rowSeatsCount = layout.seatsPerRow[row - 1] ?? layout.columns;
  return col >= 1 && col <= rowSeatsCount;
}

export const VIP_LOUNGE_PRICE_PER_SEAT = 350000;
export const VIP_LOUNGE_LABEL = 'پکیج پذیرایی و لانج اختصاصی VIP';

export interface PromoCodeDefinition {
  code: string;
  label: string;
  type: 'percent' | 'fixed';
  value: number;
  minSeats: number;
  minSubtotal?: number;
  description: string;
}

export const PROMO_CODES: PromoCodeDefinition[] = [
  {
    code: 'PARS10',
    label: 'تخفیف ۱۰ درصدی ویژه تالار',
    type: 'percent',
    value: 10,
    minSeats: 1,
    description: '۱۰٪ کسر از مبلغ سفارش',
  },
  {
    code: 'GROUP15',
    label: 'بن تخفیف گروهی ۱۵ درصدی',
    type: 'percent',
    value: 15,
    minSeats: 3,
    description: 'ویژه خرید ۳ صندلی یا بیشتر',
  },
  {
    code: 'WELCOME200',
    label: 'بن تخفیف ثابت ۲۰۰٬۰۰۰ تومانی',
    type: 'fixed',
    value: 200000,
    minSeats: 1,
    minSubtotal: 800000,
    description: 'ویژه سفارش‌های بالای ۸۰۰٬۰۰۰ تومان',
  },
  {
    code: 'VIP250',
    label: 'تخفیف ویژه ۲۵۰٬۰۰۰ تومانی',
    type: 'fixed',
    value: 250000,
    minSeats: 2,
    description: 'ویژه سفارش‌های ۲ صندلی و بیشتر',
  },
];

export function normalizePromoCode(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim()
    .toUpperCase();
}

export function evaluatePromoCode(
  rawCode: string,
  grossSubtotal: number,
  seatCount: number,
):
  | {
      valid: true;
      promo: PromoCodeDefinition;
      discountAmount: number;
    }
  | {
      valid: false;
      error: string;
    } {
  const code = normalizePromoCode(rawCode);
  if (!code) {
    return { valid: false, error: 'لطفاً کد تخفیف را وارد کنید.' };
  }
  const promo = PROMO_CODES.find((p) => p.code === code);
  if (!promo) {
    return { valid: false, error: 'کد تخفیف واردشده معتبر نیست یا منقضی شده است.' };
  }
  if (seatCount <= 0) {
    return { valid: false, error: 'ابتدا حداقل یک صندلی انتخاب کنید تا تخفیف اعمال شود.' };
  }
  if (seatCount < promo.minSeats) {
    return {
      valid: false,
      error: `کد ${promo.code} نیازمند انتخاب حداقل ${toPersianDigits(promo.minSeats)} صندلی است.`,
    };
  }
  if (promo.minSubtotal && grossSubtotal < promo.minSubtotal) {
    return {
      valid: false,
      error: `حداقل مبلغ سفارش برای کد ${promo.code} برابر ${formatToman(promo.minSubtotal)} است.`,
    };
  }
  const rawDiscount =
    promo.type === 'percent'
      ? Math.round((grossSubtotal * promo.value) / 100)
      : promo.value;
  const discountAmount = Math.max(0, Math.min(rawDiscount, grossSubtotal));
  return { valid: true, promo, discountAmount };
}

export function getRowTier(
  row: number,
  rawLayout?: Partial<SeatLayoutConfig> | null,
): { tier: SeatTier; tierLabel: string } {
  const vipEnd = rawLayout ? normalizeSeatLayout(rawLayout).tierRows.vip : 3;
  const standardEnd = rawLayout
    ? vipEnd + normalizeSeatLayout(rawLayout).tierRows.standard
    : 7;

  if (row <= vipEnd) {
    return { tier: 'vip', tierLabel: 'جایگاه ویژه (VIP)' };
  }
  if (row <= standardEnd) {
    return { tier: 'standard', tierLabel: 'همکف استاندارد' };
  }
  return { tier: 'balcony', tierLabel: 'بالکن طبقه اول' };
}

export function buildSeatMap(
  performance: Performance,
  layoutOverride?: Partial<SeatLayoutConfig> | null,
): SeatItem[] {
  const layout = normalizeSeatLayout(layoutOverride ?? performance.seatLayout);
  const seats: SeatItem[] = [];

  if (layout.blocks && layout.blocks.length > 0) {
    layout.blocks.forEach((blk, bIdx) => {
      const blockIndex = bIdx + 1;
      const tierLabel = TIER_LABELS[blk.tier];
      const price = performance.pricing[blk.tier];
      for (let row = 1; row <= blk.rows; row++) {
        const rowLabel = ROW_PERSIAN_LABELS[row - 1] ?? toPersianDigits(row);
        for (let num = 1; num <= blk.columns; num++) {
          seats.push({
            id: `B${blockIndex}-R${row}-S${num}`,
            row,
            rowLabel,
            number: num,
            tier: blk.tier,
            tierLabel,
            price,
            blockIndex,
            blockId: blk.id,
            blockName: blk.name,
          });
        }
      }
    });
    return seats;
  }

  for (let row = 1; row <= layout.rows; row++) {
    const { tier, tierLabel } = getRowTier(row, layout);
    const price = performance.pricing[tier];
    const rowLabel = ROW_PERSIAN_LABELS[row - 1] ?? toPersianDigits(row);
    const rowCount = layout.seatsPerRow[row - 1] ?? layout.columns;
    for (let num = 1; num <= rowCount; num++) {
      seats.push({
        id: `R${row}-S${num}`,
        row,
        rowLabel,
        number: num,
        tier,
        tierLabel,
        price,
      });
    }
  }
  return seats;
}

export function formatSeatPersian(
  seatId: string,
  rawLayout?: Partial<SeatLayoutConfig> | null,
): string {
  const blockMatch = /^B(\d+)-R(\d+)-S(\d+)$/.exec(seatId);
  if (blockMatch) {
    const blockIdx = Number(blockMatch[1]);
    const row = Number(blockMatch[2]);
    const num = Number(blockMatch[3]);
    const blockName = rawLayout?.blocks?.[blockIdx - 1]?.name ?? `بلوک ${toPersianDigits(blockIdx)}`;
    return `${blockName} · ردیف ${toPersianDigits(row)} · صندلی ${toPersianDigits(num)}`;
  }
  const match = /^R(\d+)-S(\d+)$/.exec(seatId);
  if (!match) return seatId;
  const row = Number(match[1]);
  const num = Number(match[2]);
  return `ردیف ${toPersianDigits(row)} · صندلی ${toPersianDigits(num)}`;
}

export function toPersianDigits(input: string | number): string {
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => persian[Number(d)] ?? d);
}

export function formatToman(amount: number): string {
  return `${toPersianDigits(amount.toLocaleString('en-US'))} تومان`;
}

export function resolveTicketSchedule(
  ticket: { performanceId: string; sessionId?: string; dateLabel?: string },
  performances: Performance[],
): { startIso: string; endIso: string; durationMinutes: number } | null {
  const perf = performances.find((p) => p.id === ticket.performanceId);
  if (!perf) return null;
  const session =
    perf.sessions.find((s) => s.id === ticket.sessionId) ??
    perf.sessions.find((s) => ticket.dateLabel && s.dateLabel === ticket.dateLabel) ??
    perf.sessions[0];
  if (!session?.startIso) return null;
  const startDate = new Date(session.startIso);
  if (Number.isNaN(startDate.getTime())) return null;
  const durationMinutes = session.durationMinutes ?? 90;
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);
  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
    durationMinutes,
  };
}

export const INITIAL_PERFORMANCES: Performance[] = [
  {
    id: 'symphony-autumn-nights',
    title: 'کنسرت بزرگ ارکستر سمفونیک شب‌های پاییزی',
    subtitle: 'اجرای آثار کلاسیک و قطعات منتخب سینمایی با حضور ۷۰ نوازنده',
    category: 'ارکستر سمفونیک',
    venue: 'تالار وحدت تهران',
    hallName: 'سالن اصلی تالار وحدت',
    dateLabel: 'پنج‌شنبه ۲۵ دی ۱۴۰۵',
    timeLabel: '۲۱:۰۰',
    duration: '۱۱۰ دقیقه',
    directorOrMaestro: 'رهبر ارکستر: استاد شهریار فرهادی',
    description:
      'شبی باشکوه در تالار وحدت با اجرای سمفونی‌های ماندگار و قطعات تنظیم‌شده برای ارکستر بزرگ زهی و بادی، همراه با نورپردازی صحنه‌ای و صدابرداری آکوستیک.',
    bannerUrl: '/images/concert-symphony-orchestra.jpg',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 1450000,
      standard: 950000,
      balcony: 650000,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'پنج‌شنبه ۲۵ دی ۱۴۰۵',
        timeLabel: '۲۱:۰۰',
        remainingEstimate: 94,
        startIso: '2027-01-15T21:00:00+03:30',
        durationMinutes: 110,
      },
      {
        id: 's2',
        dateLabel: 'جمعه ۲۶ دی ۱۴۰۵',
        timeLabel: '۲۱:۰۰',
        remainingEstimate: 112,
        startIso: '2027-01-16T21:00:00+03:30',
        durationMinutes: 110,
      },
    ],
    initialBookedSeats: [
      'R1-S6', 'R1-S7', 'R1-S8', 'R1-S9',
      'R2-S5', 'R2-S6', 'R2-S7', 'R2-S8', 'R2-S9', 'R2-S10',
      'R3-S7', 'R3-S8',
      'R4-S4', 'R4-S5', 'R4-S6', 'R4-S11', 'R4-S12',
      'R5-S7', 'R5-S8', 'R5-S9',
      'R6-S3', 'R6-S4',
      'R8-S6', 'R8-S7', 'R8-S8',
    ],
  },
  {
    id: 'persian-ensemble-neyestan',
    title: 'کنسرت موسیقی اصیل ایرانی «نوای نیستان»',
    subtitle: 'بداهه‌نوازی تار، سه‌تار، سنتور و دف در دستگاه همایون و اصفهان',
    category: 'موسیقی سنتی',
    venue: 'تالار رودکی تهران',
    hallName: 'سالن اصلی تالار رودکی',
    dateLabel: 'جمعه ۲۶ دی ۱۴۰۵',
    timeLabel: '۲۰:۳۰',
    duration: '۹۵ دقیقه',
    directorOrMaestro: 'سرپرست گروه: استاد بهرام کیانی',
    description:
      'هم‌نشینی سازهای اصیل ایرانی در فضایی صمیمی و آکوستیک؛ اجرای تصنیف‌های کلاسیک و قطعات نوآورانه بر اساس اشعار حافظ و مولانا.',
    bannerUrl: '/images/concert-persian-traditional.jpg',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 1200000,
      standard: 850000,
      balcony: 580000,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'جمعه ۲۶ دی ۱۴۰۵',
        timeLabel: '۲۰:۳۰',
        remainingEstimate: 105,
        startIso: '2027-01-16T20:30:00+03:30',
        durationMinutes: 95,
      },
      {
        id: 's2',
        dateLabel: 'شنبه ۲۷ دی ۱۴۰۵',
        timeLabel: '۲۰:۳۰',
        remainingEstimate: 124,
        startIso: '2027-01-17T20:30:00+03:30',
        durationMinutes: 95,
      },
    ],
    initialBookedSeats: [
      'R1-S5', 'R1-S6', 'R1-S7', 'R1-S8',
      'R2-S6', 'R2-S7', 'R2-S8', 'R2-S9',
      'R4-S6', 'R4-S7', 'R4-S8', 'R4-S9',
      'R5-S5', 'R5-S6',
      'R9-S7', 'R9-S8',
    ],
  },
  {
    id: 'drama-shadows-of-light',
    title: 'نمایش برگزیده «سایه‌های روشنایی»',
    subtitle: 'اثر دراماتیک معاصر با طراحی صحنه معماری و موسیقی زنده',
    category: 'تئاتر صحنه‌ای',
    venue: 'مجموعه تئاتر شهر',
    hallName: 'سالن اصلی تئاتر شهر',
    dateLabel: 'چهارشنبه ۲۴ دی ۱۴۰۵',
    timeLabel: '۱۹:۳۰',
    duration: '۸۵ دقیقه',
    directorOrMaestro: 'کارگردان: مهران ناصری',
    description:
      'روایتی انسانی و پرکشش درباره انتخاب، حافظه و نور در میان سایه‌ها؛ برنده تندیس بهترین طراحی صحنه و نورپردازی جشنواره تئاتر.',
    bannerUrl: '/images/theater-dramatic-stage.jpg',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 980000,
      standard: 720000,
      balcony: 490000,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'چهارشنبه ۲۴ دی ۱۴۰۵',
        timeLabel: '۱۹:۳۰',
        remainingEstimate: 108,
        startIso: '2027-01-14T19:30:00+03:30',
        durationMinutes: 85,
      },
      {
        id: 's2',
        dateLabel: 'پنج‌شنبه ۲۵ دی ۱۴۰۵',
        timeLabel: '۱۹:۳۰',
        remainingEstimate: 118,
        startIso: '2027-01-15T19:30:00+03:30',
        durationMinutes: 85,
      },
    ],
    initialBookedSeats: [
      'R1-S7', 'R1-S8', 'R1-S9', 'R1-S10',
      'R2-S4', 'R2-S5', 'R2-S8', 'R2-S9',
      'R3-S6', 'R3-S7',
      'R5-S7', 'R5-S8', 'R5-S9',
      'R6-S6', 'R6-S7',
    ],
  },
  {
    id: 'piano-violin-white-silence',
    title: 'رسیتال دونوازی پیانو و ویولن «سکوت سپید»',
    subtitle: 'اجرای سونات‌های مدرن و نئوکلاسیک در سالن آکوستیک برج میلاد',
    category: 'رسیتال مجلسی',
    venue: 'مرکز همایش‌های برج میلاد',
    hallName: 'سالن سعدی برج میلاد',
    dateLabel: 'شنبه ۲۷ دی ۱۴۰۵',
    timeLabel: '۲۱:۳۰',
    duration: '۹۰ دقیقه',
    directorOrMaestro: 'پیانو: سارا سپهری · ویولن: آرمین راد',
    description:
      'گفت‌وگوی ظریف و احساسی پیانو گرند و ویولن سولو زیر نور متمرکز صحنه؛ برنامه‌ای ویژه علاقه‌مندان به موسیقی نئوکلاسیک و مینیمال.',
    bannerUrl: '/images/concert-piano-recital.jpg',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 1350000,
      standard: 920000,
      balcony: 620000,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'شنبه ۲۷ دی ۱۴۰۵',
        timeLabel: '۲۱:۳۰',
        remainingEstimate: 115,
        startIso: '2027-01-17T21:30:00+03:30',
        durationMinutes: 90,
      },
      {
        id: 's2',
        dateLabel: 'یک‌شنبه ۲۸ دی ۱۴۰۵',
        timeLabel: '۲۱:۳۰',
        remainingEstimate: 128,
        startIso: '2027-01-18T21:30:00+03:30',
        durationMinutes: 90,
      },
    ],
    initialBookedSeats: [
      'R1-S6', 'R1-S7', 'R1-S8',
      'R2-S6', 'R2-S7', 'R2-S8',
      'R3-S5', 'R3-S6', 'R3-S9', 'R3-S10',
      'R4-S7', 'R4-S8',
      'R7-S6', 'R7-S7',
    ],
  },
  {
    id: 'pop-fusion-avaye-shab',
    title: 'کنسرت بزرگ پاپ و تلفیقی «آوای شب»',
    subtitle: 'اجرای پرانرژی قطعات جدید و ریتمیک با بند کامل و طراحی نور اختصاصی',
    category: 'پاپ و تلفیقی',
    venue: 'رویال هال اسپیناس پالاس',
    hallName: 'رویال هال اصلی',
    dateLabel: 'پنج‌شنبه ۲ بهمن ۱۴۰۵',
    timeLabel: '۲۱:۴۵',
    duration: '۱۲۰ دقیقه',
    directorOrMaestro: 'خواننده و سرپرست گروه: سهراب بهرامی',
    description:
      'شبی پرهیجان در رویال هال اسپیناس پالاس با چیدمان ۶ بلوکی اختصاصی، اجرای زنده گیتار الکتریک، کیبورد، پرکاشن و هم‌خوانی تماشاگران زیر نورپردازی صحنه‌ای مدرن.',
    bannerUrl: '/images/concert-pop-fusion.jpg',
    bannerAlt:
      'کنسرت بزرگ پاپ و تلفیقی آوای شب روی صحنه نورپردازی‌شده رویال هال اسپیناس پالاس با بند زنده',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 1650000,
      standard: 1100000,
      balcony: 740000,
    },
    seatLayout: {
      rows: 10,
      columns: 14,
      blocks: BLOCK_LAYOUT_PRESETS[1].blocks,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'پنج‌شنبه ۲ بهمن ۱۴۰۵',
        timeLabel: '۲۱:۴۵',
        remainingEstimate: 102,
        startIso: '2027-01-22T21:45:00+03:30',
        durationMinutes: 120,
      },
      {
        id: 's2',
        dateLabel: 'جمعه ۳ بهمن ۱۴۰۵',
        timeLabel: '۲۱:۴۵',
        remainingEstimate: 114,
        startIso: '2027-01-23T21:45:00+03:30',
        durationMinutes: 120,
      },
    ],
    initialBookedSeats: [
      'B1-R1-S2', 'B1-R2-S3',
      'B2-R1-S3', 'B2-R1-S4', 'B2-R2-S2', 'B2-R2-S3',
      'B3-R1-S1', 'B3-R2-S2',
      'B4-R1-S4', 'B4-R2-S3',
      'B5-R1-S2', 'B6-R1-S5',
    ],
  },
  {
    id: 'jazz-electronic-midnight',
    title: 'شب موسیقی جز و الکترونیک «نبض نیمه‌شب»',
    subtitle: 'هم‌نوازی ساکسیفون برنجی، سینتی‌سایزر آنالوگ و ضرب‌آهنگ‌های مدرن',
    category: 'جز و الکترونیک',
    venue: 'تالار حافظ شیراز',
    hallName: 'تالار اصلی حافظ',
    dateLabel: 'جمعه ۳ بهمن ۱۴۰۵',
    timeLabel: '۲۱:۰۰',
    duration: '۹۵ دقیقه',
    directorOrMaestro: 'ساکسیفون: امیرحسین شریفی · الکترونیک: نیلوفر پارسایی',
    description:
      'تجربه‌ای متفاوت از بداهه‌نوازی جز معاصر در ترکیب با بافت‌های الکترونیک و آکوستیک زنده در تالار حافظ شیراز با چیدمان سه بلوکی متقارن.',
    bannerUrl: '/images/concert-jazz-electronic.jpg',
    bannerAlt:
      'اجرای زنده شب موسیقی جز و الکترونیک نبض نیمه‌شب با ساکسیفون و سینتی‌سایزر در تالار حافظ شیراز',
    isFeatured: true,
    isActive: true,
    pricing: {
      vip: 1280000,
      standard: 890000,
      balcony: 600000,
    },
    seatLayout: {
      rows: 10,
      columns: 14,
      blocks: BLOCK_LAYOUT_PRESETS[0].blocks,
    },
    sessions: [
      {
        id: 's1',
        dateLabel: 'جمعه ۳ بهمن ۱۴۰۵',
        timeLabel: '۲۱:۰۰',
        remainingEstimate: 56,
        startIso: '2027-01-23T21:00:00+03:30',
        durationMinutes: 95,
      },
      {
        id: 's2',
        dateLabel: 'شنبه ۴ بهمن ۱۴۰۵',
        timeLabel: '۲۱:۰۰',
        remainingEstimate: 62,
        startIso: '2027-01-24T21:00:00+03:30',
        durationMinutes: 95,
      },
    ],
    initialBookedSeats: [
      'B1-R2-S2',
      'B2-R1-S3', 'B2-R1-S4', 'B2-R2-S2',
      'B3-R1-S2', 'B3-R3-S3',
    ],
  },
];
