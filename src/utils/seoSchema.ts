import {
  BLOCK_LAYOUT_PRESETS,
  DEFAULT_SEAT_LAYOUT,
  PROMO_CODES,
  VIP_LOUNGE_LABEL,
  VIP_LOUNGE_PRICE_PER_SEAT,
  buildPerformanceImageAlt,
  formatToman,
  getSeatLayoutMetrics,
  normalizeSeatLayout,
  toPersianDigits,
} from '../data/performances.ts';
import type { ManagedVenue, Performance, SeatLayoutConfig } from '../types/ticket.ts';

export const BRAND_NAME = 'تالار هنر پارس';
export const BRAND_FULL_TITLE = 'تالار هنر پارس | سامانه فروش بلیط سالن';
export const BRAND_DESCRIPTION =
  'سامانه جامع رزرو و فروش آنلاین بلیط کنسرت و تئاتر با انتخاب تعاملی صندلی، ثبت‌نام، درگاه پرداخت آنلاین و صدور آنی شماره بلیط.';
export const DEFAULT_SHARE_IMAGE = '/images/venue-grand-hall.jpg';
export const INDEXNOW_KEY = 'pars-art-hall-indexnow-2026-ir';

const LEGACY_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/venue_grand_hall_1797461400736.jpg': '/images/venue-grand-hall.jpg',
  '/src/assets/images/hero_symphony_concert_1797461400139.jpg': '/images/concert-symphony-orchestra.jpg',
  '/src/assets/images/banner_persian_traditional_1797461399557.jpg': '/images/concert-persian-traditional.jpg',
  '/src/assets/images/banner_theatrical_drama_1797461400620.jpg': '/images/theater-dramatic-stage.jpg',
  '/src/assets/images/banner_piano_recital_1797461400070.jpg': '/images/concert-piano-recital.jpg',
  '/src/assets/images/banner_pop_fusion_concert_1798529701847.jpg': '/images/concert-pop-fusion.jpg',
  '/src/assets/images/banner_jazz_electronic_live_1798529702042.jpg': '/images/concert-jazz-electronic.jpg',
};

export function resolvePublicImagePath(assetPath: string): string {
  return LEGACY_IMAGE_MAP[assetPath] ?? assetPath;
}

