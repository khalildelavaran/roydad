import type { Performance, SeatItem, SeatTier } from '../types/ticket.ts';

export const VENUE_HALL_IMAGE = '/src/assets/images/venue_grand_hall_1797461400736.jpg';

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
];

export const SEATS_PER_ROW = 14;

export function getRowTier(row: number): { tier: SeatTier; tierLabel: string } {
  if (row <= 3) {
    return { tier: 'vip', tierLabel: 'جایگاه ویژه (VIP)' };
  }
  if (row <= 7) {
    return { tier: 'standard', tierLabel: 'همکف استاندارد' };
  }
  return { tier: 'balcony', tierLabel: 'بالکن طبقه اول' };
}

export function buildSeatMap(performance: Performance): SeatItem[] {
  const seats: SeatItem[] = [];
  for (let row = 1; row <= 10; row++) {
    const { tier, tierLabel } = getRowTier(row);
    const price = performance.pricing[tier];
    const rowLabel = ROW_PERSIAN_LABELS[row - 1] ?? String(row);
    for (let num = 1; num <= SEATS_PER_ROW; num++) {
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

export function formatSeatPersian(seatId: string): string {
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
    bannerUrl: '/src/assets/images/hero_symphony_concert_1797461400139.jpg',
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
    bannerUrl: '/src/assets/images/banner_persian_traditional_1797461399557.jpg',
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
    bannerUrl: '/src/assets/images/banner_theatrical_drama_1797461400620.jpg',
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
    bannerUrl: '/src/assets/images/banner_piano_recital_1797461400070.jpg',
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
];