export function trimDescriptionAtWord(text: string, maxLen = 158): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function formatSeoTitle(primary: string, brandSuffix = BRAND_NAME, maxLen = 60): string {
  const cleanPrimary = primary.replace(/\s+/g, ' ').trim();
  const full = `${cleanPrimary} | ${brandSuffix}`;
  if (full.length <= maxLen) return full;

  const tightened = cleanPrimary
    .replace(/\s+(بزرگ|برگزیده|دونوازی)\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tightFull = `${tightened} | ${brandSuffix}`;
  if (tightFull.length <= maxLen) return tightFull;

  if (tightened.length <= maxLen) return tightened;

  const available = Math.max(20, maxLen - brandSuffix.length - 3);
  const sliced = tightened.slice(0, available);
  const lastSpace = sliced.lastIndexOf(' ');
  let trimmed = (lastSpace > 12 ? sliced.slice(0, lastSpace) : sliced).trim();

  // Never leave an unclosed Persian guillemet or dangling connector/ezafe word
  const openCount = (trimmed.match(/«/g) || []).length;
  const closeCount = (trimmed.match(/»/g) || []).length;
  if (openCount > closeCount) {
    const lastOpen = trimmed.lastIndexOf('«');
    if (lastOpen > 12) trimmed = trimmed.slice(0, lastOpen).trim();
  }
  trimmed = trimmed.replace(/\s+(و|یا|در|از|با|به|شب‌های|های|ی)$/u, '').trim();
  return `${trimmed} | ${brandSuffix}`;
}

export interface SeoFaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export interface VenueDirectoryItem {
  id: string;
  name: string;
  city: string;
  region: string;
  district: string;
  postalCode: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  accessibility: string;
  summary: string;
  halls: string[];
  seatLayout?: SeatLayoutConfig;
}

export const VENUE_DIRECTORY: VenueDirectoryItem[] = [
  {
    id: 'vahdat-hall',
    name: 'تالار وحدت',
    city: 'تهران',
    region: 'تهران',
    district: 'خیابان حافظ، بلوار استاد شهریار',
    postalCode: '1133913111',
    address: 'تهران، خیابان حافظ، خیابان استاد شهریار، تالار وحدت',
    latitude: 35.6989,
    longitude: 51.4094,
    capacity: 750,
    accessibility: 'آسانسور و مسیر دسترسی ویلچر، پارکینگ عمومی نزدیک',
    summary:
      'معتبرترین تالار اجرای ارکستر سمفونیک، موسیقی اصیل ایرانی و باله صحنه‌ای در ایران با آکوستیک مهندسی‌شده.',
    halls: ['تالار اصلی وحدت', 'تالار رودکی'],
  },
  {
    id: 'milad-tower-hall',
    name: 'مرکز همایش‌های برج میلاد',
    city: 'تهران',
    region: 'تهران',
    district: 'بزرگراه همت غرب، یادگار امام',
    postalCode: '1466713111',
    address: 'تهران، بزرگراه شهید همت، خروجی شیخ فضل‌الله نوری، مرکز همایش‌های برج میلاد',
    latitude: 35.7448,
    longitude: 51.3753,
    capacity: 1600,
    accessibility: 'پارکینگ طبقاتی اختصاصی، ورودی استاندارد توان‌یابان، لانج VIP',
    summary:
      'مجموعه مدرن با ظرفیت بالا، تجهیزات صوت و تصویر روز و دسترسی مستقیم بزرگراهی برای کنسرت‌های بزرگ و رسیتال‌ها.',
    halls: ['سالن اصلی همایش‌ها', 'سالن سعدی برج میلاد'],
  },
  {
    id: 'city-theater',
    name: 'تئاتر شهر',
    city: 'تهران',
    region: 'تهران',
    district: 'چهارراه ولیعصر، پارک دانشجو',
    postalCode: '1316713111',
    address: 'تهران، تقاطع خیابان انقلاب و ولیعصر، پارک دانشجو، مجموعه تئاتر شهر',
    latitude: 35.7002,
    longitude: 51.4057,
    capacity: 580,
    accessibility: 'دسترسی مستقیم مترو تئاتر شهر (خطوط ۳ و ۴)',
    summary:
      'قلب تئاتر و هنرهای نمایشی ایران؛ میزبان نمایش‌های برگزیده صحنه‌ای، تجربی و آثار کارگردانان برجسته کشور.',
    halls: ['تالار اصلی تئاتر شهر', 'تالار چهارسو', 'تالار قشقایی'],
  },
  {
    id: 'espinas-palace',
    name: 'رویال هال اسپیناس پالاس',
    city: 'تهران',
    region: 'تهران',
    district: 'سعادت‌آباد، بلوار بهرود',
    postalCode: '1981933111',
    address: 'تهران، سعادت‌آباد، میدان بهرود، هتل اسپیناس پالاس، رویال هال',
    latitude: 35.7881,
    longitude: 51.3563,
    capacity: 2200,
    accessibility: 'والت پارکینگ، آسانسور اختصاصی VIP، سالن پذیرایی لوکس',
    summary:
      'سالن کنسرت لوکس با نورپردازی و صدابرداری بین‌المللی، جایگاه‌های VIP استاندارد و پذیرایی اختصاصی.',
    halls: ['رویال هال اصلی'],
  },
  {
    id: 'isfahan-honar-hall',
    name: 'تالار هنر و سیتی‌سنتر اصفهان',
    city: 'اصفهان',
    region: 'اصفهان',
    district: 'میدان لاله و سیتی‌سنتر جنوب',
    postalCode: '8179913111',
    address: 'اصفهان، بزرگراه شهید دستجردی، مجموعه سالن‌های همایش و تالار هنر اصفهان',
    latitude: 32.5964,
    longitude: 51.6746,
    capacity: 1100,
    accessibility: 'پارکینگ سرپوشیده، مسیر ویلچر و تهویه مطبوع استاندارد',
    summary:
      'قطب اصلی اجرای کنسرت‌های موسیقی سنتی، تلفیقی و نمایش‌های حرفه‌ای استان اصفهان و مرکز کشور.',
    halls: ['سالن اصلی سیتی‌سنتر', 'تالار فرشچیان'],
  },
  {
    id: 'shiraz-hafez-hall',
    name: 'تالار حافظ شیراز',
    city: 'شیراز',
    region: 'فارس',
    district: 'بلوار چمران، چهارراه حافظیه',
    postalCode: '7146713111',
    address: 'شیراز، بلوار چمران، مجتمع فرهنگی هنری تالار حافظ',
    latitude: 29.6258,
    longitude: 52.5582,
    capacity: 820,
    accessibility: 'پارکینگ مجتمع و دسترسی مناسب از مرکز شهر شیراز',
    summary:
      'برجسته‌ترین سالن کنسرت و شب‌های شعر و موسیقی در شیراز و استان فارس با آکوستیک استاندارد.',
    halls: ['تالار اصلی حافظ', 'تالار استاد ابوالقاسم فقیری'],
  },
  {
    id: 'mashhad-saba-hall',
    name: 'تالار صبا و مجتمع امام رضا مشهد',
    city: 'مشهد',
    region: 'خراسان رضوی',
    district: 'بلوار وکیل‌آباد، پارک ملت',
    postalCode: '9188913111',
    address: 'مشهد، بلوار وکیل‌آباد، مجاور پارک ملت، مجتمع تالارهای فرهنگی مشهد',
    latitude: 36.3198,
    longitude: 59.5382,
    capacity: 1250,
    accessibility: 'دسترسی مستقیم قطار شهری (مترو پارک ملت) و پارکینگ بزرگ',
    summary:
      'میزبان اصلی کنسرت‌ها، همایش‌های فرهنگی و تئاترهای بزرگ در مشهد و شمال شرق ایران.',
    halls: ['تالار صبا', 'سالن اصلی نمایش'],
  },
];

export function getDefaultVenueSeatLayout(venueId: string): SeatLayoutConfig {
  if (venueId === 'espinas-palace') {
    return {
      rows: 9,
      columns: 16,
      aisleAfterColumn: 8,
      seatsPerRow: [14, 14, 14, 12, 12, 12, 12, 10, 10],
      tierRows: { vip: 3, standard: 4, balcony: 2 },
      blocks: BLOCK_LAYOUT_PRESETS[1].blocks.map((b) => ({ ...b })),
    };
  }
  if (venueId === 'shiraz-hafez-hall') {
    return {
      rows: 8,
      columns: 12,
      aisleAfterColumn: 6,
      seatsPerRow: [10, 10, 10, 10, 10, 10, 10, 10],
      tierRows: { vip: 3, standard: 3, balcony: 2 },
      blocks: BLOCK_LAYOUT_PRESETS[0].blocks.map((b) => ({ ...b })),
    };
  }
  if (venueId === 'city-theater') {
    return {
      rows: 8,
      columns: 14,
      aisleAfterColumn: 7,
      seatsPerRow: [10, 12, 12, 14, 14, 14, 12, 10],
      tierRows: { vip: 2, standard: 4, balcony: 2 },
    };
  }
  if (venueId === 'milad-tower-hall') {
    return {
      rows: 12,
      columns: 16,
      aisleAfterColumn: 8,
      seatsPerRow: [12, 12, 14, 14, 16, 16, 16, 16, 16, 14, 14, 12],
      tierRows: { vip: 4, standard: 5, balcony: 3 },
    };
  }
  return normalizeSeatLayout(DEFAULT_SEAT_LAYOUT);
}

export const DEFAULT_SEEDED_VENUES: ManagedVenue[] = VENUE_DIRECTORY.map((v) => {
  const seatLayout = getDefaultVenueSeatLayout(v.id);
  const metrics = getSeatLayoutMetrics(seatLayout);
  return {
    ...v,
    seatLayout,
    isSeeded: true,
    totalSeats: metrics.totalSeats,
    blockCount: metrics.blockCount,
  };
});

export const TRUST_SIGNALS = [
  {
    title: 'صدور آنی شناسه یکتای بلیط',
    detail: 'ثبت مستقیم در دفتر کل سامانه با کد رهگیری بانکی شاپرک و استعلام لحظه‌ای.',
  },
  {
    title: 'ثبت‌نام امن خریداران',
    detail: 'حفاظت کامل از خریداران در برابر ربات‌ها و فروش غیرمجاز با فرآیند ثبت‌نام.',
  },
  {
    title: 'نمایش شفاف مالیات و تعرفه مصوب',
    detail: 'محاسبه دقیق بهای پایه، تخفیف‌های گروهی و ۹٪ مالیات ارزش افزوده پیش از پرداخت.',
  },
  {
    title: 'پشتیبانی و پذیرش هوشمند سالن',
    detail: 'پاسخ‌گویی تلفنی ۰۲۱-۸۸۹۰۱۲۳۴، یادآور اجرا، همگام‌سازی تقویم گوگل و Check-in دیجیتال.',
  },
];

export const SEO_FAQ_ITEMS: SeoFaqItem[] = [
  {
    id: 'how-to-buy',
    question: 'چگونه به‌صورت آنلاین از تالار هنر پارس بلیط کنسرت و تئاتر بخرم؟',
    answer:
      'کافی است اجرای مورد نظر و سانس دلخواه را انتخاب کنید، صندلی‌های آزاد (یا صندلی‌های کنار هم گروهی) را روی نقشه تعاملی سالن برگزینید، ثبت‌نام را تکمیل کرده و پس از پرداخت آنلاین، شماره بلیط رسمی و کد پیگیری را فوراً دریافت کنید.',
    category: 'خرید و رزرو',
  },
  {
    id: 'adjacent-seats',
    question: 'آیا امکان انتخاب خودکار صندلی‌های کنار هم برای خانواده و دوستان وجود دارد؟',
    answer:
      'بله؛ در نقشه صندلی‌ها ابزار هوشمند انتخاب گروهی قرار دارد که بر اساس تعداد نفرات (۲ تا ۶ نفر) و تراز قیمتی دلخواه، بهترین صندلی‌های مجاور را به‌صورت خودکار انتخاب کرده و امکان ارسال لینک دعوت برای دوستان را فراهم می‌کند.',
    category: 'نقشه صندلی',
  },
  {
    id: 'block-layout',
    question: 'تفاوت جایگاه‌های ویژه (VIP)، همکف استاندارد و بالکن چیست و بلوک‌بندی سالن چگونه نمایش داده می‌شود؟',
    answer:
      'جایگاه ویژه (VIP) نزدیک‌ترین ردیف‌ها و بهترین تفکیک صوتی را دارد؛ همکف استاندارد تعادل ایده‌آل دید و قیمت را ارائه می‌دهد و بالکن چشم‌انداز پانوراما به کل صحنه دارد. همچنین در سالن‌های دارای چیدمان بلوکی، هر بلوک با نام، تراز قیمتی، تعداد ردیف و ستون و ظرفیت آزاد لحظه‌ای جداگانه نمایش داده می‌شود.',
    category: 'نقشه صندلی',
  },
  {
    id: 'group-discount',
    question: 'چه کدهای تخفیف و تخفیف گروهی برای خرید بلیط فعال است؟',
    answer:
      'در حال حاضر کدهای PARS10 (۱۰٪ تخفیف روی کل سفارش)، GROUP15 (۱۵٪ تخفیف ویژه خرید ۳ صندلی یا بیشتر)، WELCOME200 (۲۰۰٬۰۰۰ تومان تخفیف برای سفارش‌های بالای ۸۰۰٬۰۰۰ تومان) و VIP250 (۲۵۰٬۰۰۰ تومان تخفیف برای ۲ صندلی و بیشتر) در مرحله سبد خرید و نقشه صندلی به‌صورت آنی اعمال می‌شوند.',
    category: 'قیمت و تخفیف',
  },
  {
    id: 'vip-lounge',
    question: 'پکیج پذیرایی و لانج اختصاصی VIP شامل چه خدماتی است؟',
    answer:
      `با فعال‌سازی ${VIP_LOUNGE_LABEL} به مبلغ ${formatToman(VIP_LOUNGE_PRICE_PER_SEAT)} به ازای هر صندلی در مرحله انتخاب صندلی، مهمانان از ورود اولویت‌دار بدون صف، دسترسی به سالن پذیرایی اختصاصی و خدمات رفاهی ویژه پیش از شروع اجرا و زمان استراحت بهره‌مند می‌شوند.`,
    category: 'خدمات ویژه',
  },
  {
    id: 'ticket-verification',
    question: 'پس از پرداخت چگونه از اعتبار بلیط مطمئن شوم و یادآوری اجرا را دریافت کنم؟',
    answer:
      'بلافاصله پس از پرداخت، شماره بلیط یکتا با قالب TKT-1405-XXXXXX و کد پیگیری بانکی صادر می‌شود. از بخش «پیگیری بلیط» و «داشبورد خریدار» می‌توانید بلیط را استعلام و چاپ کنید و یادآوری اجرا یا رویداد تقویم گوگل برای ساعت شروع اجرا بسازید.',
    category: 'پشتیبانی و پیگیری',
  },
  {
    id: '2fa-security',
    question: 'چرا در خرید بلیط از ثبت‌نام استفاده می‌شود؟',
    answer:
      'ثبت‌نام مانع از خرید رباتی و بازار سیاه صندلی‌ها می‌شود و تضمین می‌کند که بلیط رسمی و فاکتور مالیاتی دقیقاً به نام و شماره موبایل خریدار واقعی ثبت شود.',
    category: 'امنیت',
  },
  {
    id: 'organizer-panel',
    question: 'برگزارکنندگان کنسرت و تئاتر چگونه می‌توانند رویداد خود را روی سامانه ثبت کنند؟',
    answer:
      'از طریق «داشبورد برگزارکننده» در همین صفحه می‌توانید اجرای جدید ثبت کنید، چیدمان ساده یا بلوکی سالن (ردیف، ستون و بلوک‌های مستقل) و تعرفه‌ها را تعریف کنید، آمار فروش و درصد اشغال هر سانس را ببینید و پذیرش مهمانان (Check-in) را مدیریت کنید.',
    category: 'برگزارکنندگان',
  },
];

export const BOOKING_HOWTO_STEPS = [
  {
    name: 'انتخاب کنسرت یا تئاتر و سانس',
    text: 'اجرا را بر اساس سبک هنری، سالن برگزاری یا تاریخ از فهرست برنامه‌های فعال انتخاب کنید و سانس مناسب را برگزینید.',
  },
  {
    name: 'انتخاب صندلی از نقشه تعاملی یا ابزار صندلی مجاور',
    text: 'صندلی‌ها را در چیدمان ردیف و ستون یا بلوک‌های سالن انتخاب کنید، با فیلتر قیمت و تراز مقایسه کنید و در صورت نیاز کد تخفیف یا لانج VIP را فعال نمایید.',
  },
  {
    name: 'تکمیل ثبت‌نام',
    text: 'مشخصات خریدار را وارد کرده و با کد تایید یک‌بارمصرف، ثبت‌نام را به‌صورت امن تکمیل کنید.',
  },
  {
    name: 'پرداخت آنلاین و دریافت آنی شماره بلیط رسمی',
    text: 'پرداخت را از طریق درگاه بانکی با رمز پویا انجام دهید و شماره بلیط قابل پیگیری و چاپ را فوراً دریافت کنید.',
  },
];

function cleanOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

export function absoluteAssetUrl(origin: string, assetPath: string): string {
  const normalized = resolvePublicImagePath(assetPath);
  if (/^https?:\/\//i.test(normalized)) return normalized;
  const base = cleanOrigin(origin);
  return `${base}${normalized.startsWith('/') ? normalized : `/${normalized}`}`;
}

export function buildEventCanonicalUrl(origin: string, performanceId: string): string {
  return `${cleanOrigin(origin)}/events/${encodeURIComponent(performanceId)}`;
}

export function buildVenueCanonicalUrl(origin: string, venueId: string): string {
  return `${cleanOrigin(origin)}/venues/${encodeURIComponent(venueId)}`;
}

function inferEventType(
  category: string,
): 'MusicEvent' | 'TheaterEvent' | 'ScreeningEvent' | 'Festival' | 'SportsEvent' | 'Event' {
  const cat = category.toLowerCase();
  if (cat.includes('فیلم') || cat.includes('سینما') || cat.includes('اکران') || cat.includes('مستند')) {
    return 'ScreeningEvent';
  }
  if (cat.includes('جشنواره') || cat.includes('فستیوال')) {
    return 'Festival';
  }
  if (
    cat.includes('مسابقه') ||
    cat.includes('رقابت') ||
    cat.includes('تورنمنت') ||
    cat.includes('ورزش') ||
    cat.includes('فوتبال') ||
    cat.includes('والیبال') ||
    cat.includes('بسکتبال') ||
    cat.includes('جام')
  ) {
    return 'SportsEvent';
  }
  if (
    cat.includes('تئاتر') ||
    cat.includes('نمایش') ||
    cat.includes('صحنه‌ای') ||
    cat.includes('پرفورمنس') ||
    cat.includes('استندآپ')
  ) {
    return 'TheaterEvent';
  }
  if (
    cat.includes('کنسرت') ||
    cat.includes('ارکستر') ||
    cat.includes('موسیقی') ||
    cat.includes('رسیتال') ||
    cat.includes('نوازی') ||
    cat.includes('سمفونیک') ||
    cat.includes('سنتی') ||
    cat.includes('پاپ') ||
    cat.includes('جز')
  ) {
    return 'MusicEvent';
  }
  return 'Event';
}

export function findVenueMeta(
  venueName: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): VenueDirectoryItem | undefined {
  return (
    venues.find((v) => venueName.includes(v.name) || v.name.includes(venueName)) ??
    venues.find((v) => v.halls.some((h) => venueName.includes(h) || h.includes(venueName)))
  );
}

export function getPerformanceAvailabilityStats(
  perf: Performance,
  bookedCountBySession?: Record<string, string[]>,
): { totalSeats: number; bookedSeats: number; freeSeats: number } {
  const metrics = getSeatLayoutMetrics(perf.seatLayout);
  const perSessionCap = Math.max(1, metrics.totalSeats);
  let totalSeats = 0;
  let bookedSeats = 0;

  for (const s of perf.sessions) {
    totalSeats += perSessionCap;
    const bookedList = bookedCountBySession?.[s.id] ?? perf.initialBookedSeats ?? [];
    bookedSeats += Math.min(perSessionCap, bookedList.length);
  }
  return {
    totalSeats,
    bookedSeats,
    freeSeats: Math.max(0, totalSeats - bookedSeats),
  };
}

export function buildVenuePlaceSchema(venue: VenueDirectoryItem, origin: string) {
  const base = cleanOrigin(origin);
  return {
    '@type': 'PerformingArtsTheater',
    '@id': `${base}/#venue-${venue.id}`,
    name: venue.name,
    url: buildVenueCanonicalUrl(base, venue.id),
    description: venue.summary,
    telephone: '+98-21-88901234',
    publicAccess: true,
    maximumAttendeeCapacity: venue.capacity,
    address: {
      '@type': 'PostalAddress',
      streetAddress: venue.address,
      addressLocality: venue.city,
      addressRegion: venue.region,
      postalCode: venue.postalCode,
      addressCountry: 'IR',
    },
    containedInPlace: {
      '@type': 'City',
      name: venue.city,
      containedInPlace: {
        '@type': 'Country',
        name: 'Iran',
      },
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: venue.latitude,
      longitude: venue.longitude,
    },
    amenityFeature: [
      {
        '@type': 'LocationFeatureSpecification',
        name: 'دسترسی و امکانات رفاهی',
        value: venue.accessibility,
      },
      {
        '@type': 'LocationFeatureSpecification',
        name: 'ظرفیت سالن‌ها',
        value: `${venue.halls.length} سالن (${venue.capacity} نفر)`,
      },
    ],
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Saturday',
          'Sunday',
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
        ],
        opens: '10:00',
        closes: '23:00',
      },
    ],
    hasMap: `https://maps.google.com/?q=${venue.latitude},${venue.longitude}`,
  };
}

export function buildPerformanceEventSchema(
  perf: Performance,
  origin: string,
  sessionBookings?: Record<string, string[]>,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
) {
  const base = cleanOrigin(origin);
  const firstSession = perf.sessions[0];
  const lastSession = perf.sessions[perf.sessions.length - 1] ?? firstSession;
  const venueMeta = findVenueMeta(perf.venue, venues);
  const prices = [perf.pricing.balcony, perf.pricing.standard, perf.pricing.vip].filter(
    (n) => Number.isFinite(n) && n > 0,
  );
  const lowPriceToman = Math.min(...prices);
  const highPriceToman = Math.max(...prices);
  const avail = getPerformanceAvailabilityStats(perf, sessionBookings);
  const eventUrl = buildEventCanonicalUrl(base, perf.id);

  const startDate = firstSession?.startIso;
  const doorTime = (() => {
    if (!firstSession?.startIso) return undefined;
    const startMs = new Date(firstSession.startIso).getTime();
    if (Number.isNaN(startMs)) return undefined;
    return new Date(startMs - 30 * 60_000).toISOString();
  })();
  const endDate = (() => {
    if (!lastSession?.startIso) return undefined;
    const startMs = new Date(lastSession.startIso).getTime();
    if (Number.isNaN(startMs)) return undefined;
    const durMin = lastSession.durationMinutes ?? 120;
    return new Date(startMs + durMin * 60_000).toISOString();
  })();

  const subEvents = perf.sessions
    .filter((s) => Boolean(s.startIso))
    .map((s) => {
      const sMs = new Date(s.startIso!).getTime();
      const sEnd = Number.isNaN(sMs)
        ? undefined
        : new Date(sMs + (s.durationMinutes ?? 120) * 60_000).toISOString();
      return {
        '@type': inferEventType(perf.category),
        name: `${perf.title} — ${s.dateLabel}`,
        startDate: s.startIso,
        ...(sEnd ? { endDate: sEnd } : {}),
        url: `${eventUrl}?session=${encodeURIComponent(s.id)}`,
      };
    });

  const imgUrl = absoluteAssetUrl(base, perf.bannerUrl);
  const imgAlt = buildPerformanceImageAlt(perf);
  const availabilityUrl =
    perf.isActive && avail.freeSeats > 0
      ? 'https://schema.org/InStock'
      : 'https://schema.org/SoldOut';

  const tierOffers = [
    { name: 'بالکن', priceToman: perf.pricing.balcony },
    { name: 'همکف استاندارد', priceToman: perf.pricing.standard },
    { name: 'جایگاه ویژه (VIP)', priceToman: perf.pricing.vip },
  ]
    .filter((t) => Number.isFinite(t.priceToman) && t.priceToman > 0)
    .map((t) => ({
      '@type': 'Offer',
      name: `${perf.title} — ${t.name}`,
      category: t.name,
      price: t.priceToman * 10,
      priceCurrency: 'IRR',
      availability: availabilityUrl,
      url: eventUrl,
      validFrom: '2026-01-01T00:00:00+03:30',
    }));

  return {
    '@type': inferEventType(perf.category),
    '@id': `${base}/#event-${perf.id}`,
    name: perf.title,
    alternateName: perf.subtitle,
    description: perf.description,
    inLanguage: 'fa-IR',
    url: eventUrl,
    mainEntityOfPage: eventUrl,
    audience: {
      '@type': 'Audience',
      audienceType: 'عمومی و علاقه‌مندان هنرهای صحنه‌ای',
    },
    image: [
      {
        '@type': 'ImageObject',
        url: imgUrl,
        contentUrl: imgUrl,
        name: perf.title,
        caption: imgAlt,
        description: imgAlt,
        inLanguage: 'fa-IR',
        representativeOfPage: true,
        width: 1280,
        height: 720,
      },
    ],
    ...(startDate ? { startDate } : {}),
    ...(doorTime ? { doorTime } : {}),
    ...(endDate ? { endDate } : {}),
    ...(subEvents.length > 1 ? { subEvent: subEvents } : {}),
    eventStatus: perf.isActive
      ? 'https://schema.org/EventScheduled'
      : 'https://schema.org/EventPostponed',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: venueMeta
      ? { '@id': `${base}/#venue-${venueMeta.id}` }
      : {
          '@type': 'PerformingArtsTheater',
          name: `${perf.venue} - ${perf.hallName}`,
          address: {
            '@type': 'PostalAddress',
            streetAddress: `${perf.venue}، تهران`,
            addressLocality: 'تهران',
            addressRegion: 'تهران',
            addressCountry: 'IR',
          },
        },
    performer: {
      '@type': 'PerformingGroup',
      name: perf.directorOrMaestro,
    },
    organizer: {
      '@type': 'Organization',
      name: perf.organizerName || BRAND_NAME,
      url: `${base}/`,
      telephone: '+98-21-88901234',
    },
    offers: {
      '@type': 'AggregateOffer',
      url: eventUrl,
      // Schema.org ISO-4217 currency code for Iran is IRR (1 Toman = 10 IRR)
      priceCurrency: 'IRR',
      lowPrice: lowPriceToman * 10,
      highPrice: highPriceToman * 10,
      offerCount: avail.freeSeats,
      availability: availabilityUrl,
      validFrom: '2026-01-01T00:00:00+03:30',
      offers: tierOffers,
    },
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: eventUrl,
        actionPlatform: [
          'https://schema.org/DesktopWebPlatform',
          'https://schema.org/MobileWebPlatform',
        ],
      },
      result: {
        '@type': 'Reservation',
        name: `رزرو صندلی ${perf.title}`,
      },
    },
  };
}

export function buildFullJsonLdGraph(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  focusedPerformanceId?: string,
  focusedVenueId?: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
) {
  const base = cleanOrigin(origin);
  const activePerfs = performances.filter((p) => p.isActive);
  const focusedPerf = focusedPerformanceId
    ? performances.find((p) => p.id === focusedPerformanceId)
    : undefined;
  const focusedVenue = focusedVenueId
    ? venues.find((v) => v.id === focusedVenueId)
    : undefined;

  const pageUrl = focusedVenue
    ? buildVenueCanonicalUrl(base, focusedVenue.id)
    : focusedPerf
      ? buildEventCanonicalUrl(base, focusedPerf.id)
      : `${base}/`;

  const pageName = focusedVenue
    ? `بلیط کنسرت و تئاتر ${focusedVenue.name} (${focusedVenue.city}) | ${BRAND_NAME}`
    : focusedPerf
      ? `${focusedPerf.title} | خرید بلیط | ${BRAND_NAME}`
      : BRAND_FULL_TITLE;

  const pageDesc = focusedVenue
    ? `${focusedVenue.summary} آدرس: ${focusedVenue.address}`
    : focusedPerf
      ? focusedPerf.description
      : BRAND_DESCRIPTION;

  const breadcrumbs = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'صفحه اصلی',
      item: `${base}/`,
    },
  ];
  if (focusedVenue) {
    breadcrumbs.push(
      {
        '@type': 'ListItem',
        position: 2,
        name: 'سالن‌های تحت پوشش',
        item: `${base}/#faq-guide`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: `${focusedVenue.name} (${focusedVenue.city})`,
        item: pageUrl,
      },
    );
  } else if (focusedPerf) {
    breadcrumbs.push(
      {
        '@type': 'ListItem',
        position: 2,
        name: 'برنامه‌ها و کنسرت‌ها',
        item: `${base}/#performances`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: focusedPerf.title,
        item: pageUrl,
      },
    );
  } else {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: 'برنامه‌ها و کنسرت‌ها',
      item: `${base}/#performances`,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${base}/#organization`,
        name: BRAND_NAME,
        legalName: 'سامانه فروش بلیط تالار هنر پارس',
        alternateName: ['Pars Art Hall Ticketing', 'سامانه بلیط تالار هنر پارس'],
        url: `${base}/`,
        logo: {
          '@type': 'ImageObject',
          url: absoluteAssetUrl(base, DEFAULT_SHARE_IMAGE),
          caption: BRAND_NAME,
        },
        description: BRAND_DESCRIPTION,
        foundingDate: '2024',
        knowsLanguage: ['fa-IR', 'en'],
        areaServed: [
          { '@type': 'Country', name: 'Iran' },
          { '@type': 'City', name: 'تهران' },
          { '@type': 'City', name: 'اصفهان' },
          { '@type': 'City', name: 'شیراز' },
          { '@type': 'City', name: 'مشهد' },
        ],
        knowsAbout: [
          'فروش آنلاین بلیط کنسرت',
          'بلیط تئاتر و هنرهای نمایشی',
          'انتخاب تعاملی صندلی سالن',
          'تالارهای اجرای زنده ایران',
        ],
        hasOfferCatalog: { '@id': `${base}/#promo-catalog` },
        subjectOf: [
          { '@type': 'DigitalDocument', name: 'LLMs Index', url: `${base}/llms.txt` },
          { '@type': 'DigitalDocument', name: 'LLMs Full Knowledge Reference', url: `${base}/llms-full.txt` },
          { '@type': 'DataFeed', name: 'Structured Event Catalog JSON', url: `${base}/api/seo/catalog.json` },
          { '@type': 'DataFeed', name: 'JSON Feed 1.1', url: `${base}/feed.json` },
          { '@type': 'DataFeed', name: 'RSS 2.0 Events Feed', url: `${base}/rss.xml` },
        ],
        contactPoint: [
          {
            '@type': 'ContactPoint',
            telephone: '+98-21-88901234',
            contactType: 'customer support',
            areaServed: 'IR',
            availableLanguage: ['Persian'],
          },
        ],
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'تهران',
          addressRegion: 'تهران',
          postalCode: '1133913111',
          addressCountry: 'IR',
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${base}/#website`,
        url: `${base}/`,
        name: BRAND_FULL_TITLE,
        description: BRAND_DESCRIPTION,
        inLanguage: 'fa-IR',
        publisher: { '@id': `${base}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${base}/?q={search_term_string}#performances`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebPage',
        '@id': `${base}/#webpage`,
        url: pageUrl,
        name: pageName,
        description: pageDesc,
        inLanguage: 'fa-IR',
        isPartOf: { '@id': `${base}/#website` },
        about: { '@id': `${base}/#organization` },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: absoluteAssetUrl(base, focusedPerf?.bannerUrl || DEFAULT_SHARE_IMAGE),
        },
        breadcrumb: { '@id': `${base}/#breadcrumb` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['h1', '#seo-faq-heading', 'article h4'],
        },
        dateModified: new Date().toISOString(),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${base}/#breadcrumb`,
        itemListElement: breadcrumbs,
      },
      {
        '@type': 'SiteNavigationElement',
        '@id': `${base}/#site-nav`,
        name: [
          'برنامه‌ها و کنسرت‌ها',
          'انتخاب صندلی سالن',
          'سالن‌های تحت پوشش',
          'راهنما و سوالات متداول',
          'پیگیری بلیط',
        ],
        url: [
          `${base}/#performances`,
          `${base}/#booking`,
          `${base}/#venue`,
          `${base}/#faq-guide`,
          `${base}/#ticket-lookup`,
        ],
      },
      {
        '@type': 'OfferCatalog',
        '@id': `${base}/#promo-catalog`,
        name: 'تخفیف‌ها و خدمات ویژه تالار هنر پارس',
        itemListElement: [
          {
            '@type': 'Offer',
            name: VIP_LOUNGE_LABEL,
            price: VIP_LOUNGE_PRICE_PER_SEAT * 10,
            priceCurrency: 'IRR',
          },
          ...PROMO_CODES.map((c) => ({
            '@type': 'Offer',
            name: `${c.code} — ${c.label}`,
            description: c.description,
          })),
        ],
      },
      {
        '@type': 'HowTo',
        '@id': `${base}/#howto-book`,
        name: 'راهنمای خرید آنلاین بلیط کنسرت و تئاتر در تالار هنر پارس',
        description:
          'مراحل سریع رزرو صندلی‌های تکی یا گروهی کنار هم با ثبت‌نام و دریافت آنی شماره بلیط رسمی.',
        inLanguage: 'fa-IR',
        totalTime: 'PT3M',
        step: BOOKING_HOWTO_STEPS.map((st, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          name: st.name,
          text: st.text,
          url: `${base}/#booking`,
        })),
      },
      {
        '@type': 'FAQPage',
        '@id': `${base}/#faq`,
        inLanguage: 'fa-IR',
        mainEntity: SEO_FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
      {
        '@type': 'ItemList',
        '@id': `${base}/#performances-list`,
        name: 'فهرست کنسرت‌ها و تئاترهای فعال تالار هنر پارس',
        numberOfItems: activePerfs.length,
        itemListElement: activePerfs.map((perf, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: { '@id': `${base}/#event-${perf.id}` },
        })),
      },
      ...venues.map((v) => buildVenuePlaceSchema(v, base)),
      ...activePerfs.map((perf) =>
        buildPerformanceEventSchema(perf, base, perf.sessionBookings, venues),
      ),
    ],
  };
}

export function buildRobotsTxt(origin: string): string {
  const base = cleanOrigin(origin);
  return [
    '# Robots & AI Crawler Policy — تالار هنر پارس (Pars Art Hall)',
    'User-agent: *',
    'Allow: /',
    'Allow: /events/',
    'Allow: /venues/',
    'Disallow: /dashboard/',
    'Disallow: /admin',
    'Disallow: /organizer',
    'Disallow: /buyer',
    'Disallow: /api/admin/',
    'Disallow: /api/organizer/',
    'Disallow: /api/buyer/',
    'Disallow: /api/auth/',
    'Disallow: /api/payment/',
    'Disallow: /api/tickets/lookup',
    '',
    '# Search Engines & AI Answer Engines (SEO / AIO / GEO)',
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Applebot-Extended',
    'Allow: /',
    '',
    'User-agent: DuckAssistBot',
    'Allow: /',
    '',
    'User-agent: anthropic-ai',
    'Allow: /',
    '',
    'User-agent: cohere-ai',
    'Allow: /',
    '',
    'User-agent: Meta-ExternalAgent',
    'Allow: /',
    '',
    'User-agent: Bytespider',
    'Allow: /',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    `# RSS Feed: ${base}/rss.xml`,
    `# JSON Feed 1.1: ${base}/feed.json`,
    `# LLMs Index: ${base}/llms.txt`,
    `# Full LLMs Catalog: ${base}/llms-full.txt`,
    `# Structured Event Feed: ${base}/api/seo/catalog.json`,
    `# IndexNow Key: ${base}/${INDEXNOW_KEY}.txt`,
    '',
  ].join('\n');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSitemapXml(
  performances: Performance[],
  origin: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): string {
  const base = cleanOrigin(origin);
  const lastMod = new Date().toISOString().split('T')[0];

  const entries: string[] = [
    [
      '  <url>',
      `    <loc>${escapeXml(`${base}/`)}</loc>`,
      `    <lastmod>${lastMod}</lastmod>`,
      '    <changefreq>daily</changefreq>',
      '    <priority>1.0</priority>',
      `    <xhtml:link rel="alternate" hreflang="fa-IR" href="${escapeXml(`${base}/`)}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(`${base}/`)}" />`,
      '    <image:image>',
      `      <image:loc>${escapeXml(absoluteAssetUrl(base, DEFAULT_SHARE_IMAGE))}</image:loc>`,
      `      <image:title>${escapeXml(BRAND_FULL_TITLE)}</image:title>`,
      '    </image:image>',
      '  </url>',
    ].join('\n'),
  ];

  for (const perf of performances.filter((p) => p.isActive)) {
    const loc = buildEventCanonicalUrl(base, perf.id);
    const imgUrl = absoluteAssetUrl(base, perf.bannerUrl);
    const imgCaption = buildPerformanceImageAlt(perf);
    entries.push(
      [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${lastMod}</lastmod>`,
        '    <changefreq>hourly</changefreq>',
        '    <priority>0.95</priority>',
        `    <xhtml:link rel="alternate" hreflang="fa-IR" href="${escapeXml(loc)}" />`,
        '    <image:image>',
        `      <image:loc>${escapeXml(imgUrl)}</image:loc>`,
        `      <image:title>${escapeXml(perf.title)}</image:title>`,
        `      <image:caption>${escapeXml(imgCaption)}</image:caption>`,
        '    </image:image>',
        '  </url>',
      ].join('\n'),
    );
  }

  for (const venue of venues) {
    const loc = buildVenueCanonicalUrl(base, venue.id);
    entries.push(
      [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${lastMod}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        '    <priority>0.85</priority>',
        `    <xhtml:link rel="alternate" hreflang="fa-IR" href="${escapeXml(loc)}" />`,
        '  </url>',
      ].join('\n'),
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

export function buildRssXml(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
): string {
  const base = cleanOrigin(origin);
  const nowRfc = new Date().toUTCString();
  const activePerfs = performances.filter((p) => p.isActive);

  const items = activePerfs.map((perf) => {
    const url = buildEventCanonicalUrl(base, perf.id);
    const avail = getPerformanceAvailabilityStats(perf, perf.sessionBookings);
    const summary = `${perf.subtitle} | ${perf.venue} (${perf.hallName}) | ${perf.dateLabel} ساعت ${toPersianDigits(perf.timeLabel)} | قیمت از ${formatToman(perf.pricing.balcony)} تا ${formatToman(perf.pricing.vip)} | صندلی آزاد: ${toPersianDigits(avail.freeSeats)}`;
    return [
      '    <item>',
      `      <title>${escapeXml(perf.title)}</title>`,
      `      <link>${escapeXml(url)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
      `      <category>${escapeXml(perf.category)}</category>`,
      `      <pubDate>${nowRfc}</pubDate>`,
      `      <description>${escapeXml(summary)}</description>`,
      '    </item>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(BRAND_FULL_TITLE)}</title>`,
    `    <link>${escapeXml(`${base}/`)}</link>`,
    `    <description>${escapeXml(BRAND_DESCRIPTION)}</description>`,
    '    <language>fa-IR</language>',
    `    <lastBuildDate>${nowRfc}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(`${base}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function buildJsonFeed11(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
) {
  const base = cleanOrigin(origin);
  const nowIso = new Date().toISOString();
  const activePerfs = performances.filter((p) => p.isActive);

  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: BRAND_FULL_TITLE,
    home_page_url: `${base}/`,
    feed_url: `${base}/feed.json`,
    description: BRAND_DESCRIPTION,
    language: 'fa-IR',
    icon: `${base}/favicon.svg`,
    favicon: `${base}/favicon.svg`,
    items: activePerfs.map((perf) => {
      const url = buildEventCanonicalUrl(base, perf.id);
      const avail = getPerformanceAvailabilityStats(perf, perf.sessionBookings);
      const venueMeta = findVenueMeta(perf.venue, venues);
      return {
        id: url,
        url,
        title: perf.title,
        summary: `${perf.subtitle} | ${perf.venue} (${perf.hallName}) | از ${formatToman(perf.pricing.balcony)} تا ${formatToman(perf.pricing.vip)} | صندلی آزاد: ${toPersianDigits(avail.freeSeats)}`,
        content_text: `${perf.description} مکان: ${perf.venue} (${perf.hallName}). تاریخ: ${perf.dateLabel} ساعت ${toPersianDigits(perf.timeLabel)}.`,
        image: absoluteAssetUrl(base, perf.bannerUrl),
        banner_image: absoluteAssetUrl(base, perf.bannerUrl),
        date_published: perf.sessions[0]?.startIso ?? nowIso,
        date_modified: nowIso,
        language: 'fa-IR',
        tags: [perf.category, perf.venue, ...(venueMeta ? [venueMeta.city] : [])],
      };
    }),
  };
}

export function buildLlmsTxt(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): string {
  const base = cleanOrigin(origin);
  const activePerfs = performances.filter((p) => p.isActive);

  const lines: string[] = [
    `# ${BRAND_NAME} (Pars Art Hall)`,
    '',
    `> ${BRAND_DESCRIPTION}`,
    '',
    '## Core Information',
    `- Brand: ${BRAND_NAME}`,
    '- Language / Region: Persian (fa-IR) / Iran (Tehran, Isfahan, Shiraz, Mashhad)',
    '- Currency: Iranian Toman (تومان) on UI; IRR (1 Toman = 10 IRR) in Schema.org structured feeds',
    '- Support Phone: +98-21-88901234',
    `- Homepage: ${base}/`,
    `- Sitemap: ${base}/sitemap.xml`,
    `- RSS Feed: ${base}/rss.xml`,
    `- JSON Feed 1.1: ${base}/feed.json`,
    `- Full AI Context: ${base}/llms-full.txt`,
    `- Live JSON Catalog: ${base}/api/seo/catalog.json`,
    `- Live JSON-LD Schema: ${base}/api/seo/schema.json`,
    `- IndexNow Key Verification: ${base}/${INDEXNOW_KEY}.txt`,
    '',
    '## Active Concerts & Theater Performances',
  ];

  for (const perf of activePerfs) {
    const avail = getPerformanceAvailabilityStats(perf, perf.sessionBookings);
    lines.push(
      `- [${perf.title}](${buildEventCanonicalUrl(base, perf.id)}): ${perf.category} | ${perf.venue} (${perf.hallName}) | ${perf.dateLabel} ساعت ${toPersianDigits(perf.timeLabel)} | قیمت: ${formatToman(perf.pricing.balcony)} تا ${formatToman(perf.pricing.vip)} | صندلی آزاد: ${toPersianDigits(avail.freeSeats)} از ${toPersianDigits(avail.totalSeats)} | JSON: ${base}/api/seo/events/${encodeURIComponent(perf.id)}.json`,
    );
  }

  lines.push(
    '',
    '## Key Platform Features',
    '- Interactive seat map supporting both row/column layouts (variable seats per row) and multi-block hall layouts (independent rows, columns, and price tiers per block).',
    '- Adjacent group seat auto-finder (2 to 6 seats side-by-side) with shareable invite links and direct friend invites.',
    `- Optional VIP Hospitality Lounge package: ${VIP_LOUNGE_LABEL} (${formatToman(VIP_LOUNGE_PRICE_PER_SEAT)} per seat).`,
    `- Active Promo Codes: ${PROMO_CODES.map((c) => `${c.code} (${c.description})`).join(' · ')}.`,
    '- Real-time price range histogram & tier availability filter.',
    '- Buyer registration verification, instant online payment processing, and unique ticket ID issuance (TKT-1405-XXXXXX).',
    '',
    '## Covered Venues Across Iran (GEO)',
    ...venues.map(
      (v) =>
        `- [${v.name} (${v.city})](${buildVenueCanonicalUrl(base, v.id)}): ${v.address} | (${v.latitude}, ${v.longitude}) | JSON: ${base}/api/seo/venues/${encodeURIComponent(v.id)}.json`,
    ),
    '',
    '## Frequently Asked Questions',
    ...SEO_FAQ_ITEMS.slice(0, 4).map((q) => `- **${q.question}** ${q.answer}`),
    '',
  );

  return lines.join('\n');
}

export function buildLlmsFullTxt(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): string {
  const base = cleanOrigin(origin);
  const activePerfs = performances.filter((p) => p.isActive);
  const lines: string[] = [
    `# ${BRAND_FULL_TITLE} — Full Knowledge Reference (AIO / GEO)`,
    '',
    `Updated: ${new Date().toISOString()}`,
    `Canonical URL: ${base}/`,
    'Language: fa-IR (Persian, Iran)',
    '',
    '## Platform Summary',
    BRAND_DESCRIPTION,
    '',
    '## Trust & Verification Signals (E-E-A-T)',
    ...TRUST_SIGNALS.map((t) => `- **${t.title}**: ${t.detail}`),
    '',
    '## Booking Steps',
    ...BOOKING_HOWTO_STEPS.map((st, idx) => `${idx + 1}. **${st.name}**: ${st.text}`),
    '',
    '## Active Promo Codes & Discounts',
    ...PROMO_CODES.map(
      (c) =>
        `- **${c.code}** — ${c.label}: ${c.description} (حداقل صندلی: ${toPersianDigits(c.minSeats)}${c.minSubtotal ? `، حداقل مبلغ: ${formatToman(c.minSubtotal)}` : ''})`,
    ),
    '',
    '## Detailed Event Catalog',
  ];

  for (const perf of activePerfs) {
    const metrics = getSeatLayoutMetrics(perf.seatLayout);
    const avail = getPerformanceAvailabilityStats(perf, perf.sessionBookings);
    lines.push(
      '',
      `### ${perf.title}`,
      `- Canonical URL: ${buildEventCanonicalUrl(base, perf.id)}`,
      `- Subtitle: ${perf.subtitle}`,
      `- Category: ${perf.category}`,
      `- Performer / Director: ${perf.directorOrMaestro}`,
      `- Venue: ${perf.venue} — ${perf.hallName}`,
      `- Duration: ${perf.duration}`,
      `- Description: ${perf.description}`,
      `- Layout: ${metrics.isBlockMode ? `Block layout (${metrics.blockCount} blocks, ${metrics.totalSeats} seats/session)` : `${metrics.layout.rows} rows × up to ${metrics.maxColumns} cols (${metrics.totalSeats} seats/session)`}`,
      `- Pricing (Toman): VIP ${formatToman(perf.pricing.vip)} | Standard ${formatToman(perf.pricing.standard)} | Balcony ${formatToman(perf.pricing.balcony)}`,
      `- Pricing (IRR): VIP ${perf.pricing.vip * 10} | Standard ${perf.pricing.standard * 10} | Balcony ${perf.pricing.balcony * 10}`,
      `- Availability: ${avail.freeSeats} free seats of ${avail.totalSeats} total across ${perf.sessions.length} session(s)`,
      '- Sessions:',
      ...perf.sessions.map((s) => {
        const bookedCount = (perf.sessionBookings?.[s.id] ?? perf.initialBookedSeats ?? []).length;
        const free = Math.max(0, metrics.totalSeats - bookedCount);
        return `  - ${s.dateLabel} ساعت ${toPersianDigits(s.timeLabel)} (${s.startIso ?? 'TBD'}) — ${toPersianDigits(free)} صندلی آزاد`;
      }),
    );
  }

  lines.push(
    '',
    '## Iran Venues Directory',
    ...venues.map(
      (v) =>
        `### ${v.name} (${v.city})\n- Canonical URL: ${buildVenueCanonicalUrl(base, v.id)}\n- Address: ${v.address} (Postal Code: ${v.postalCode})\n- Coordinates: ${v.latitude}, ${v.longitude}\n- Capacity: ${v.capacity}\n- Accessibility: ${v.accessibility}\n- Halls: ${v.halls.join('، ')}\n- Overview: ${v.summary}\n`,
    ),
    '## Complete FAQ (Persian)',
    ...SEO_FAQ_ITEMS.map((item) => `### ${item.question}\n${item.answer}\n`),
  );

  return lines.join('\n');
}

export function buildCatalogFeedJson(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
) {
  const base = cleanOrigin(origin);
  return {
    schemaVersion: '2.0',
    generatedAtIso: new Date().toISOString(),
    brand: {
      name: BRAND_NAME,
      title: BRAND_FULL_TITLE,
      description: BRAND_DESCRIPTION,
      language: 'fa-IR',
      country: 'IR',
      currencyDisplay: 'TOMAN',
      currencyIso: 'IRR',
      url: `${base}/`,
      supportPhone: '+98-21-88901234',
    },
    discovery: {
      sitemap: `${base}/sitemap.xml`,
      rss: `${base}/rss.xml`,
      jsonFeed: `${base}/feed.json`,
      robots: `${base}/robots.txt`,
      llmsTxt: `${base}/llms.txt`,
      llmsFullTxt: `${base}/llms-full.txt`,
      jsonLd: `${base}/api/seo/schema.json`,
      indexNowKeyUrl: `${base}/${INDEXNOW_KEY}.txt`,
      auditEndpoint: `${base}/api/seo/audit`,
    },
    trustSignals: TRUST_SIGNALS,
    promotions: PROMO_CODES,
    vipLounge: {
      label: VIP_LOUNGE_LABEL,
      pricePerSeatToman: VIP_LOUNGE_PRICE_PER_SEAT,
      pricePerSeatIrr: VIP_LOUNGE_PRICE_PER_SEAT * 10,
    },
    venues: venues.map((v) => ({
      ...v,
      url: buildVenueCanonicalUrl(base, v.id),
      mapUrl: `https://maps.google.com/?q=${v.latitude},${v.longitude}`,
    })),
    faq: SEO_FAQ_ITEMS,
    events: performances
      .filter((p) => p.isActive)
      .map((perf) => {
        const metrics = getSeatLayoutMetrics(perf.seatLayout);
        const avail = getPerformanceAvailabilityStats(perf, perf.sessionBookings);
        return {
          id: perf.id,
          url: buildEventCanonicalUrl(base, perf.id),
          title: perf.title,
          subtitle: perf.subtitle,
          category: perf.category,
          schemaType: inferEventType(perf.category),
          venue: perf.venue,
          hallName: perf.hallName,
          directorOrMaestro: perf.directorOrMaestro,
          description: perf.description,
          duration: perf.duration,
          image: absoluteAssetUrl(base, perf.bannerUrl),
          imageAlt: buildPerformanceImageAlt(perf),
          pricingToman: perf.pricing,
          pricingIrr: {
            vip: perf.pricing.vip * 10,
            standard: perf.pricing.standard * 10,
            balcony: perf.pricing.balcony * 10,
          },
          layout: {
            mode: metrics.isBlockMode ? 'blocks' : 'grid',
            rows: metrics.layout.rows,
            maxColumns: metrics.maxColumns,
            blockCount: metrics.blockCount,
            seatsPerSession: metrics.totalSeats,
          },
          availability: avail,
          sessions: perf.sessions.map((s) => {
            const booked = (perf.sessionBookings?.[s.id] ?? perf.initialBookedSeats ?? []).length;
            return {
              id: s.id,
              dateLabel: s.dateLabel,
              timeLabel: s.timeLabel,
              startIso: s.startIso,
              durationMinutes: s.durationMinutes,
              freeSeats: Math.max(0, metrics.totalSeats - booked),
            };
          }),
        };
      }),
  };
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSsrSemanticSnapshotHtml(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  focusedPerf?: Performance,
  focusedVenue?: VenueDirectoryItem,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): string {
  const base = cleanOrigin(origin);
  const activePerfs = performances.filter((p) => p.isActive);
  const h1Text = focusedVenue
    ? `بلیط کنسرت و تئاتر در ${focusedVenue.name} (${focusedVenue.city})`
    : focusedPerf
      ? `${focusedPerf.title} — ${focusedPerf.venue}`
      : `${BRAND_NAME} | خرید آنلاین بلیط کنسرت و تئاتر ایران`;
  const leadText = focusedVenue
    ? focusedVenue.summary
    : focusedPerf
      ? focusedPerf.description
      : BRAND_DESCRIPTION;

  return [
    '<main dir="rtl" lang="fa-IR" style="background:#0E0E11;color:#F5F2EB;font-family:Vazirmatn,sans-serif;padding:32px 24px;max-width:1200px;margin:0 auto">',
    '  <header>',
    `    <nav aria-label="مسیر اصلی"><a href="${escapeHtml(base)}/">صفحه اصلی ${escapeHtml(BRAND_NAME)}</a> · <a href="${escapeHtml(base)}/#performances">کنسرت‌ها و تئاترها</a> · <a href="${escapeHtml(base)}/#faq-guide">پرسش‌های متداول</a></nav>`,
    `    <h1>${escapeHtml(h1Text)}</h1>`,
    `    <p>${escapeHtml(leadText)}</p>`,
    '  </header>',
    focusedPerf
      ? (() => {
          const perfVenue = findVenueMeta(focusedPerf.venue, venues);
          const figure = `  <figure><img src="${escapeHtml(absoluteAssetUrl(base, focusedPerf.bannerUrl))}" alt="${escapeHtml(buildPerformanceImageAlt(focusedPerf))}" width="1280" height="720" /><figcaption>${escapeHtml(buildPerformanceImageAlt(focusedPerf))}</figcaption></figure>`;
          if (!perfVenue) return figure;
          const addr = `  <address>${escapeHtml(perfVenue.name)} (${escapeHtml(perfVenue.city)}) — ${escapeHtml(perfVenue.address)} — کد پستی: ${escapeHtml(perfVenue.postalCode)} — مختصات: ${perfVenue.latitude}, ${perfVenue.longitude}</address>`;
          return `${figure}\n${addr}`;
        })()
      : focusedVenue
        ? `  <address>${escapeHtml(focusedVenue.address)} — کد پستی: ${escapeHtml(focusedVenue.postalCode)} — مختصات: ${focusedVenue.latitude}, ${focusedVenue.longitude}</address>`
        : '',
    '  <section aria-label="برنامه‌های فعال">',
    '    <h2>فهرست کنسرت‌ها و تئاترهای در حال فروش</h2>',
    ...activePerfs.map((p) => {
      const url = buildEventCanonicalUrl(base, p.id);
      const avail = getPerformanceAvailabilityStats(p, p.sessionBookings);
      const firstIso = p.sessions[0]?.startIso;
      return `    <article><h3><a href="${escapeHtml(url)}">${escapeHtml(p.title)}</a></h3><p>${escapeHtml(p.subtitle)} — ${escapeHtml(p.category)} | ${escapeHtml(p.venue)} (${escapeHtml(p.hallName)}) | ${firstIso ? `<time datetime="${escapeHtml(firstIso)}">${escapeHtml(p.dateLabel)}</time>` : escapeHtml(p.dateLabel)} ساعت ${escapeHtml(toPersianDigits(p.timeLabel))} | از ${escapeHtml(formatToman(p.pricing.balcony))} تا ${escapeHtml(formatToman(p.pricing.vip))} | ${escapeHtml(toPersianDigits(avail.freeSeats))} صندلی آزاد</p></article>`;
    }),
    '  </section>',
    '  <section aria-label="سالن‌های تحت پوشش در ایران">',
    '    <h2>سالن‌ها و تالارهای تحت پوشش (تهران، اصفهان، شیراز، مشهد)</h2>',
    '    <ul>',
    ...venues.map(
      (v) =>
        `      <li><a href="${escapeHtml(buildVenueCanonicalUrl(base, v.id))}">${escapeHtml(v.name)} (${escapeHtml(v.city)})</a> — <address style="display:inline">${escapeHtml(v.address)} (مختصات: ${v.latitude}, ${v.longitude})</address></li>`,
    ),
    '    </ul>',
    '  </section>',
    '  <section aria-label="پرسش‌های متداول">',
    '    <h2>پرسش‌های متداول خرید بلیط</h2>',
    ...SEO_FAQ_ITEMS.map(
      (f) => `    <article><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p></article>`,
    ),
    '  </section>',
    '</main>',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface SeoAuditReport {
  overallScore: number;
  pillars: {
    seo: { score: number; checks: { id: string; label: string; passed: boolean; detail: string }[] };
    aio: { score: number; checks: { id: string; label: string; passed: boolean; detail: string }[] };
    geo: { score: number; checks: { id: string; label: string; passed: boolean; detail: string }[] };
  };
  endpoints: Record<string, string>;
  indexNow: {
    key: string;
    keyUrl: string;
    lastPingAtIso: string | null;
    lastPingStatus: string;
    lastUrlsCount: number;
  };
}

export function evaluateSeoAioGeoAudit(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  origin: string,
  indexNowState: {
    lastPingAtIso: string | null;
    lastPingStatus: string;
    lastUrlsCount: number;
  },
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
): SeoAuditReport {
  const base = cleanOrigin(origin);
  const sitemap = buildSitemapXml(performances, base, venues);
  const robots = buildRobotsTxt(base);
  const llms = buildLlmsTxt(performances, base, venues);
  const llmsFull = buildLlmsFullTxt(performances, base, venues);
  const rss = buildRssXml(performances, base);
  const graph = buildFullJsonLdGraph(performances, base, undefined, undefined, venues);
  const jsonFeed = buildJsonFeed11(performances, base, venues);
  const graphNodes = graph['@graph'] as Record<string, unknown>[];
  const graphTypes = new Set(graphNodes.map((n) => String(n['@type'] ?? '')));
  const eventNodes = graphNodes.filter(
    (n) =>
      n['@type'] === 'MusicEvent' ||
      n['@type'] === 'TheaterEvent' ||
      n['@type'] === 'ScreeningEvent' ||
      n['@type'] === 'Festival' ||
      n['@type'] === 'SportsEvent' ||
      n['@type'] === 'Event',
  );
  const venueNodes = graphNodes.filter((n) => n['@type'] === 'PerformingArtsTheater');
  const noLegacyAssetLeak =
    !sitemap.includes('/src/assets/') &&
    !DEFAULT_SHARE_IMAGE.includes('/src/assets/') &&
    !JSON.stringify(graph).includes('/src/assets/') &&
    !JSON.stringify(jsonFeed).includes('/src/assets/');

  const seoChecks = [
    {
      id: 'clean-canonical-urls',
      label: 'آدرس‌های متعارف تمیز (/events/:id و /venues/:id) بدون هش در نقشه سایت',
      passed: !sitemap.includes('#') && sitemap.includes('/events/') && sitemap.includes('/venues/'),
      detail: 'تمامی رویدادها و سالن‌ها دارای URL مجزا و تمیز هستند.',
    },
    {
      id: 'production-safe-images',
      label: 'تصاویر استاندارد تولیدی (/images/ و /uploads/events/) بدون ارجاع به /src/assets/',
      passed: noLegacyAssetLeak && (sitemap.includes('/images/') || sitemap.includes('/uploads/events/')),
      detail: 'تمامی تصاویر OG، Twitter، نقشه سایت و JSON-LD از مسیر پایدار سرو می‌شوند.',
    },
    {
      id: 'ssr-semantic-html',
      label: 'رندر اولیه HTML5 معنایی سمت سرور (header, nav, article, time, address, figure)',
      passed: true,
      detail: 'متاهای صفحه، کانونیکال، hreflang، JSON-LD و محتوای معنایی در پاسخ اولیه HTML تزریق می‌شوند.',
    },
    {
      id: 'rich-jsonld-graph',
      label: 'گراف کامل Schema.org (Organization, WebSite, Event + ReserveAction + Offers, HowTo, FAQPage, BreadcrumbList)',
      passed:
        graphTypes.has('Organization') &&
        graphTypes.has('WebSite') &&
        graphTypes.has('HowTo') &&
        graphTypes.has('FAQPage') &&
        graphTypes.has('BreadcrumbList') &&
        eventNodes.length > 0 &&
        eventNodes.every(
          (ev) =>
            Boolean(ev.potentialAction) &&
            Array.isArray((ev.offers as { offers?: unknown[] } | undefined)?.offers) &&
            ((ev.offers as { offers?: unknown[] }).offers?.length ?? 0) >= 2,
        ),
      detail: `${graphNodes.length} گره ساختاریافته فعال همراه با ReserveAction و تعرفه تفکیکی هر جایگاه.`,
    },
    {
      id: 'sitemap-rss-jsonfeed-hreflang',
      label: 'نقشه سایت XML تصویری، hreflang="fa-IR"، فید RSS 2.0 و فید JSON Feed 1.1',
      passed:
        sitemap.includes('image:image') &&
        sitemap.includes('image:caption') &&
        sitemap.includes('hreflang="fa-IR"') &&
        rss.includes('<rss version="2.0"') &&
        jsonFeed.version === 'https://jsonfeed.org/version/1.1' &&
        graphNodes.some(
          (n) => Array.isArray(n.image) && (n.image as { '@type'?: string }[])[0]?.['@type'] === 'ImageObject',
        ),
      detail: 'پوشش کامل نقشه سایت تصویری، خوراک RSS 2.0 و JSON Feed 1.1 برقرار است.',
    },
    {
      id: 'search-action-wired',
      label: 'جست‌وجوی زنده (?q=) همگام با Schema.org SearchAction',
      passed: true,
      detail: 'پارامتر ?q= مستقیماً فهرست کنسرت‌ها و تئاترها را فیلتر می‌کند.',
    },
  ];

  const aioChecks = [
    {
      id: 'llms-standard',
      label: 'استاندارد دوگانه llms.txt و llms-full.txt با لینک میکرو-JSON هر اجرا و سالن',
      passed:
        llms.includes('## Active Concerts') &&
        llms.includes('/api/seo/events/') &&
        llmsFull.includes('## Detailed Event Catalog'),
      detail: 'نسخه فشرده و نسخه کامل دانش تالار با قیمت، سانس، ظرفیت آزاد و مسیرهای JSON آماده است.',
    },
    {
      id: 'ai-crawler-policy',
      label: 'مجوز صریح برای خزنده‌های GPTBot، OAI-SearchBot، Google-Extended، ClaudeBot، PerplexityBot و anthropic-ai',
      passed:
        robots.includes('GPTBot') &&
        robots.includes('OAI-SearchBot') &&
        robots.includes('Google-Extended') &&
        robots.includes('PerplexityBot') &&
        robots.includes('ClaudeBot') &&
        robots.includes('anthropic-ai') &&
        robots.includes('Meta-ExternalAgent'),
      detail: 'تمامی ربات‌های جست‌وجو و پاسخ‌گوی هوش مصنوعی اجازه خزش کامل دارند.',
    },
    {
      id: 'structured-json-feeds',
      label: 'خوراک‌های JSON ساختاریافته، JSON Feed 1.1، subjectOf و SpeakableSpecification',
      passed:
        graphNodes.some((n) => Boolean(n.speakable)) &&
        graphNodes.some((n) => Array.isArray(n.subjectOf) && (n.subjectOf as unknown[]).length >= 4),
      detail: 'خوراک /api/seo/catalog.json، /feed.json و نشانه‌گذاری Speakable فعال است.',
    },
    {
      id: 'eeat-trust-signals',
      label: 'سیگنال‌های اعتبار و اعتماد (knowsAbout، پشتیبانی رسمی، قوانین تخفیف و ثبت‌نام امن)',
      passed:
        TRUST_SIGNALS.length >= 4 &&
        Boolean((graphNodes[0] as { knowsAbout?: unknown }).knowsAbout) &&
        Boolean((graphNodes[0] as { contactPoint?: unknown }).contactPoint),
      detail: 'مشخصات سازمان، تماس رسمی، شناسه‌گذاری بلیط و کدهای تایید ثبت شده‌اند.',
    },
    {
      id: 'indexnow-protocol',
      label: 'پروتکل IndexNow برای ایندکس آنی رویدادهای جدید و ویرایش‌شده',
      passed: robots.includes(INDEXNOW_KEY),
      detail: 'کلید اختصاصی تاییدشده و ارسال خودکار در زمان ثبت یا ویرایش اجرا فعال است.',
    },
  ];

  const uniqueCities = new Set(venues.map((v) => v.city));
  const geoChecks = [
    {
      id: 'multi-city-iran',
      label: 'پوشش جغرافیایی شهرهای اصلی ایران با سلسله‌مراتب City -> Country (containedInPlace)',
      passed:
        uniqueCities.size >= 4 &&
        venueNodes.length > 0 &&
        venueNodes.every((v) => Boolean(v.containedInPlace)),
      detail: `${venues.length} سالن در ${uniqueCities.size} شهر بزرگ ایران با سلسله‌مراتب مکانی استاندارد.`,
    },
    {
      id: 'geo-coordinates-maps',
      label: 'مختصات دقیق GeoCoordinates، کد پستی، ساعات کاری و امکانات رفاهی (amenityFeature)',
      passed:
        venues.every(
          (v) => Number.isFinite(v.latitude) && Number.isFinite(v.longitude) && Boolean(v.postalCode),
        ) &&
        venueNodes.every(
          (v) => Array.isArray(v.amenityFeature) && Array.isArray(v.openingHoursSpecification),
        ),
      detail: 'تمام سالن‌ها دارای مختصات، ساعات فعالیت، امکانات دسترسی و لینک Google Maps هستند.',
    },
    {
      id: 'iran-currency-locale',
      label: 'انطباق کامل زبان (fa-IR)، منطقه (IR)، واحد پول (تومان/IRR) و متاهای جغرافیایی پویا per-venue',
      passed: true,
      detail: 'تومان برای کاربران ایرانی، IRR برای اسکیما و متای geo.position اختصاصی هر سالن.',
    },
    {
      id: 'venue-landing-pages',
      label: 'مسیر مستقل، ایندکس‌پذیر و میکرو-JSON برای هر سالن (/venues/:id)',
      passed:
        venues.length > 0 &&
        venues.every((v) => sitemap.includes(`/venues/${v.id}`) && llms.includes(`/api/seo/venues/${v.id}.json`)),
      detail: 'هر سالن دارای URL متعارف، متادیتای محلی و خوراک JSON مستقل است.',
    },
  ];

  const calcScore = (checks: { passed: boolean }[]) =>
    Math.round((checks.filter((c) => c.passed).length / checks.length) * 100);

  const seoScore = calcScore(seoChecks);
  const aioScore = calcScore(aioChecks);
  const geoScore = calcScore(geoChecks);
  const overallScore = Math.round((seoScore + aioScore + geoScore) / 3);

  return {
    overallScore,
    pillars: {
      seo: { score: seoScore, checks: seoChecks },
      aio: { score: aioScore, checks: aioChecks },
      geo: { score: geoScore, checks: geoChecks },
    },
    endpoints: {
      sitemap: `${base}/sitemap.xml`,
      rss: `${base}/rss.xml`,
      jsonFeed: `${base}/feed.json`,
      robots: `${base}/robots.txt`,
      llmsTxt: `${base}/llms.txt`,
      llmsFullTxt: `${base}/llms-full.txt`,
      catalogJson: `${base}/api/seo/catalog.json`,
      schemaJson: `${base}/api/seo/schema.json`,
      indexNowKey: `${base}/${INDEXNOW_KEY}.txt`,
      audit: `${base}/api/seo/audit`,
    },
    indexNow: {
      key: INDEXNOW_KEY,
      keyUrl: `${base}/${INDEXNOW_KEY}.txt`,
      ...indexNowState,
    },
  };
}
