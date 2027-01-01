import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  BANNER_CATALOG,
  INITIAL_PERFORMANCES,
  VIP_LOUNGE_LABEL,
  VIP_LOUNGE_PRICE_PER_SEAT,
  buildPerformanceImageAlt,
  evaluatePromoCode,
  formatSeatPersian,
  getSeatLayoutMetrics,
  getSeatTierFromId,
  isValidSeatIdForLayout,
  normalizePromoCode,
  normalizeSeatLayout,
  resolveSubjectBanner,
  resolveTicketSchedule,
  toPersianDigits,
} from './src/data/performances.ts';
import {
  BRAND_NAME,
  DEFAULT_SEEDED_VENUES,
  DEFAULT_SHARE_IMAGE,
  INDEXNOW_KEY,
  absoluteAssetUrl,
  buildCatalogFeedJson,
  buildEventCanonicalUrl,
  buildFullJsonLdGraph,
  buildJsonFeed11,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildPerformanceEventSchema,
  buildRobotsTxt,
  buildRssXml,
  buildSitemapXml,
  buildSsrSemanticSnapshotHtml,
  buildVenueCanonicalUrl,
  buildVenuePlaceSchema,
  evaluateSeoAioGeoAudit,
  findVenueMeta,
  formatSeoTitle,
  resolvePublicImagePath,
  trimDescriptionAtWord,
} from './src/utils/seoSchema.ts';
import type {
  AdminAnalyticsData,
  AdminOrganizerRow,
  AdminPerformanceRow,
  BuyerRegistration,
  ManagedVenue,
  OrganizerAttendee,
  OrganizerOverviewData,
  OrganizerPerformanceStat,
  OrganizerProfile,
  Performance,
  PerformanceSession,
  ReminderRecord,
  SeatLayoutConfig,
  SeatTier,
  TicketRecord,
  TransactionRecord,
} from './src/types/ticket.ts';

dotenv.config();

const PORT = 3000;
const SIGNING_SECRET =
  process.env.OTP_SIGNING_SECRET && process.env.OTP_SIGNING_SECRET.length >= 16
    ? process.env.OTP_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'venue_store.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'events');
const UPLOADED_BANNER_REGEX = /^\/uploads\/events\/[a-z0-9-]+-\d+-[a-z0-9]+\.(jpg|png|webp)$/;

interface StoredBuyerProfile extends BuyerRegistration {
  updatedAtIso: string;
}

interface StoredAdminAuth {
  salt: string;
  hash: string;
  claimedAtIso: string;
}

interface StoredOrganizer extends OrganizerProfile {
  salt: string;
  passwordHash: string;
}

interface PerformanceOverride {
  title?: string;
  subtitle?: string;
  category?: string;
  venue?: string;
  hallName?: string;
  dateLabel?: string;
  timeLabel?: string;
  duration?: string;
  directorOrMaestro?: string;
  description?: string;
  bannerUrl?: string;
  bannerAlt?: string;
  sessions?: PerformanceSession[];
  isActive?: boolean;
  pricing?: {
    vip: number;
    standard: number;
    balcony: number;
  };
  seatLayout?: SeatLayoutConfig;
  organizerId?: string;
  organizerName?: string;
}

interface VenueStore {
  bookedSeatsBySession: Record<string, string[]>;
  tickets: TicketRecord[];
  transactions: TransactionRecord[];
  profiles: Record<string, StoredBuyerProfile>;
  reminders: ReminderRecord[];
  organizers: StoredOrganizer[];
  customPerformances: Performance[];
  performanceOverrides: Record<string, PerformanceOverride>;
  deletedPerformanceIds: string[];
  customVenues: ManagedVenue[];
  venueOverrides: Record<string, Partial<ManagedVenue>>;
  deletedVenueIds: string[];
  checkedInTickets: Record<string, string>;
  adminAuth?: StoredAdminAuth;
}

function loadStore(): VenueStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VenueStore>;
      return {
        bookedSeatsBySession:
          parsed.bookedSeatsBySession && typeof parsed.bookedSeatsBySession === 'object'
            ? parsed.bookedSeatsBySession
            : {},
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        profiles:
          parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
        organizers: Array.isArray(parsed.organizers) ? parsed.organizers : [],
        customPerformances: Array.isArray(parsed.customPerformances) ? parsed.customPerformances : [],
        performanceOverrides:
          parsed.performanceOverrides && typeof parsed.performanceOverrides === 'object'
            ? parsed.performanceOverrides
            : {},
        deletedPerformanceIds: Array.isArray(parsed.deletedPerformanceIds)
          ? parsed.deletedPerformanceIds
          : [],
        customVenues: Array.isArray(parsed.customVenues) ? parsed.customVenues : [],
        venueOverrides:
          parsed.venueOverrides && typeof parsed.venueOverrides === 'object'
            ? parsed.venueOverrides
            : {},
        deletedVenueIds: Array.isArray(parsed.deletedVenueIds) ? parsed.deletedVenueIds : [],
        checkedInTickets:
          parsed.checkedInTickets && typeof parsed.checkedInTickets === 'object'
            ? parsed.checkedInTickets
            : {},
        adminAuth:
          parsed.adminAuth &&
          typeof parsed.adminAuth.salt === 'string' &&
          typeof parsed.adminAuth.hash === 'string'
            ? parsed.adminAuth
            : undefined,
      };
    }
  } catch (err) {
    console.error('Failed to read venue store, initializing clean store:', err);
  }
  return {
    bookedSeatsBySession: {},
    tickets: [],
    transactions: [],
    profiles: {},
    reminders: [],
    organizers: [],
    customPerformances: [],
    performanceOverrides: {},
    deletedPerformanceIds: [],
    customVenues: [],
    venueOverrides: {},
    deletedVenueIds: [],
    checkedInTickets: {},
  };
}

function saveStore(store: VenueStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const store = loadStore();

function recordTransaction(tx: TransactionRecord): void {
  store.transactions.unshift(tx);
  if (store.transactions.length > 1000) {
    store.transactions = store.transactions.slice(0, 1000);
  }
  saveStore(store);
}

function getBuyerProfileFromStore(phone: string, fallback?: Partial<BuyerRegistration>): StoredBuyerProfile {
  const saved = store.profiles[phone];
  if (saved) return saved;
  const latestTicket = store.tickets.find((t) => t.buyerPhone === phone);
  return {
    fullName: fallback?.fullName || latestTicket?.buyerName || 'کاربر تالار هنر',
    phone,
    nationalId: fallback?.nationalId || '',
    email: fallback?.email || latestTicket?.buyerEmail || `${phone}@guest.talarhonar.ir`,
    updatedAtIso: latestTicket?.createdAtIso || new Date().toISOString(),
  };
}

function getBuyerTransactions(phone: string): TransactionRecord[] {
  const direct = store.transactions.filter((tx) => tx.buyerPhone === phone);
  const existingCodes = new Set(direct.map((tx) => tx.trackingCode));
  const legacyFromTickets: TransactionRecord[] = store.tickets
    .filter((t) => t.buyerPhone === phone && !existingCodes.has(t.trackingCode))
    .map((t) => ({
      id: `tx_legacy_${t.id}`,
      trackingCode: t.trackingCode,
      ticketNumber: t.ticketNumber,
      performanceId: t.performanceId,
      performanceTitle: t.performanceTitle,
      amount: t.totalAmount,
      subtotal: t.subtotal,
      taxAmount: t.taxAmount,
      cardMasked: t.cardMasked,
      bankName: t.bankName,
      buyerPhone: t.buyerPhone,
      seatsCount: t.seats.length,
      status: 'succeeded',
      createdAtIso: t.createdAtIso,
    }));
  return [...direct, ...legacyFromTickets].sort(
    (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
  );
}

function extractBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice('Bearer '.length).trim();
}

const adminLoginAttempts = new Map<string, { count: number; windowStart: number }>();

function getEnvAdminPasscode(): string {
  return typeof process.env.ADMIN_PASSCODE === 'string' ? process.env.ADMIN_PASSCODE.trim() : '';
}

function hashAdminPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signAdminToken(): string {
  const encoded = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + 2 * 60 * 60_000 }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`admin:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`admin:${encoded}`)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && Date.now() <= parsed.exp;
  } catch {
    return false;
  }
}

const ALLOWED_BANNER_PATHS = new Set(BANNER_CATALOG.map((b) => b.url));

function isAllowedBannerUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return ALLOWED_BANNER_PATHS.has(trimmed) || UPLOADED_BANNER_REGEX.test(trimmed);
}

function detectImageExtension(buf: Buffer, declaredMime: string): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (declaredMime === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    declaredMime === 'image/png' &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  if (
    declaredMime === 'image/webp' &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function buildSafeBannerSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'event-poster';
}

const organizerAuthAttempts = new Map<string, { count: number; windowStart: number }>();

function maskPhone(phone: string): string {
  if (!phone || phone.length < 7) return '—';
  return `${phone.slice(0, 4)}***${phone.slice(-4)}`;
}

function getAllVenues(): ManagedVenue[] {
  const deletedSet = new Set(store.deletedVenueIds);
  const combined = [...DEFAULT_SEEDED_VENUES, ...store.customVenues].filter(
    (v) => !deletedSet.has(v.id),
  );
  return combined.map((venue) => {
    const ov = store.venueOverrides[venue.id];
    const merged: ManagedVenue = ov ? { ...venue, ...ov } : { ...venue };
    const normalizedLayout = normalizeSeatLayout(merged.seatLayout);
    const metrics = getSeatLayoutMetrics(normalizedLayout);
    return {
      ...merged,
      seatLayout: normalizedLayout,
      totalSeats: metrics.totalSeats,
      blockCount: metrics.blockCount,
      capacity:
        typeof merged.capacity === 'number' && merged.capacity > 0
          ? merged.capacity
          : metrics.totalSeats,
    };
  });
}

function getAllPerformances(): Performance[] {
  const deletedSet = new Set(store.deletedPerformanceIds);
  const combined = [...store.customPerformances, ...INITIAL_PERFORMANCES].filter(
    (p) => !deletedSet.has(p.id),
  );
  return combined.map((perf) => {
    const ov = store.performanceOverrides[perf.id];
    if (!ov) return perf;
    return {
      ...perf,
      title: ov.title ?? perf.title,
      subtitle: ov.subtitle ?? perf.subtitle,
      category: ov.category ?? perf.category,
      venue: ov.venue ?? perf.venue,
      hallName: ov.hallName ?? perf.hallName,
      dateLabel: ov.dateLabel ?? perf.dateLabel,
      timeLabel: ov.timeLabel ?? perf.timeLabel,
      duration: ov.duration ?? perf.duration,
      directorOrMaestro: ov.directorOrMaestro ?? perf.directorOrMaestro,
      description: ov.description ?? perf.description,
      bannerUrl: ov.bannerUrl ?? perf.bannerUrl,
      bannerAlt: ov.bannerAlt ?? perf.bannerAlt,
      sessions: Array.isArray(ov.sessions) && ov.sessions.length > 0 ? ov.sessions : perf.sessions,
      isActive: typeof ov.isActive === 'boolean' ? ov.isActive : perf.isActive,
      pricing: ov.pricing ? { ...ov.pricing } : perf.pricing,
      seatLayout: ov.seatLayout ? normalizeSeatLayout(ov.seatLayout) : perf.seatLayout,
      organizerId: ov.organizerId ?? perf.organizerId,
      organizerName: ov.organizerName ?? perf.organizerName,
    };
  });
}

function sanitizeSessionsInput(
  rawSessions: unknown,
  fallbackDateLabel: string,
  fallbackTimeLabel: string,
  durationMinutes: number,
  totalSeatsPerSession: number,
): PerformanceSession[] {
  const list = Array.isArray(rawSessions) ? rawSessions : [];
  const cleaned: PerformanceSession[] = [];
  for (let i = 0; i < Math.min(list.length, 8); i += 1) {
    const item = list[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const dLabel = typeof item.dateLabel === 'string' ? item.dateLabel.trim() : '';
    const tLabel = typeof item.timeLabel === 'string' ? item.timeLabel.trim() : '';
    if (!dLabel || !tLabel) continue;
    const id =
      typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,24}$/.test(item.id.trim())
        ? item.id.trim()
        : `s${i + 1}`;
    const startDate = new Date(Date.now() + (14 + i * 2) * 24 * 60 * 60_000);
    const parsedTime = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(normalizeDigits(tLabel));
    if (parsedTime) {
      startDate.setUTCHours(Number(parsedTime[1]) - 3, Number(parsedTime[2]) - 30, 0, 0);
    }
    cleaned.push({
      id,
      dateLabel: dLabel.slice(0, 64),
      timeLabel: tLabel.slice(0, 16),
      remainingEstimate: totalSeatsPerSession,
      startIso:
        typeof item.startIso === 'string' && !Number.isNaN(Date.parse(item.startIso))
          ? item.startIso
          : startDate.toISOString(),
      durationMinutes,
    });
  }
  if (cleaned.length > 0) return cleaned;

  const startDate = new Date(Date.now() + 14 * 24 * 60 * 60_000);
  const parsedTime = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(normalizeDigits(fallbackTimeLabel));
  if (parsedTime) {
    startDate.setUTCHours(Number(parsedTime[1]) - 3, Number(parsedTime[2]) - 30, 0, 0);
  }
  return [
    {
      id: 's1',
      dateLabel: fallbackDateLabel.slice(0, 64),
      timeLabel: fallbackTimeLabel.slice(0, 16),
      remainingEstimate: totalSeatsPerSession,
      startIso: startDate.toISOString(),
      durationMinutes,
    },
  ];
}

function buildValidatedVenue(
  body: Record<string, unknown>,
  existing?: ManagedVenue,
): { venue?: ManagedVenue; error?: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : existing?.name ?? '';
  const city = typeof body.city === 'string' ? body.city.trim() : existing?.city ?? '';
  const region = typeof body.region === 'string' ? body.region.trim() : existing?.region || city;
  const district = typeof body.district === 'string' ? body.district.trim() : existing?.district ?? '';
  const postalCode =
    typeof body.postalCode === 'string' && body.postalCode.trim()
      ? normalizeDigits(body.postalCode).slice(0, 12)
      : existing?.postalCode || '1133913111';
  const address =
    typeof body.address === 'string'
      ? body.address.trim()
      : existing?.address ?? '';
  const summary =
    typeof body.summary === 'string'
      ? body.summary.trim()
      : existing?.summary ?? '';
  const accessibility =
    typeof body.accessibility === 'string' && body.accessibility.trim()
      ? body.accessibility.trim()
      : existing?.accessibility || 'دسترسی استاندارد و راهنمای ورود مهمانان';

  const rawLat = Number(body.latitude);
  const rawLng = Number(body.longitude);
  const latitude = Number.isFinite(rawLat) && rawLat >= 20 && rawLat <= 45 ? rawLat : existing?.latitude ?? 35.6989;
  const longitude = Number.isFinite(rawLng) && rawLng >= 40 && rawLng <= 66 ? rawLng : existing?.longitude ?? 51.4094;

  const rawHalls = Array.isArray(body.halls)
    ? body.halls.map((h) => (typeof h === 'string' ? h.trim() : '')).filter(Boolean)
    : typeof body.hallsText === 'string'
      ? body.hallsText
          .split(/[،,\n]/)
          .map((h) => h.trim())
          .filter(Boolean)
      : existing?.halls ?? [];
  const halls = rawHalls.length > 0 ? rawHalls.slice(0, 10) : [`سالن اصلی ${name || 'تالار'}`];

  if (name.length < 2 || name.length > 80) {
    return { error: 'نام سالن باید بین ۲ تا ۸۰ کاراکتر باشد.' };
  }
  if (city.length < 2 || city.length > 40) {
    return { error: 'نام شهر برگزاری را وارد کنید.' };
  }

  const seatLayout = normalizeSeatLayout(
    body.seatLayout && typeof body.seatLayout === 'object'
      ? (body.seatLayout as Partial<SeatLayoutConfig>)
      : existing?.seatLayout,
  );
  const metrics = getSeatLayoutMetrics(seatLayout);
  const requestedCap = Number(body.capacity);
  const capacity =
    Number.isFinite(requestedCap) && requestedCap > 0
      ? Math.round(requestedCap)
      : metrics.totalSeats;

  const id =
    existing?.id ??
    `venue-${Date.now()}-${crypto.randomInt(100, 999)}`;

  return {
    venue: {
      id,
      name,
      city,
      region: region || city,
      district: district || city,
      postalCode,
      address: address || `${city}، ${name}`,
      latitude,
      longitude,
      capacity,
      accessibility,
      summary: summary || `${name} در شهر ${city} با چیدمان استاندارد ${toPersianDigits(metrics.totalSeats)} صندلی.`,
      halls,
      seatLayout,
      isSeeded: existing?.isSeeded ?? false,
      updatedAtIso: new Date().toISOString(),
      totalSeats: metrics.totalSeats,
      blockCount: metrics.blockCount,
    },
  };
}

function signOrganizerToken(organizerId: string): string {
  const encoded = Buffer.from(
    JSON.stringify({ role: 'organizer', organizerId, exp: Date.now() + 4 * 60 * 60_000 }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`organizer:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOrganizerToken(token: string): StoredOrganizer | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`organizer:${encoded}`)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      organizerId?: string;
      exp?: number;
    };
    if (
      parsed.role !== 'organizer' ||
      typeof parsed.organizerId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return store.organizers.find((o) => o.id === parsed.organizerId) ?? null;
  } catch {
    return null;
  }
}

function toPublicOrganizer(org: StoredOrganizer): OrganizerProfile {
  return {
    id: org.id,
    fullName: org.fullName,
    organizationName: org.organizationName,
    email: org.email,
    phone: org.phone,
    verified: org.verified,
    createdAtIso: org.createdAtIso,
  };
}

function computeOrganizerOverview(organizer: StoredOrganizer): OrganizerOverviewData {
  const allPerfs = getAllPerformances();
  const mine = allPerfs.filter((p) => p.organizerId === organizer.id);
  const myIds = new Set(mine.map((p) => p.id));

  let totalSeatsCapacity = 0;
  let totalBookedSeats = 0;
  let totalCombinedRevenue = 0;
  let totalOnlineRevenue = 0;
  let totalOrdersCount = 0;
  let checkedInTickets = 0;

  const tierTotals: Record<SeatTier, { totalSeats: number; bookedSeats: number; tierLabel: string }> = {
    vip: { totalSeats: 0, bookedSeats: 0, tierLabel: 'جایگاه ویژه (VIP)' },
    standard: { totalSeats: 0, bookedSeats: 0, tierLabel: 'همکف استاندارد' },
    balcony: { totalSeats: 0, bookedSeats: 0, tierLabel: 'بالکن طبقه اول' },
  };

  const performanceStats: OrganizerPerformanceStat[] = [];

  for (const perf of mine) {
    const metrics = getSeatLayoutMetrics(perf.seatLayout);
    const totalSeatsPerSession = Math.max(1, metrics.totalSeats);
    const tierCapPerSession = metrics.tierCounts;

    let perfTotal = 0;
    let perfBooked = 0;
    let perfCombinedRevenue = 0;
    const sessionStats: OrganizerPerformanceStat['sessions'] = [];

    for (const session of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, session.id);
      for (const seatId of bookedList) {
        const { tier } = getSeatTierFromId(seatId, metrics.layout);
        tierTotals[tier].bookedSeats += 1;
        perfCombinedRevenue += Math.round(perf.pricing[tier] * 1.09);
      }
      tierTotals.vip.totalSeats += tierCapPerSession.vip;
      tierTotals.standard.totalSeats += tierCapPerSession.standard;
      tierTotals.balcony.totalSeats += tierCapPerSession.balcony;

      perfTotal += totalSeatsPerSession;
      perfBooked += bookedList.length;

      sessionStats.push({
        id: session.id,
        dateLabel: session.dateLabel,
        timeLabel: session.timeLabel,
        totalSeats: totalSeatsPerSession,
        bookedSeats: bookedList.length,
        occupancyPct: Number(((bookedList.length / totalSeatsPerSession) * 100).toFixed(1)),
      });
    }

    const perfTickets = store.tickets.filter((t) => t.performanceId === perf.id);
    const perfOnlineRevenue = perfTickets.reduce((sum, t) => sum + t.totalAmount, 0);
    const perfCheckedIn = perfTickets.filter((t) => Boolean(store.checkedInTickets[t.ticketNumber])).length;

    totalSeatsCapacity += perfTotal;
    totalBookedSeats += perfBooked;
    totalCombinedRevenue += perfCombinedRevenue;
    totalOnlineRevenue += perfOnlineRevenue;
    totalOrdersCount += perfTickets.length;
    checkedInTickets += perfCheckedIn;

    performanceStats.push({
      performance: perf,
      totalSeats: perfTotal,
      bookedSeats: perfBooked,
      availableSeats: Math.max(0, perfTotal - perfBooked),
      occupancyPct: perfTotal > 0 ? Number(((perfBooked / perfTotal) * 100).toFixed(1)) : 0,
      onlineOrdersCount: perfTickets.length,
      onlineRevenue: perfOnlineRevenue,
      combinedRevenue: perfCombinedRevenue,
      checkedInCount: perfCheckedIn,
      sessions: sessionStats,
    });
  }

  const attendees: OrganizerAttendee[] = store.tickets
    .filter((t) => myIds.has(t.performanceId))
    .map((t) => ({
      ticketNumber: t.ticketNumber,
      performanceId: t.performanceId,
      performanceTitle: t.performanceTitle,
      sessionId: t.sessionId,
      dateLabel: t.dateLabel,
      timeLabel: t.timeLabel,
      buyerName: t.buyerName,
      buyerPhoneMasked: maskPhone(t.buyerPhone),
      seats: t.seats,
      seatsCount: t.seats.length,
      totalAmount: t.totalAmount,
      checkedIn: Boolean(store.checkedInTickets[t.ticketNumber]),
      checkedInAtIso: store.checkedInTickets[t.ticketNumber],
      createdAtIso: t.createdAtIso,
    }));

  const unassignedPerformances = allPerfs
    .filter((p) => !p.organizerId)
    .map((p) => ({
      id: p.id,
      title: p.title,
      venue: p.venue,
      dateLabel: p.dateLabel,
      category: p.category,
    }));

  return {
    organizer: toPublicOrganizer(organizer),
    summary: {
      totalPerformances: mine.length,
      activePerformances: mine.filter((p) => p.isActive).length,
      totalSeatsCapacity,
      totalBookedSeats,
      overallOccupancyPct:
        totalSeatsCapacity > 0
          ? Number(((totalBookedSeats / totalSeatsCapacity) * 100).toFixed(1))
          : 0,
      totalOnlineRevenue,
      totalCombinedRevenue,
      totalOrdersCount,
      checkedInTickets,
    },
    performances: performanceStats,
    unassignedPerformances,
    tierOccupancy: (['vip', 'standard', 'balcony'] as SeatTier[]).map((tier) => ({
      tier,
      tierLabel: tierTotals[tier].tierLabel,
      totalSeats: tierTotals[tier].totalSeats,
      bookedSeats: tierTotals[tier].bookedSeats,
      occupancyPct:
        tierTotals[tier].totalSeats > 0
          ? Number(((tierTotals[tier].bookedSeats / tierTotals[tier].totalSeats) * 100).toFixed(1))
          : 0,
    })),
    attendees,
  };
}

function computeAdminManagement(): {
  performances: AdminPerformanceRow[];
  organizers: AdminOrganizerRow[];
  venues: ManagedVenue[];
  hasSeededDemosActive: boolean;
} {
  const allPerfs = getAllPerformances();
  const orgRevenue = new Map<string, number>();
  const orgPerfCount = new Map<string, number>();
  const deletedSet = new Set(store.deletedPerformanceIds);
  const hasSeededDemosActive = INITIAL_PERFORMANCES.some((p) => !deletedSet.has(p.id));

  const performances: AdminPerformanceRow[] = allPerfs.map((perf) => {
    const metrics = getSeatLayoutMetrics(perf.seatLayout);
    const totalSeatsPerSession = Math.max(1, metrics.totalSeats);
    let totalSeats = 0;
    let bookedSeats = 0;
    let revenue = 0;

    for (const s of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, s.id);
      totalSeats += totalSeatsPerSession;
      bookedSeats += bookedList.length;
      for (const seatId of bookedList) {
        const { tier } = getSeatTierFromId(seatId, metrics.layout);
        revenue += Math.round(perf.pricing[tier] * 1.09);
      }
    }

    if (perf.organizerId) {
      orgRevenue.set(perf.organizerId, (orgRevenue.get(perf.organizerId) ?? 0) + revenue);
      orgPerfCount.set(perf.organizerId, (orgPerfCount.get(perf.organizerId) ?? 0) + 1);
    }

    return {
      id: perf.id,
      title: perf.title,
      category: perf.category,
      venue: perf.venue,
      organizerId: perf.organizerId,
      organizerName: perf.organizerName ?? 'مدیریت مرکزی تالار',
      isActive: perf.isActive,
      sessionsCount: perf.sessions.length,
      totalSeats,
      bookedSeats,
      occupancyPct: totalSeats > 0 ? Number(((bookedSeats / totalSeats) * 100).toFixed(1)) : 0,
      revenue,
      pricing: perf.pricing,
      performance: perf,
    };
  });

  const organizers: AdminOrganizerRow[] = store.organizers.map((org) => ({
    id: org.id,
    fullName: org.fullName,
    organizationName: org.organizationName,
    email: org.email,
    phoneMasked: maskPhone(org.phone),
    verified: org.verified,
    performancesCount: orgPerfCount.get(org.id) ?? 0,
    totalRevenue: orgRevenue.get(org.id) ?? 0,
    createdAtIso: org.createdAtIso,
  }));

  return { performances, organizers, venues: getAllVenues(), hasSeededDemosActive };
}

function shortPerformanceTitle(title: string): string {
  if (title.includes('سمفونیک')) return 'ارکستر سمفونیک';
  if (title.includes('نیستان')) return 'نوای نیستان';
  if (title.includes('سایه‌های روشنایی')) return 'سایه‌های روشنایی';
  if (title.includes('سکوت سپید')) return 'سکوت سپید';
  return title.slice(0, 18);
}

function computeAdminAnalytics(daysWindow: number): AdminAnalyticsData {
  const safeDays = daysWindow === 7 || daysWindow === 30 ? daysWindow : 14;

  let totalSeatsCapacity = 0;
  let totalBookedSeats = 0;
  let totalCombinedSeatsRevenue = 0;

  const tierTotals: Record<SeatTier, { totalSeats: number; bookedSeats: number; revenue: number; tierLabel: string }> = {
    vip: { totalSeats: 0, bookedSeats: 0, revenue: 0, tierLabel: 'جایگاه ویژه (VIP)' },
    standard: { totalSeats: 0, bookedSeats: 0, revenue: 0, tierLabel: 'همکف استاندارد' },
    balcony: { totalSeats: 0, bookedSeats: 0, revenue: 0, tierLabel: 'بالکن طبقه اول' },
  };

  const occupancyByPerformance: AdminAnalyticsData['occupancyByPerformance'] = [];
  const occupancyBySession: AdminAnalyticsData['occupancyBySession'] = [];

  const allPerfs = getAllPerformances();
  const perfCategoryById = new Map<string, string>();
  const categoriesSet = new Set<string>();
  const sessionMonthBuckets = new Map<string, { label: string; sortTs: number; totalRevenue: number; byCategory: Record<string, number> }>();
  const categoryCombinedTotals = new Map<string, { revenue: number; bookedSeats: number }>();

  const persianMonthFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'short',
    timeZone: 'Asia/Tehran',
  });
  const persianKeyFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
    year: 'numeric',
    month: 'numeric',
    timeZone: 'Asia/Tehran',
  });

  const getMonthBucketMeta = (date: Date): { key: string; label: string; sortTs: number } => {
    const keyParts = persianKeyFormatter.formatToParts(date);
    const numYear = Number((keyParts.find((p) => p.type === 'year')?.value ?? '').replace(/\D/g, ''));
    const numMonth = Number((keyParts.find((p) => p.type === 'month')?.value ?? '').replace(/\D/g, ''));
    const parts = persianMonthFormatter.formatToParts(date);
    const yearPart = parts.find((p) => p.type === 'year')?.value ?? String(date.getFullYear());
    const monthPart = parts.find((p) => p.type === 'month')?.value ?? '';
    const key =
      numYear > 0 && numMonth > 0
        ? `${numYear}-${String(numMonth).padStart(2, '0')}`
        : `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = `${monthPart} ${yearPart}`.trim() || date.toLocaleDateString('fa-IR', { year: 'numeric', month: 'short' });
    const sortTs =
      numYear > 0 && numMonth > 0
        ? numYear * 100 + numMonth
        : date.getUTCFullYear() * 100 + (date.getUTCMonth() + 1);
    return { key, label, sortTs };
  };

  const DEFAULT_COMMISSION_RATE_PCT = 5;
  const onlineByPerf = new Map<
    string,
    { orders: number; seats: number; base: number; tax: number; gross: number }
  >();
  for (const ticket of store.tickets) {
    const prev = onlineByPerf.get(ticket.performanceId) ?? {
      orders: 0,
      seats: 0,
      base: 0,
      tax: 0,
      gross: 0,
    };
    const safeBase =
      ticket.subtotal > 0
        ? ticket.subtotal
        : ticket.seatDetails.reduce((s, d) => s + d.price, 0);
    const safeTax =
      ticket.taxAmount >= 0 && ticket.subtotal > 0
        ? ticket.taxAmount
        : Math.max(0, ticket.totalAmount - safeBase);
    prev.orders += 1;
    prev.seats += ticket.seats.length;
    prev.base += safeBase;
    prev.tax += safeTax;
    prev.gross += safeBase + safeTax;
    onlineByPerf.set(ticket.performanceId, prev);
  }
  const revenueBreakdownRows: AdminAnalyticsData['revenueBreakdown']['rows'] = [];

  for (const perf of allPerfs) {
    const metrics = getSeatLayoutMetrics(perf.seatLayout);
    const totalSeatsPerSession = Math.max(1, metrics.totalSeats);
    const tierCapacityPerSession = metrics.tierCounts;

    perfCategoryById.set(perf.id, perf.category);
    categoriesSet.add(perf.category);
    let perfTotal = 0;
    let perfBooked = 0;
    let perfRevenue = 0;
    let perfBaseSubtotal = 0;
    let perfTaxAmount = 0;

    for (const session of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, session.id);
      const sessionTierBooked: Record<SeatTier, number> = { vip: 0, standard: 0, balcony: 0 };
      let sessionRevenue = 0;

      for (const seatId of bookedList) {
        const { tier } = getSeatTierFromId(seatId, metrics.layout);
        const basePrice = perf.pricing[tier];
        const seatTax = Math.round(basePrice * 0.09);
        const priceWithTax = basePrice + seatTax;
        sessionTierBooked[tier] += 1;
        tierTotals[tier].bookedSeats += 1;
        tierTotals[tier].revenue += priceWithTax;
        perfBaseSubtotal += basePrice;
        perfTaxAmount += seatTax;
        perfRevenue += priceWithTax;
        sessionRevenue += priceWithTax;
      }

      const sessionDate = session.startIso ? new Date(session.startIso) : new Date();
      if (!Number.isNaN(sessionDate.getTime())) {
        const meta = getMonthBucketMeta(sessionDate);
        const existingMonth = sessionMonthBuckets.get(meta.key) ?? {
          label: meta.label,
          sortTs: meta.sortTs,
          totalRevenue: 0,
          byCategory: {},
        };
        existingMonth.totalRevenue += sessionRevenue;
        existingMonth.byCategory[perf.category] =
          (existingMonth.byCategory[perf.category] ?? 0) + sessionRevenue;
        sessionMonthBuckets.set(meta.key, existingMonth);
      }

      const existingCatCombined = categoryCombinedTotals.get(perf.category) ?? {
        revenue: 0,
        bookedSeats: 0,
      };
      existingCatCombined.revenue += sessionRevenue;
      existingCatCombined.bookedSeats += bookedList.length;
      categoryCombinedTotals.set(perf.category, existingCatCombined);

      tierTotals.vip.totalSeats += tierCapacityPerSession.vip;
      tierTotals.standard.totalSeats += tierCapacityPerSession.standard;
      tierTotals.balcony.totalSeats += tierCapacityPerSession.balcony;

      perfTotal += totalSeatsPerSession;
      perfBooked += bookedList.length;

      occupancyBySession.push({
        id: `${perf.id}-${session.id}`,
        performanceId: perf.id,
        performanceTitle: shortPerformanceTitle(perf.title),
        dateLabel: session.dateLabel,
        timeLabel: session.timeLabel,
        totalSeats: totalSeatsPerSession,
        bookedSeats: bookedList.length,
        occupancyPct: Number(((bookedList.length / totalSeatsPerSession) * 100).toFixed(1)),
        vipPct: tierCapacityPerSession.vip > 0 ? Number(((sessionTierBooked.vip / tierCapacityPerSession.vip) * 100).toFixed(1)) : 0,
        standardPct: tierCapacityPerSession.standard > 0 ? Number(((sessionTierBooked.standard / tierCapacityPerSession.standard) * 100).toFixed(1)) : 0,
        balconyPct: tierCapacityPerSession.balcony > 0 ? Number(((sessionTierBooked.balcony / tierCapacityPerSession.balcony) * 100).toFixed(1)) : 0,
      });
    }

    totalSeatsCapacity += perfTotal;
    totalBookedSeats += perfBooked;
    totalCombinedSeatsRevenue += perfRevenue;

    const vatCore6 = Math.round((perfTaxAmount * 6) / 9);
    const duties3 = Math.max(0, perfTaxAmount - vatCore6);
    const commissionAmount = Math.round(
      (perfBaseSubtotal * DEFAULT_COMMISSION_RATE_PCT) / 100,
    );
    const netOrganizerPayout = Math.max(0, perfBaseSubtotal - commissionAmount);
    const onlineStats = onlineByPerf.get(perf.id) ?? {
      orders: 0,
      seats: 0,
      base: 0,
      tax: 0,
      gross: 0,
    };
    const onlineVatCore6 = Math.round((onlineStats.tax * 6) / 9);
    const onlineDuties3 = Math.max(0, onlineStats.tax - onlineVatCore6);

    revenueBreakdownRows.push({
      performanceId: perf.id,
      title: perf.title,
      shortTitle: shortPerformanceTitle(perf.title),
      category: perf.category,
      venue: perf.venue,
      sessionsCount: perf.sessions.length,
      bookedSeats: perfBooked,
      totalSeats: perfTotal,
      baseSubtotal: perfBaseSubtotal,
      vatCore6,
      duties3,
      taxAmount: perfTaxAmount,
      grossRevenue: perfRevenue,
      commissionAmount,
      netOrganizerPayout,
      onlineOrdersCount: onlineStats.orders,
      onlineSeats: onlineStats.seats,
      onlineBaseSubtotal: onlineStats.base,
      onlineVatCore6,
      onlineDuties3,
      onlineTaxAmount: onlineStats.tax,
      onlineGrossRevenue: onlineStats.gross,
    });

    occupancyByPerformance.push({
      performanceId: perf.id,
      title: perf.title,
      shortTitle: shortPerformanceTitle(perf.title),
      category: perf.category,
      venue: perf.venue,
      totalSeats: perfTotal,
      bookedSeats: perfBooked,
      availableSeats: perfTotal - perfBooked,
      occupancyPct: Number(((perfBooked / perfTotal) * 100).toFixed(1)),
      revenue: perfRevenue,
    });
  }

  const totalOnlineRevenue = store.tickets.reduce((sum, t) => sum + t.totalAmount, 0);
  const totalPrebookedRevenue = Math.max(0, totalCombinedSeatsRevenue - totalOnlineRevenue);

  // Build Daily Sales timeline for the last N days from real issued tickets
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayBuckets = new Map<string, { onlineSales: number; ordersCount: number; seatsSold: number }>();
  const dailySales: AdminAnalyticsData['dailySales'] = [];

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    const label = d.toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' });
    dayBuckets.set(dateKey, { onlineSales: 0, ordersCount: 0, seatsSold: 0 });
    dailySales.push({
      dateKey,
      label,
      onlineSales: 0,
      ordersCount: 0,
      seatsSold: 0,
    });
  }

  for (const ticket of store.tickets) {
    const dt = new Date(ticket.createdAtIso);
    if (Number.isNaN(dt.getTime())) continue;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate(),
    ).padStart(2, '0')}`;
    const bucket = dayBuckets.get(key);
    if (bucket) {
      bucket.onlineSales += ticket.totalAmount;
      bucket.ordersCount += 1;
      bucket.seatsSold += ticket.seats.length;
    }
  }

  for (const point of dailySales) {
    const bucket = dayBuckets.get(point.dateKey);
    if (bucket) {
      point.onlineSales = bucket.onlineSales;
      point.ordersCount = bucket.ordersCount;
      point.seatsSold = bucket.seatsSold;
    }
  }

  const succeededTransactions = store.transactions.filter((tx) => tx.status === 'succeeded').length;
  const legacySucceededCount = store.tickets.filter(
    (t) => !store.transactions.some((tx) => tx.trackingCode === t.trackingCode),
  ).length;
  const totalSucceeded = succeededTransactions + legacySucceededCount;
  const totalFailed = store.transactions.filter((tx) => tx.status === 'failed').length;
  const totalTxAttempts = totalSucceeded + totalFailed;
  const paymentSuccessRatePct =
    totalTxAttempts > 0 ? Number(((totalSucceeded / totalTxAttempts) * 100).toFixed(1)) : 100;

  // Build real monthly category breakdown by online purchase date (last 6 months)
  const purchaseMonthBuckets = new Map<string, { label: string; sortTs: number; totalRevenue: number; byCategory: Record<string, number> }>();
  const categoryOnlineTotals = new Map<string, { revenue: number; bookedSeats: number }>();

  const cursor = new Date();
  let guard = 0;
  while (purchaseMonthBuckets.size < 6 && guard < 40) {
    const meta = getMonthBucketMeta(cursor);
    if (!purchaseMonthBuckets.has(meta.key)) {
      purchaseMonthBuckets.set(meta.key, {
        label: meta.label,
        sortTs: meta.sortTs,
        totalRevenue: 0,
        byCategory: {},
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() - 10);
    guard += 1;
  }

  for (const ticket of store.tickets) {
    const cat = perfCategoryById.get(ticket.performanceId) ?? 'سایر اجراها';
    categoriesSet.add(cat);

    const existingCatOnline = categoryOnlineTotals.get(cat) ?? { revenue: 0, bookedSeats: 0 };
    existingCatOnline.revenue += ticket.totalAmount;
    existingCatOnline.bookedSeats += ticket.seats.length;
    categoryOnlineTotals.set(cat, existingCatOnline);

    const dt = new Date(ticket.createdAtIso);
    if (Number.isNaN(dt.getTime())) continue;
    const meta = getMonthBucketMeta(dt);
    const bucket = purchaseMonthBuckets.get(meta.key) ?? {
      label: meta.label,
      sortTs: meta.sortTs,
      totalRevenue: 0,
      byCategory: {},
    };
    bucket.totalRevenue += ticket.totalAmount;
    bucket.byCategory[cat] = (bucket.byCategory[cat] ?? 0) + ticket.totalAmount;
    purchaseMonthBuckets.set(meta.key, bucket);
  }

  const categories = Array.from(categoriesSet);

  const normalizeMonthPoint = (
    monthKey: string,
    v: { label: string; totalRevenue: number; byCategory: Record<string, number> },
  ) => {
    const byCategory: Record<string, number> = {};
    for (const cat of categories) {
      byCategory[cat] = v.byCategory[cat] ?? 0;
    }
    return {
      monthKey,
      label: v.label,
      totalRevenue: v.totalRevenue,
      byCategory,
    };
  };

  const bySessionMonth = Array.from(sessionMonthBuckets.entries())
    .sort((a, b) => a[1].sortTs - b[1].sortTs)
    .map(([key, val]) => normalizeMonthPoint(key, val));

  const byPurchaseMonth = Array.from(purchaseMonthBuckets.entries())
    .sort((a, b) => a[1].sortTs - b[1].sortTs)
    .slice(-6)
    .map(([key, val]) => normalizeMonthPoint(key, val));

  const totalCatCombinedRev = Array.from(categoryCombinedTotals.values()).reduce(
    (s, x) => s + x.revenue,
    0,
  );
  const totalCatOnlineRev = Array.from(categoryOnlineTotals.values()).reduce(
    (s, x) => s + x.revenue,
    0,
  );

  const categoryTotalsCombined = categories
    .map((category) => {
      const entry = categoryCombinedTotals.get(category) ?? { revenue: 0, bookedSeats: 0 };
      return {
        category,
        revenue: entry.revenue,
        bookedSeats: entry.bookedSeats,
        sharePct:
          totalCatCombinedRev > 0
            ? Number(((entry.revenue / totalCatCombinedRev) * 100).toFixed(1))
            : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const categoryTotalsOnline = categories
    .map((category) => {
      const entry = categoryOnlineTotals.get(category) ?? { revenue: 0, bookedSeats: 0 };
      return {
        category,
        revenue: entry.revenue,
        bookedSeats: entry.bookedSeats,
        sharePct:
          totalCatOnlineRev > 0
            ? Number(((entry.revenue / totalCatOnlineRev) * 100).toFixed(1))
            : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const revenueTotals = revenueBreakdownRows.reduce(
    (acc, r) => ({
      sessionsCount: acc.sessionsCount + r.sessionsCount,
      bookedSeats: acc.bookedSeats + r.bookedSeats,
      totalSeats: acc.totalSeats + r.totalSeats,
      baseSubtotal: acc.baseSubtotal + r.baseSubtotal,
      vatCore6: acc.vatCore6 + r.vatCore6,
      duties3: acc.duties3 + r.duties3,
      taxAmount: acc.taxAmount + r.taxAmount,
      grossRevenue: acc.grossRevenue + r.grossRevenue,
      commissionAmount: acc.commissionAmount + r.commissionAmount,
      netOrganizerPayout: acc.netOrganizerPayout + r.netOrganizerPayout,
      onlineOrdersCount: acc.onlineOrdersCount + r.onlineOrdersCount,
      onlineSeats: acc.onlineSeats + r.onlineSeats,
      onlineBaseSubtotal: acc.onlineBaseSubtotal + r.onlineBaseSubtotal,
      onlineVatCore6: acc.onlineVatCore6 + r.onlineVatCore6,
      onlineDuties3: acc.onlineDuties3 + r.onlineDuties3,
      onlineTaxAmount: acc.onlineTaxAmount + r.onlineTaxAmount,
      onlineGrossRevenue: acc.onlineGrossRevenue + r.onlineGrossRevenue,
    }),
    {
      sessionsCount: 0,
      bookedSeats: 0,
      totalSeats: 0,
      baseSubtotal: 0,
      vatCore6: 0,
      duties3: 0,
      taxAmount: 0,
      grossRevenue: 0,
      commissionAmount: 0,
      netOrganizerPayout: 0,
      onlineOrdersCount: 0,
      onlineSeats: 0,
      onlineBaseSubtotal: 0,
      onlineVatCore6: 0,
      onlineDuties3: 0,
      onlineTaxAmount: 0,
      onlineGrossRevenue: 0,
    },
  );

  return {
    daysWindow: safeDays,
    generatedAtIso: new Date().toISOString(),
    summary: {
      totalSeatsCapacity,
      totalBookedSeats,
      totalAvailableSeats: Math.max(0, totalSeatsCapacity - totalBookedSeats),
      overallOccupancyPct:
        totalSeatsCapacity > 0
          ? Number(((totalBookedSeats / totalSeatsCapacity) * 100).toFixed(1))
          : 0,
      totalOnlineRevenue,
      totalPrebookedRevenue,
      totalCombinedRevenue: totalCombinedSeatsRevenue,
      totalOrdersCount: store.tickets.length,
      totalTransactionsSucceeded: totalSucceeded,
      totalTransactionsFailed: totalFailed,
      paymentSuccessRatePct,
    },
    dailySales,
    occupancyByPerformance,
    occupancyBySession,
    tierOccupancy: (['vip', 'standard', 'balcony'] as SeatTier[]).map((tier) => ({
      tier,
      tierLabel: tierTotals[tier].tierLabel,
      totalSeats: tierTotals[tier].totalSeats,
      bookedSeats: tierTotals[tier].bookedSeats,
      occupancyPct:
        tierTotals[tier].totalSeats > 0
          ? Number(((tierTotals[tier].bookedSeats / tierTotals[tier].totalSeats) * 100).toFixed(1))
          : 0,
      revenue: tierTotals[tier].revenue,
    })),
    recentOrders: store.tickets.slice(0, 8).map((t) => ({
      ticketNumber: t.ticketNumber,
      performanceTitle: t.performanceTitle,
      dateLabel: t.dateLabel,
      timeLabel: t.timeLabel,
      seatsCount: t.seats.length,
      totalAmount: t.totalAmount,
      buyerName: t.buyerName,
      createdAtIso: t.createdAtIso,
    })),
    monthlyCategoryBreakdown: {
      categories,
      bySessionMonth,
      byPurchaseMonth,
      categoryTotalsCombined,
      categoryTotalsOnline,
    },
    revenueBreakdown: {
      defaultCommissionRatePct: DEFAULT_COMMISSION_RATE_PCT,
      vatRatePct: 9,
      rows: revenueBreakdownRows,
      totals: revenueTotals,
    },
  };
}

interface OtpChallenge {
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  sentCountWindow: number;
  windowStartedAt: number;
  buyer: {
    fullName: string;
    phone: string;
    nationalId: string;
    email: string;
  };
}

interface DynamicPinChallenge {
  pinHash: string;
  salt: string;
  expiresAt: number;
  cardLast4: string;
}

const otpStore = new Map<string, OtpChallenge>();
const dynamicPinStore = new Map<string, DynamicPinChallenge>();

function normalizeDigits(value: unknown): string {
  if (typeof value !== 'string') return '';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return value
    .trim()
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}

function hashSecret(value: string, salt: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${salt}:${value}`)
    .digest('hex');
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface VerificationPayload {
  phone: string;
  fullName: string;
  nationalId: string;
  email: string;
  exp: number;
}

function signVerificationToken(payload: VerificationPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): VerificationPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as VerificationPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectIranianBank(cardNumber: string): string {
  const prefix = cardNumber.slice(0, 6);
  const banks: Record<string, string> = {
    '603799': 'بانک ملی ایران',
    '610433': 'بانک ملت',
    '621986': 'بانک سامان',
    '502229': 'بانک پاسارگاد',
    '603769': 'بانک صادرات',
    '589210': 'بانک سپه',
    '627412': 'بانک اقتصاد نوین',
    '622106': 'بانک پارسیان',
    '627353': 'بانک تجارت',
    '603770': 'بانک کشاورزی',
    '639599': 'بانک قوامین',
    '502908': 'بانک توسعه تعاون',
    '628023': 'بانک مسکن',
    '636214': 'بانک آینده',
  };
  return banks[prefix] ?? 'شبکه شتاب بانکی';
}

function sessionKey(performanceId: string, sessionId: string): string {
  return `${performanceId}::${sessionId}`;
}

function getBookedSeatsForSession(performanceId: string, sessionId: string): string[] {
  const perf = getAllPerformances().find((p) => p.id === performanceId);
  const initial = perf && sessionId === perf.sessions[0]?.id ? perf.initialBookedSeats : perf?.initialBookedSeats.slice(0, 10) ?? [];
  const dynamic = store.bookedSeatsBySession[sessionKey(performanceId, sessionId)] ?? [];
  return Array.from(new Set([...initial, ...dynamic]));
}

async function sendKavenegarSms(receptor: string, message: string): Promise<boolean> {
  const apiKey = process.env.KAVENEGAR_API_KEY;
  if (!apiKey) return false;
  try {
    const params = new URLSearchParams({
      receptor,
      message,
    });
    const res = await fetch(
      `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      },
    );
    return res.ok;
  } catch (err) {
    console.error('SMS provider request failed:', err);
    return false;
  }
}

async function startServer() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  app.use(
    '/uploads/events',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR, {
      maxAge: '365d',
      immutable: true,
      index: false,
      dotfiles: 'ignore',
    }),
  );

  app.post(
    '/api/uploads/banner',
    express.json({ limit: '8mb' }),
    (req, res) => {
      const token = extractBearerToken(req);
      const isAuthed = verifyAdminToken(token) || Boolean(verifyOrganizerToken(token));
      if (!isAuthed) {
        res.status(401).json({ error: 'برای آپلود تصویر ابتدا وارد پنل مدیریت یا برگزارکننده شوید.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
      const rawFilename = typeof body.filename === 'string' ? body.filename : '';
      const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
      const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
      const rawVenue = typeof body.venue === 'string' ? body.venue.trim() : '';
      const rawHallName = typeof body.hallName === 'string' ? body.hallName.trim() : '';

      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'فرمت تصویر معتبر نیست. فقط JPG، PNG یا WebP مجاز است.' });
        return;
      }

      const declaredMime = match[1];
      const base64Body = match[2].replace(/\s+/g, '');
      const buf = Buffer.from(base64Body, 'base64');
      const MAX_BYTES = 5 * 1024 * 1024;
      if (buf.length === 0 || buf.length > MAX_BYTES) {
        res.status(400).json({ error: 'حجم تصویر باید بین ۱ بایت تا ۵ مگابایت باشد.' });
        return;
      }

      const ext = detectImageExtension(buf, declaredMime);
      if (!ext) {
        res.status(400).json({ error: 'محتوای فایل با فرمت تصویر اعلام‌شده مطابقت ندارد.' });
        return;
      }

      const baseName = rawFilename.replace(/\.[^.]+$/, '');
      const slug = buildSafeBannerSlug(rawTitle || baseName);
      const rand = crypto.randomBytes(3).toString('hex');
      const safeFileName = `${slug}-${Date.now()}-${rand}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'نام فایل نامعتبر است.' });
        return;
      }

      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(targetPath, buf);
      const url = `/uploads/events/${safeFileName}`;
      const suggestedAlt = buildPerformanceImageAlt({
        title: rawTitle || 'رویداد جدید',
        category: rawCategory || 'رویداد فرهنگی',
        venue: rawVenue || BRAND_NAME,
        hallName: rawHallName || undefined,
        bannerUrl: url,
      });

      res.json({
        success: true,
        url,
        sizeBytes: buf.length,
        mimeType: declaredMime,
        suggestedAlt,
      });
    },
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const getActivePerformancesWithBookings = () =>
    getAllPerformances()
      .filter((p) => p.isActive)
      .map((perf) => {
        const sessionBookings: Record<string, string[]> = {};
        for (const s of perf.sessions) {
          sessionBookings[s.id] = getBookedSeatsForSession(perf.id, s.id);
        }
        return {
          ...perf,
          bookedSeats: sessionBookings[perf.sessions[0]?.id ?? 's1'] ?? [],
          sessionBookings,
        };
      });

  const resolveRequestOrigin = (req: express.Request): string => {
    const envOrigin = process.env.APP_URL?.trim();
    if (envOrigin && /^https?:\/\//i.test(envOrigin)) {
      return envOrigin.replace(/\/+$/, '');
    }
    const rawProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
    const proto = rawProto === 'https' || rawProto === 'http' ? rawProto : req.protocol || 'http';
    const rawHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
    const safeHost = rawHost.replace(/[^a-zA-Z0-9.:-]/g, '');
    return `${proto}://${safeHost}`;
  };

  const escapeHtmlAttr = (val: string): string =>
    val
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  app.get('/robots.txt', (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(resolveRequestOrigin(req)));
  });

  app.get('/sitemap.xml', (req, res) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.send(
      buildSitemapXml(getActivePerformancesWithBookings(), resolveRequestOrigin(req), getAllVenues()),
    );
  });

  app.get('/src/assets/images/:filename', (req, res, next) => {
    const legacyPath = `/src/assets/images/${req.params.filename}`;
    const mapped = resolvePublicImagePath(legacyPath);
    if (mapped !== legacyPath) {
      res.redirect(301, mapped);
      return;
    }
    next();
  });

  app.get('/rss.xml', (req, res) => {
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.send(buildRssXml(getActivePerformancesWithBookings(), resolveRequestOrigin(req)));
  });

  app.get('/feed.json', (req, res) => {
    res.setHeader('Content-Type', 'application/feed+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.json(
      buildJsonFeed11(getActivePerformancesWithBookings(), resolveRequestOrigin(req), getAllVenues()),
    );
  });

  app.get(['/llms.txt', '/.well-known/llms.txt'], (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.send(
      buildLlmsTxt(getActivePerformancesWithBookings(), resolveRequestOrigin(req), getAllVenues()),
    );
  });

  app.get('/llms-full.txt', (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.send(
      buildLlmsFullTxt(
        getActivePerformancesWithBookings(),
        resolveRequestOrigin(req),
        getAllVenues(),
      ),
    );
  });

  app.get(`/${INDEXNOW_KEY}.txt`, (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(INDEXNOW_KEY);
  });

  const indexNowState: {
    lastPingAtIso: string | null;
    lastPingStatus: string;
    lastUrlsCount: number;
  } = {
    lastPingAtIso: null,
    lastPingStatus: 'آماده ارسال خودکار با پروتکل IndexNow',
    lastUrlsCount: 0,
  };

  const submitIndexNowUrls = async (origin: string, urlList: string[]) => {
    if (!/^https?:\/\//i.test(origin) || urlList.length === 0) return;
    let host = '';
    try {
      host = new URL(origin).host;
    } catch {
      return;
    }
    const cleanUrls = urlList.slice(0, 100);
    indexNowState.lastPingAtIso = new Date().toISOString();
    indexNowState.lastUrlsCount = cleanUrls.length;
    if (host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('0.0.0.0')) {
      indexNowState.lastPingStatus = 'آماده و صف‌بندی‌شده (محیط محلی)';
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          host,
          key: INDEXNOW_KEY,
          keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
          urlList: cleanUrls,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      indexNowState.lastPingStatus = resp.ok ? `ارسال موفق (HTTP ${resp.status})` : `ثبت‌شده (HTTP ${resp.status})`;
    } catch {
      indexNowState.lastPingStatus = 'ثبت‌شده برای ارسال در انتشار عمومی';
    }
  };

  app.post('/api/seo/indexnow', async (req, res) => {
    const origin = resolveRequestOrigin(req);
    const active = getActivePerformancesWithBookings();
    const venues = getAllVenues();
    const urls = [
      `${origin}/`,
      ...active.map((p) => buildEventCanonicalUrl(origin, p.id)),
      ...venues.map((v) => buildVenueCanonicalUrl(origin, v.id)),
    ];
    await submitIndexNowUrls(origin, urls);
    res.json({ success: true, ...indexNowState, submittedCount: urls.length });
  });

  app.get('/api/seo/audit', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(
      evaluateSeoAioGeoAudit(
        getActivePerformancesWithBookings(),
        resolveRequestOrigin(req),
        indexNowState,
        getAllVenues(),
      ),
    );
  });

  app.get('/api/seo/catalog.json', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(
      buildCatalogFeedJson(
        getActivePerformancesWithBookings(),
        resolveRequestOrigin(req),
        getAllVenues(),
      ),
    );
  });

  app.get('/api/seo/schema.json', (req, res) => {
    const showId = typeof req.query.show === 'string' ? req.query.show.trim() : undefined;
    const venueId = typeof req.query.venue === 'string' ? req.query.venue.trim() : undefined;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(
      buildFullJsonLdGraph(
        getActivePerformancesWithBookings(),
        resolveRequestOrigin(req),
        showId,
        venueId,
        getAllVenues(),
      ),
    );
  });

  app.get('/api/seo/events/:id.json', (req, res) => {
    const origin = resolveRequestOrigin(req);
    const active = getActivePerformancesWithBookings();
    const venues = getAllVenues();
    const perf = active.find((p) => p.id === req.params.id);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      '@context': 'https://schema.org',
      ...buildPerformanceEventSchema(perf, origin, perf.sessionBookings, venues),
    });
  });

  app.get('/api/seo/venues/:id.json', (req, res) => {
    const origin = resolveRequestOrigin(req);
    const venues = getAllVenues();
    const venue = venues.find((v) => v.id === req.params.id);
    if (!venue) {
      res.status(404).json({ error: 'سالن مورد نظر یافت نشد.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.json({
      '@context': 'https://schema.org',
      ...buildVenuePlaceSchema(venue, origin),
    });
  });

  app.get('/api/venues', (_req, res) => {
    res.json({ venues: getAllVenues() });
  });

  app.get('/api/performances', (_req, res) => {
    res.json({ performances: getActivePerformancesWithBookings() });
  });

  app.get('/api/performances/:id/seats', (req, res) => {
    const performanceId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : 's1';
    const perf = getAllPerformances().find((p) => p.id === performanceId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    const validSession = perf.sessions.find((s) => s.id === sessionId);
    if (!validSession) {
      res.status(400).json({ error: 'سانس انتخابی نامعتبر است.' });
      return;
    }
    res.json({ bookedSeats: getBookedSeatsForSession(performanceId, sessionId) });
  });

  app.post('/api/otp/send', async (req, res) => {
    const body = req.body ?? {};
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const phone = normalizeDigits(body.phone);
    const nationalId = normalizeDigits(body.nationalId);
    const email = typeof body.email === 'string' ? body.email.trim() : '';

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'نام و نام خانوادگی باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (!/^09[0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'شماره موبایل معتبر ۱۱ رقمی با شروع ۰۹ وارد کنید.' });
      return;
    }
    if (!/^[0-9]{10}$/.test(nationalId)) {
      res.status(400).json({ error: 'کد ملی باید دقیقاً ۱۰ رقم باشد.' });
      return;
    }
    if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      res.status(400).json({ error: 'نشانی ایمیل واردشده معتبر نیست.' });
      return;
    }

    const now = Date.now();
    const existingChallenge = otpStore.get(phone);
    if (existingChallenge) {
      if (now - existingChallenge.lastSentAt < 20_000) {
        const waitSec = Math.ceil((20_000 - (now - existingChallenge.lastSentAt)) / 1000);
        res.status(429).json({
          error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد کد ثبت‌نام صبر کنید.`,
        });
        return;
      }
      if (now - existingChallenge.windowStartedAt < 15 * 60_000 && existingChallenge.sentCountWindow >= 6) {
        res.status(429).json({
          error: 'تعداد درخواست کد ثبت‌نام بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
        });
        return;
      }
    }

    const code = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashSecret(code, salt);

    const windowReset = !existingChallenge || now - existingChallenge.windowStartedAt >= 15 * 60_000;
    otpStore.set(phone, {
      codeHash,
      salt,
      expiresAt: now + 180_000,
      attempts: 0,
      lastSentAt: now,
      sentCountWindow: windowReset ? 1 : existingChallenge.sentCountWindow + 1,
      windowStartedAt: windowReset ? now : existingChallenge.windowStartedAt,
      buyer: {
        fullName,
        phone,
        nationalId,
        email: email || `${phone}@guest.talarhonar.ir`,
      },
    });

    const smsBody = `تالار هنر پارس: کد تایید ثبت‌نام و خرید بلیط شما: ${code} (اعتبار ۳ دقیقه)`;
    const sentExternally = await sendKavenegarSms(phone, smsBody);

    res.json({
      success: true,
      expiresInSeconds: 180,
      deliveryMode: sentExternally ? 'sms_gateway' : 'sandbox_preview',
      previewSms: sentExternally
        ? undefined
        : {
            id: `sms-${now}`,
            sender: '9830007480',
            recipient: phone,
            body: smsBody,
            code,
            receivedAt: new Date(now).toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
    });
  });

  app.post('/api/otp/verify', (req, res) => {
    const body = req.body ?? {};
    const phone = normalizeDigits(body.phone);
    const code = normalizeDigits(body.code);

    if (!/^09[0-9]{9}$/.test(phone) || !/^[0-9]{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد ۶ رقمی تایید معتبر نیست.' });
      return;
    }

    const challenge = otpStore.get(phone);
    if (!challenge) {
      res.status(400).json({ error: 'کد تاییدی برای این شماره ارسال نشده است. دوباره درخواست دهید.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      otpStore.delete(phone);
      res.status(400).json({ error: 'مهلت کد تایید به پایان رسیده است. کد جدید دریافت کنید.' });
      return;
    }
    if (challenge.attempts >= 5) {
      otpStore.delete(phone);
      res.status(429).json({ error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز بود. کد جدید درخواست دهید.' });
      return;
    }

    challenge.attempts += 1;
    const candidateHash = hashSecret(code, challenge.salt);
    if (!safeHexEqual(candidateHash, challenge.codeHash)) {
      res.status(401).json({
        error: `کد تایید نادرست است (${5 - challenge.attempts} تلاش باقی‌مانده).`,
      });
      return;
    }

    otpStore.delete(phone);
    store.profiles[challenge.buyer.phone] = {
      ...challenge.buyer,
      updatedAtIso: new Date().toISOString(),
    };
    saveStore(store);

    const verificationToken = signVerificationToken({
      phone: challenge.buyer.phone,
      fullName: challenge.buyer.fullName,
      nationalId: challenge.buyer.nationalId,
      email: challenge.buyer.email,
      exp: Date.now() + 20 * 60_000,
    });

    res.json({
      verified: true,
      verificationToken,
      buyer: challenge.buyer,
    });
  });

  app.post('/api/payment/dynamic-pin', async (req, res) => {
    const body = req.body ?? {};
    const token = typeof body.verificationToken === 'string' ? body.verificationToken : '';
    const cardNumber = normalizeDigits(body.cardNumber).replace(/\s|-/g, '');
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست ثبت‌نام منقضی شده است.' });
      return;
    }
    if (!/^[0-9]{16}$/.test(cardNumber)) {
      res.status(400).json({ error: 'ابتدا شماره کارت ۱۶ رقمی معتبر وارد کنید.' });
      return;
    }

    const pin = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashSecret(pin, salt);
    const now = Date.now();
    dynamicPinStore.set(verified.phone, {
      pinHash,
      salt,
      expiresAt: now + 120_000,
      cardLast4: cardNumber.slice(-4),
    });

    const bankName = detectIranianBank(cardNumber);
    const smsBody = `${bankName}: رمز پویا جهت پرداخت اینترنتی تالار هنر پارس: ${pin} (کارت *${cardNumber.slice(-4)})`;
    const sentExternally = await sendKavenegarSms(verified.phone, smsBody);

    res.json({
      success: true,
      bankName,
      previewSms: sentExternally
        ? undefined
        : {
            id: `pin-${now}`,
            sender: 'SHAPARAK',
            recipient: verified.phone,
            body: smsBody,
            code: pin,
            receivedAt: new Date(now).toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
    });
  });

  app.post('/api/promo/validate', (req, res) => {
    const body = req.body ?? {};
    const rawCode = typeof body.code === 'string' ? body.code : '';
    const performanceId = typeof body.performanceId === 'string' ? body.performanceId.trim() : '';
    const seatsRaw: unknown[] = Array.isArray(body.seats) ? body.seats : [];
    const vipLoungeEnabled = body.vipLoungeEnabled === true;
    const perf = getAllPerformances().find((p) => p.id === performanceId);
    if (!perf) {
      res.status(404).json({ valid: false, error: 'اجرای انتخابی معتبر نیست.' });
      return;
    }
    const seats: string[] = Array.from(
      new Set<string>(
        seatsRaw.filter(
          (s): s is string => typeof s === 'string' && isValidSeatIdForLayout(s, perf.seatLayout),
        ),
      ),
    );

    const seatsSubtotal = seats.reduce((sum, seatId) => {
      const { tier } = getSeatTierFromId(seatId, perf.seatLayout);
      return sum + perf.pricing[tier];
    }, 0);
    const vipLoungeFee = vipLoungeEnabled ? seats.length * VIP_LOUNGE_PRICE_PER_SEAT : 0;
    const grossSubtotal = seatsSubtotal + vipLoungeFee;

    const result = evaluatePromoCode(rawCode, grossSubtotal, seats.length);
    if (!result.valid) {
      res.status(400).json({ valid: false, error: result.error });
      return;
    }

    const taxableSubtotal = Math.max(0, grossSubtotal - result.discountAmount);
    const taxAmount = Math.round(taxableSubtotal * 0.09);
    const totalAmount = taxableSubtotal + taxAmount;

    res.json({
      valid: true,
      promo: {
        code: result.promo.code,
        label: result.promo.label,
        type: result.promo.type,
        value: result.promo.value,
        discountAmount: result.discountAmount,
      },
      grossSubtotal,
      taxableSubtotal,
      taxAmount,
      totalAmount,
    });
  });

  const invitationRateStore = new Map<string, { count: number; windowStart: number }>();

  app.post('/api/invitations/sms', (req, res) => {
    const body = req.body ?? {};
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const rate = invitationRateStore.get(ip);
    if (rate && now - rate.windowStart < 10 * 60_000) {
      if (rate.count >= 10) {
        res.status(429).json({
          error: 'تعداد دعوت‌نامه‌های ارسالی به سقف مجاز رسیده است. لطفاً کمی بعد دوباره تلاش کنید.',
        });
        return;
      }
      rate.count += 1;
    } else {
      invitationRateStore.set(ip, { count: 1, windowStart: now });
    }

    const phone = normalizeDigits(body.phone).replace(/\s|-/g, '');
    if (!/^09[0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'شماره موبایل دوست را به‌صورت صحیح (۰۹xxxxxxxxx) وارد کنید.' });
      return;
    }

    const performanceId = typeof body.performanceId === 'string' ? body.performanceId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const seatsRaw: unknown[] = Array.isArray(body.seats) ? body.seats : [];
    const perf = getAllPerformances().find((p) => p.id === performanceId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای انتخابی معتبر نیست.' });
      return;
    }
    const seats: string[] = Array.from(
      new Set<string>(
        seatsRaw.filter(
          (s): s is string => typeof s === 'string' && isValidSeatIdForLayout(s, perf.seatLayout),
        ),
      ),
    ).slice(0, 6);

    if (seats.length === 0) {
      res.status(400).json({ error: 'ابتدا حداقل یک صندلی برای ارسال دعوت‌نامه انتخاب کنید.' });
      return;
    }
    const session = perf.sessions.find((s) => s.id === sessionId) ?? perf.sessions[0];
    if (!session) {
      res.status(400).json({ error: 'سانس انتخابی معتبر نیست.' });
      return;
    }

    const friendName =
      typeof body.friendName === 'string'
        ? body.friendName.replace(/[\r\n<>]/g, '').trim().slice(0, 40)
        : '';
    const seatLabels = seats.map((s) => formatSeatPersian(s, perf.seatLayout)).join('، ');
    const greeting = friendName ? `${friendName} عزیز، ` : '';
    const seatPhrase =
      seats.length > 1
        ? `صندلی‌های ${seatLabels} به‌صورت کنار هم در نظر گرفته شده‌اند.`
        : `صندلی ${seatLabels} در نظر گرفته شده است.`;
    const inviteSmsBody = `${greeting}برای اجرای «${perf.title}» (${session.dateLabel} ساعت ${toPersianDigits(session.timeLabel)} - ${perf.venue}) ${seatPhrase} برای هماهنگی و مشاهده صندلی‌ها از لینک دعوت تالار هنر پارس استفاده کنید.`;

    const maskedPhone = `${phone.slice(0, 4)}***${phone.slice(-4)}`;
    const nowTime = new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tehran',
    });

    res.json({
      success: true,
      maskedPhone,
      friendName,
      sentAt: nowTime,
      previewSms: {
        id: `sms-invite-${Date.now()}-${crypto.randomInt(100, 999)}`,
        sender: 'تالار هنر پارس',
        recipient: phone,
        body: inviteSmsBody,
        code: '',
        receivedAt: nowTime,
      },
    });
  });

  app.post('/api/payment/process', (req, res) => {
    const body = req.body ?? {};
    const verificationToken = typeof body.verificationToken === 'string' ? body.verificationToken : '';
    const verified = verifyToken(verificationToken);
    if (!verified) {
      res.status(401).json({ error: 'ثبت‌نام تایید نشده یا منقضی شده است.' });
      return;
    }

    const performanceId = typeof body.performanceId === 'string' ? body.performanceId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const seatsRaw: unknown[] = Array.isArray(body.seats) ? body.seats : [];

    const perf = getAllPerformances().find((p) => p.id === performanceId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای انتخابی معتبر نیست.' });
      return;
    }
    const seats: string[] = Array.from(
      new Set<string>(
        seatsRaw.filter(
          (s): s is string => typeof s === 'string' && isValidSeatIdForLayout(s, perf.seatLayout),
        ),
      ),
    );
    if (!perf.isActive) {
      res.status(409).json({ error: 'فروش بلیط این اجرا در حال حاضر متوقف شده است.' });
      return;
    }
    const session = perf.sessions.find((s) => s.id === sessionId);
    if (!session) {
      res.status(400).json({ error: 'سانس انتخابی معتبر نیست.' });
      return;
    }
    if (seats.length === 0 || seats.length > 6) {
      res.status(400).json({ error: 'تعداد صندلی‌های انتخابی باید بین ۱ تا ۶ عدد باشد.' });
      return;
    }

    const cardNumber = normalizeDigits(body.cardNumber).replace(/\s|-/g, '');
    const cvv2 = normalizeDigits(body.cvv2);
    const expMonth = normalizeDigits(body.expMonth);
    const expYear = normalizeDigits(body.expYear);
    const dynamicPin = normalizeDigits(body.dynamicPin);

    if (!/^[0-9]{16}$/.test(cardNumber)) {
      res.status(400).json({ error: 'شماره کارت باید ۱۶ رقم باشد.' });
      return;
    }
    if (!/^[0-9]{3,4}$/.test(cvv2)) {
      res.status(400).json({ error: 'کد CVV2 باید ۳ یا ۴ رقم باشد.' });
      return;
    }
    const monthNum = Number(expMonth);
    if (!/^[0-9]{2}$/.test(expMonth) || monthNum < 1 || monthNum > 12 || !/^[0-9]{2}$/.test(expYear)) {
      res.status(400).json({ error: 'تاریخ انقضای کارت نامعتبر است.' });
      return;
    }
    if (!/^[0-9]{5,8}$/.test(dynamicPin)) {
      res.status(400).json({ error: 'رمز پویا را به‌درستی وارد کنید.' });
      return;
    }

    const seatDetails = seats.map((seatId) => {
      const { tier, tierLabel } = getSeatTierFromId(seatId, perf.seatLayout);
      const price = perf.pricing[tier];
      return {
        id: seatId,
        label: formatSeatPersian(seatId, perf.seatLayout),
        tierLabel,
        price,
      };
    });

    const vipLoungeEnabled = body.vipLoungeEnabled === true;
    const seatsSubtotal = seatDetails.reduce((sum, item) => sum + item.price, 0);
    const vipLoungeFee = vipLoungeEnabled ? seats.length * VIP_LOUNGE_PRICE_PER_SEAT : 0;
    const grossSubtotal = seatsSubtotal + vipLoungeFee;

    const rawPromoCode = typeof body.promoCode === 'string' ? body.promoCode : '';
    const normalizedPromo = normalizePromoCode(rawPromoCode);
    let appliedDiscount: TicketRecord['discount'] | undefined;
    let discountAmount = 0;

    if (normalizedPromo) {
      const evalRes = evaluatePromoCode(normalizedPromo, grossSubtotal, seats.length);
      if (!evalRes.valid) {
        res.status(400).json({ error: evalRes.error });
        return;
      }
      discountAmount = evalRes.discountAmount;
      appliedDiscount = {
        code: evalRes.promo.code,
        label: evalRes.promo.label,
        type: evalRes.promo.type,
        value: evalRes.promo.value,
        discountAmount,
      };
    }

    const subtotal = Math.max(0, grossSubtotal - discountAmount);
    const taxAmount = Math.round(subtotal * 0.09);
    const totalAmount = subtotal + taxAmount;
    const bankName = detectIranianBank(cardNumber);
    const cardMasked = `${cardNumber.slice(0, 4)}-****-****-${cardNumber.slice(-4)}`;

    const logFailedTx = (reason: string) => {
      const failTracking = `SHP-${crypto.randomInt(10000000, 99999999)}`;
      recordTransaction({
        id: `tx_${Date.now()}_${crypto.randomInt(1000, 9999)}`,
        trackingCode: failTracking,
        performanceId: perf.id,
        performanceTitle: perf.title,
        amount: totalAmount,
        subtotal,
        taxAmount,
        cardMasked,
        bankName,
        buyerPhone: verified.phone,
        seatsCount: seats.length,
        status: 'failed',
        failureReason: reason,
        createdAtIso: new Date().toISOString(),
      });
    };

    const pinChallenge = dynamicPinStore.get(verified.phone);
    if (pinChallenge) {
      if (Date.now() > pinChallenge.expiresAt) {
        dynamicPinStore.delete(verified.phone);
        logFailedTx('انقضای مهلت رمز دوم پویا');
        res.status(400).json({ error: 'رمز پویا منقضی شده است. مجدداً درخواست رمز پویا دهید.' });
        return;
      }
      if (pinChallenge.cardLast4 !== cardNumber.slice(-4)) {
        logFailedTx('عدم تطابق رمز پویا با شماره کارت');
        res.status(400).json({ error: 'رمز پویا متعلق به شماره کارت فعلی نیست.' });
        return;
      }
      const pinHash = hashSecret(dynamicPin, pinChallenge.salt);
      if (!safeHexEqual(pinHash, pinChallenge.pinHash)) {
        logFailedTx('رمز دوم پویا اشتباه');
        res.status(401).json({ error: 'رمز دوم پویا اشتباه است.' });
        return;
      }
      dynamicPinStore.delete(verified.phone);
    }

    const currentBooked = getBookedSeatsForSession(performanceId, sessionId);
    const conflictSeats = seats.filter((s) => currentBooked.includes(s));
    if (conflictSeats.length > 0) {
      logFailedTx('تکمیل ظرفیت صندلی انتخاب‌شده');
      res.status(409).json({
        error: `متاسفانه صندلی ${formatSeatPersian(conflictSeats[0], perf.seatLayout)} هم‌اکنون توسط خریدار دیگری رزرو شده است.`,
        conflictSeats,
      });
      return;
    }

    const ticketNumeric = crypto.randomInt(100000, 999999);
    const trackingNumeric = crypto.randomInt(10000000, 99999999);
    const ticketNumber = `TKT-1405-${ticketNumeric}`;
    const trackingCode = `SHP-${trackingNumeric}`;
    const nowIso = new Date().toISOString();

    const record: TicketRecord = {
      id: `tkt_${Date.now()}_${ticketNumeric}`,
      ticketNumber,
      trackingCode,
      performanceId: perf.id,
      performanceTitle: perf.title,
      venue: perf.venue,
      hallName: perf.hallName,
      sessionId: session.id,
      dateLabel: session.dateLabel,
      timeLabel: session.timeLabel,
      seats,
      seatDetails,
      subtotal,
      taxAmount,
      totalAmount,
      ...(appliedDiscount
        ? {
            originalSubtotal: grossSubtotal,
            discount: appliedDiscount,
          }
        : {}),
      ...(vipLoungeEnabled
        ? {
            vipLounge: {
              enabled: true,
              label: VIP_LOUNGE_LABEL,
              pricePerSeat: VIP_LOUNGE_PRICE_PER_SEAT,
              quantity: seats.length,
              totalFee: vipLoungeFee,
            },
          }
        : {}),
      buyerName: verified.fullName,
      buyerPhone: verified.phone,
      buyerEmail: verified.email,
      cardMasked,
      bankName,
      status: 'confirmed',
      createdAtIso: nowIso,
    };

    const key = sessionKey(performanceId, sessionId);
    const prevList = store.bookedSeatsBySession[key] ?? [];
    store.bookedSeatsBySession[key] = Array.from(new Set([...prevList, ...seats]));
    store.tickets.unshift(record);
    store.transactions.unshift({
      id: `tx_${Date.now()}_${ticketNumeric}`,
      trackingCode,
      ticketNumber,
      performanceId: perf.id,
      performanceTitle: perf.title,
      amount: totalAmount,
      subtotal,
      taxAmount,
      cardMasked,
      bankName,
      buyerPhone: verified.phone,
      seatsCount: seats.length,
      status: 'succeeded',
      createdAtIso: nowIso,
    });
    if (store.transactions.length > 1000) {
      store.transactions = store.transactions.slice(0, 1000);
    }
    saveStore(store);

    res.json({
      success: true,
      ticket: record,
    });
  });

  app.get('/api/tickets/lookup', (req, res) => {
    const ticketNumber =
      typeof req.query.ticketNumber === 'string'
        ? req.query.ticketNumber.trim().toUpperCase()
        : '';
    const phone = normalizeDigits(req.query.phone);

    if (!ticketNumber || !/^09[0-9]{9}$/.test(phone)) {
      res.status(400).json({
        error: 'برای استعلام امن، هر دو فیلد شماره بلیط و شماره موبایل خریدار الزامی است.',
      });
      return;
    }

    const found = store.tickets.find(
      (t) => t.ticketNumber.toUpperCase() === ticketNumber && t.buyerPhone === phone,
    );
    if (!found) {
      res.status(404).json({
        error: 'بلیطی با این شماره بلیط و شماره موبایل یافت نشد.',
      });
      return;
    }
    res.json({ ticket: found });
  });

  app.post('/api/profile/otp/send', async (req, res) => {
    const body = req.body ?? {};
    const phone = normalizeDigits(body.phone);
    if (!/^09[0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'شماره موبایل معتبر ۱۱ رقمی با شروع ۰۹ وارد کنید.' });
      return;
    }

    const now = Date.now();
    const existingChallenge = otpStore.get(phone);
    if (existingChallenge) {
      if (now - existingChallenge.lastSentAt < 20_000) {
        const waitSec = Math.ceil((20_000 - (now - existingChallenge.lastSentAt)) / 1000);
        res.status(429).json({
          error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد کد ثبت‌نام صبر کنید.`,
        });
        return;
      }
      if (now - existingChallenge.windowStartedAt < 15 * 60_000 && existingChallenge.sentCountWindow >= 6) {
        res.status(429).json({
          error: 'تعداد درخواست کد ثبت‌نام بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
        });
        return;
      }
    }

    const existingProfile = getBuyerProfileFromStore(phone);
    const code = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashSecret(code, salt);
    const windowReset = !existingChallenge || now - existingChallenge.windowStartedAt >= 15 * 60_000;

    otpStore.set(phone, {
      codeHash,
      salt,
      expiresAt: now + 180_000,
      attempts: 0,
      lastSentAt: now,
      sentCountWindow: windowReset ? 1 : existingChallenge.sentCountWindow + 1,
      windowStartedAt: windowReset ? now : existingChallenge.windowStartedAt,
      buyer: {
        fullName: existingProfile.fullName,
        phone,
        nationalId: existingProfile.nationalId,
        email: existingProfile.email,
      },
    });

    const smsBody = `تالار هنر پارس: کد ورود به پروفایل خریدار و سوابق تراکنش: ${code} (اعتبار ۳ دقیقه)`;
    const sentExternally = await sendKavenegarSms(phone, smsBody);

    res.json({
      success: true,
      expiresInSeconds: 180,
      deliveryMode: sentExternally ? 'sms_gateway' : 'sandbox_preview',
      previewSms: sentExternally
        ? undefined
        : {
            id: `sms-profile-${now}`,
            sender: '9830007480',
            recipient: phone,
            body: smsBody,
            code,
            receivedAt: new Date(now).toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
    });
  });

  app.post('/api/profile/otp/verify', (req, res) => {
    const body = req.body ?? {};
    const phone = normalizeDigits(body.phone);
    const code = normalizeDigits(body.code);

    if (!/^09[0-9]{9}$/.test(phone) || !/^[0-9]{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد ۶ رقمی معتبر نیست.' });
      return;
    }

    const challenge = otpStore.get(phone);
    if (!challenge) {
      res.status(400).json({ error: 'کد تاییدی برای این شماره ارسال نشده است.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      otpStore.delete(phone);
      res.status(400).json({ error: 'مهلت کد تایید به پایان رسیده است.' });
      return;
    }
    if (challenge.attempts >= 5) {
      otpStore.delete(phone);
      res.status(429).json({ error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز بود.' });
      return;
    }

    challenge.attempts += 1;
    const candidateHash = hashSecret(code, challenge.salt);
    if (!safeHexEqual(candidateHash, challenge.codeHash)) {
      res.status(401).json({
        error: `کد تایید نادرست است (${5 - challenge.attempts} تلاش باقی‌مانده).`,
      });
      return;
    }

    otpStore.delete(phone);
    const profile = getBuyerProfileFromStore(phone, challenge.buyer);
    const verificationToken = signVerificationToken({
      phone: profile.phone,
      fullName: profile.fullName,
      nationalId: profile.nationalId,
      email: profile.email,
      exp: Date.now() + 60 * 60_000,
    });

    res.json({
      verified: true,
      verificationToken,
      profile,
    });
  });

  app.get('/api/profile/overview', (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً ثبت‌نام کنید.' });
      return;
    }

    const profile = getBuyerProfileFromStore(verified.phone, verified);
    const tickets = store.tickets.filter((t) => t.buyerPhone === verified.phone);
    const transactions = getBuyerTransactions(verified.phone);

    res.json({
      profile,
      tickets,
      transactions,
    });
  });

  app.put('/api/profile/update', (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری منقضی شده است.' });
      return;
    }

    const body = req.body ?? {};
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const nationalId = normalizeDigits(body.nationalId);
    const email = typeof body.email === 'string' ? body.email.trim() : '';

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'نام و نام خانوادگی باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (nationalId && !/^[0-9]{10}$/.test(nationalId)) {
      res.status(400).json({ error: 'کد ملی باید دقیقاً ۱۰ رقم باشد.' });
      return;
    }
    if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      res.status(400).json({ error: 'نشانی ایمیل واردشده معتبر نیست.' });
      return;
    }

    const updatedProfile: StoredBuyerProfile = {
      fullName,
      phone: verified.phone,
      nationalId,
      email: email || `${verified.phone}@guest.talarhonar.ir`,
      updatedAtIso: new Date().toISOString(),
    };

    store.profiles[verified.phone] = updatedProfile;
    saveStore(store);

    const refreshedToken = signVerificationToken({
      phone: updatedProfile.phone,
      fullName: updatedProfile.fullName,
      nationalId: updatedProfile.nationalId,
      email: updatedProfile.email,
      exp: Date.now() + 60 * 60_000,
    });

    res.json({
      success: true,
      profile: updatedProfile,
      verificationToken: refreshedToken,
    });
  });

  const ALLOWED_REMINDER_HOURS = new Set([1, 2, 3, 6, 12, 24]);

  function sanitizeHttpsLink(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:') return undefined;
      return u.toString().slice(0, 500);
    } catch {
      return undefined;
    }
  }

  app.get('/api/profile/reminders', (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً ثبت‌نام کنید.' });
      return;
    }
    const reminders = store.reminders
      .filter((r) => r.buyerPhone === verified.phone)
      .sort((a, b) => new Date(b.updatedAtIso).getTime() - new Date(a.updatedAtIso).getTime());
    res.json({ reminders });
  });

  app.post('/api/profile/reminders', (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً ثبت‌نام کنید.' });
      return;
    }

    const body = req.body ?? {};
    const ticketNumber =
      typeof body.ticketNumber === 'string' ? body.ticketNumber.trim().toUpperCase() : '';
    const hoursBefore = Number(body.hoursBefore);
    const smsEnabled = typeof body.smsEnabled === 'boolean' ? body.smsEnabled : true;
    const hasCalendarEventId = typeof body.googleCalendarEventId === 'string';
    const clearCalendar = body.clearCalendar === true;

    if (!ticketNumber) {
      res.status(400).json({ error: 'شماره بلیط الزامی است.' });
      return;
    }
    if (!ALLOWED_REMINDER_HOURS.has(hoursBefore)) {
      res.status(400).json({ error: 'زمان یادآوری انتخاب‌شده معتبر نیست.' });
      return;
    }

    const ticket = store.tickets.find(
      (t) => t.ticketNumber.toUpperCase() === ticketNumber && t.buyerPhone === verified.phone,
    );
    if (!ticket) {
      res.status(404).json({ error: 'بلیط مورد نظر در حساب شما یافت نشد.' });
      return;
    }

    const schedule = resolveTicketSchedule(ticket, getAllPerformances());
    const showStartIso = schedule?.startIso ?? new Date(Date.now() + 24 * 60 * 60_000).toISOString();
    const scheduledForIso = new Date(
      new Date(showStartIso).getTime() - hoursBefore * 60 * 60_000,
    ).toISOString();
    const nowIso = new Date().toISOString();

    const existing = store.reminders.find(
      (r) => r.ticketNumber.toUpperCase() === ticketNumber && r.buyerPhone === verified.phone,
    );

    if (existing) {
      existing.hoursBefore = hoursBefore;
      existing.showStartIso = showStartIso;
      existing.scheduledForIso = scheduledForIso;
      existing.smsEnabled = smsEnabled;
      existing.smsStatus = smsEnabled ? 'scheduled' : 'cancelled';
      if (clearCalendar) {
        delete existing.googleCalendarEventId;
        delete existing.googleCalendarHtmlLink;
      } else if (hasCalendarEventId) {
        const cleanEventId = body.googleCalendarEventId.trim().slice(0, 200);
        if (cleanEventId) {
          existing.googleCalendarEventId = cleanEventId;
          const cleanLink = sanitizeHttpsLink(body.googleCalendarHtmlLink);
          if (cleanLink) existing.googleCalendarHtmlLink = cleanLink;
        }
      }
      existing.updatedAtIso = nowIso;
      saveStore(store);
      res.json({ success: true, reminder: existing });
      return;
    }

    const newReminder: ReminderRecord = {
      id: `rem_${Date.now()}_${crypto.randomInt(1000, 9999)}`,
      ticketNumber: ticket.ticketNumber,
      performanceId: ticket.performanceId,
      performanceTitle: ticket.performanceTitle,
      venue: ticket.venue,
      sessionId: ticket.sessionId,
      dateLabel: ticket.dateLabel,
      timeLabel: ticket.timeLabel,
      showStartIso,
      hoursBefore,
      scheduledForIso,
      buyerPhone: verified.phone,
      smsEnabled,
      smsStatus: smsEnabled ? 'scheduled' : 'cancelled',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    if (!clearCalendar && hasCalendarEventId) {
      const cleanEventId = body.googleCalendarEventId.trim().slice(0, 200);
      if (cleanEventId) {
        newReminder.googleCalendarEventId = cleanEventId;
        const cleanLink = sanitizeHttpsLink(body.googleCalendarHtmlLink);
        if (cleanLink) newReminder.googleCalendarHtmlLink = cleanLink;
      }
    }

    store.reminders.unshift(newReminder);
    saveStore(store);
    res.json({ success: true, reminder: newReminder });
  });

  app.post('/api/profile/reminders/:id/send-test', async (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً ثبت‌نام کنید.' });
      return;
    }

    const reminderId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const reminder = store.reminders.find(
      (r) => r.id === reminderId && r.buyerPhone === verified.phone,
    );
    if (!reminder) {
      res.status(404).json({ error: 'یادآوری مورد نظر یافت نشد.' });
      return;
    }

    const now = Date.now();
    const lastSentMs = reminder.lastSmsSentAtIso ? new Date(reminder.lastSmsSentAtIso).getTime() : 0;
    if (lastSentMs && now - lastSentMs < 20_000) {
      const waitSec = Math.ceil((20_000 - (now - lastSentMs)) / 1000);
      res.status(429).json({
        error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد اعلان آزمایشی صبر کنید.`,
      });
      return;
    }

    const ticket = store.tickets.find(
      (t) => t.ticketNumber === reminder.ticketNumber && t.buyerPhone === verified.phone,
    );
    const ticketPerf = ticket
      ? getAllPerformances().find((p) => p.id === ticket.performanceId)
      : undefined;
    const seatsLabel = ticket
      ? ticket.seats.map((s) => formatSeatPersian(s, ticketPerf?.seatLayout)).join('، ')
      : '';
    const smsBody =
      `تالار هنر پارس | یادآوری اجرا: «${reminder.performanceTitle}» ` +
      `(${toPersianDigits(reminder.hoursBefore)} ساعت پیش از شروع) · ` +
      `${reminder.venue} · ${reminder.dateLabel} ساعت ${toPersianDigits(reminder.timeLabel)}` +
      (seatsLabel ? ` · صندلی: ${seatsLabel}` : '') +
      ` · شماره بلیط: ${reminder.ticketNumber}`;

    const sentExternally = await sendKavenegarSms(verified.phone, smsBody);
    const nowIso = new Date(now).toISOString();
    reminder.lastSmsSentAtIso = nowIso;
    reminder.updatedAtIso = nowIso;
    saveStore(store);

    res.json({
      success: true,
      deliveryMode: sentExternally ? 'sms_gateway' : 'sandbox_preview',
      reminder,
      previewSms: sentExternally
        ? undefined
        : {
            id: `sms-reminder-${now}`,
            sender: '9830007480',
            recipient: verified.phone,
            body: smsBody,
            code: '',
            receivedAt: new Date(now).toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
    });
  });

  app.delete('/api/profile/reminders/:id', (req, res) => {
    const token = extractBearerToken(req);
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }

    const reminderId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const idx = store.reminders.findIndex(
      (r) => r.id === reminderId && r.buyerPhone === verified.phone,
    );
    if (idx === -1) {
      res.status(404).json({ error: 'یادآوری مورد نظر یافت نشد.' });
      return;
    }

    const existing = store.reminders[idx];
    if (existing.googleCalendarEventId) {
      existing.smsEnabled = false;
      existing.smsStatus = 'cancelled';
      existing.updatedAtIso = new Date().toISOString();
      saveStore(store);
      res.json({ success: true, reminder: existing, deleted: false });
      return;
    }

    store.reminders.splice(idx, 1);
    saveStore(store);
    res.json({ success: true, deleted: true });
  });

  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = getEnvAdminPasscode();
    if (envPasscode) {
      res.json({ configured: true, mode: 'env' });
      return;
    }
    if (store.adminAuth) {
      res.json({ configured: true, mode: 'claimed' });
      return;
    }
    res.json({ configured: false, mode: 'unclaimed' });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (getEnvAdminPasscode() || store.adminAuth) {
      res.status(409).json({
        error: 'رمز مدیریت قبلاً تنظیم شده است. از فرم ورود استفاده کنید.',
      });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'رمز عبور مدیریت باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashAdminPassword(password, salt);
    store.adminAuth = {
      salt,
      hash,
      claimedAtIso: new Date().toISOString(),
    };
    saveStore(store);
    res.json({
      success: true,
      token: signAdminToken(),
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const record = adminLoginAttempts.get(ip);
    if (record && now - record.windowStart < 10 * 60_000 && record.count >= 8) {
      res.status(429).json({
        error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. دقایقی دیگر تلاش کنید.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envPasscode = getEnvAdminPasscode();
    let ok = false;

    if (envPasscode) {
      const a = crypto.createHash('sha256').update(password).digest();
      const b = crypto.createHash('sha256').update(envPasscode).digest();
      ok = crypto.timingSafeEqual(a, b);
    } else if (store.adminAuth) {
      const candidateHash = hashAdminPassword(password, store.adminAuth.salt);
      ok = safeHexEqual(candidateHash, store.adminAuth.hash);
    } else {
      res.status(409).json({
        error: 'هنوز رمز مدیریتی تعریف نشده است. ابتدا رمز مدیر را تنظیم کنید.',
      });
      return;
    }

    if (!ok) {
      const reset = !record || now - record.windowStart >= 10 * 60_000;
      adminLoginAttempts.set(ip, {
        count: reset ? 1 : record.count + 1,
        windowStart: reset ? now : record.windowStart,
      });
      res.status(401).json({ error: 'رمز عبور مدیریت نادرست است.' });
      return;
    }

    adminLoginAttempts.delete(ip);
    res.json({
      success: true,
      token: signAdminToken(),
    });
  });

  app.get('/api/admin/analytics', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز. لطفاً وارد پنل مدیریت شوید.' });
      return;
    }
    const rawDays = Number(req.query.days);
    const daysWindow = rawDays === 7 || rawDays === 30 ? rawDays : 14;
    res.json(computeAdminAnalytics(daysWindow));
  });

  app.get('/api/admin/management', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز. لطفاً وارد پنل مدیریت شوید.' });
      return;
    }
    res.json(computeAdminManagement());
  });

  app.patch('/api/admin/performances/:id/toggle', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const perf = getAllPerformances().find((p) => p.id === perfId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !perf.isActive;
    store.performanceOverrides[perfId] = {
      ...store.performanceOverrides[perfId],
      isActive: nextActive,
    };
    saveStore(store);
    res.json({ success: true, isActive: nextActive, ...computeAdminManagement() });
  });

  app.post('/api/admin/performances', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const venueId = typeof body.venueId === 'string' ? body.venueId.trim() : '';
    const matchedVenue = venueId
      ? getAllVenues().find((v) => v.id === venueId)
      : undefined;
    const venue =
      (typeof body.venue === 'string' ? body.venue.trim() : '') || matchedVenue?.name || '';
    const hallName =
      (typeof body.hallName === 'string' ? body.hallName.trim() : '') ||
      matchedVenue?.halls?.[0] ||
      '';
    const directorOrMaestro =
      typeof body.directorOrMaestro === 'string' ? body.directorOrMaestro.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const dateLabel = typeof body.dateLabel === 'string' ? body.dateLabel.trim() : '';
    const timeLabel = typeof body.timeLabel === 'string' ? body.timeLabel.trim() : '';
    const durationMinutesRaw = Number(body.durationMinutes);
    const durationMinutes =
      Number.isFinite(durationMinutesRaw) && durationMinutesRaw >= 30 && durationMinutesRaw <= 300
        ? Math.round(durationMinutesRaw)
        : 95;

    const vip = Math.round(Number(body.vipPrice));
    const standard = Math.round(Number(body.standardPrice));
    const balcony = Math.round(Number(body.balconyPrice));

    if (title.length < 3 || title.length > 120) {
      res.status(400).json({ error: 'عنوان اجرا باید بین ۳ تا ۱۲۰ کاراکتر باشد.' });
      return;
    }
    if (venue.length < 2 || venue.length > 80) {
      res.status(400).json({ error: 'نام تالار یا سالن برگزاری را مشخص کنید.' });
      return;
    }
    if (
      !Number.isFinite(vip) || vip < 50000 || vip > 50_000_000 ||
      !Number.isFinite(standard) || standard < 50000 || standard > 50_000_000 ||
      !Number.isFinite(balcony) || balcony < 50000 || balcony > 50_000_000
    ) {
      res.status(400).json({ error: 'مبالغ قیمت صندلی‌ها باید عددی معتبر (حداقل ۵۰٬۰۰۰ تومان) باشند.' });
      return;
    }

    const seatLayout = normalizeSeatLayout(
      body.seatLayout && typeof body.seatLayout === 'object'
        ? (body.seatLayout as Partial<SeatLayoutConfig>)
        : matchedVenue?.seatLayout,
    );
    const layoutMetrics = getSeatLayoutMetrics(seatLayout);
    const sessions = sanitizeSessionsInput(
      body.sessions,
      dateLabel || 'جمعه ۲ بهمن ۱۴۰۵',
      timeLabel || '21:00',
      durationMinutes,
      layoutMetrics.totalSeats,
    );
    const firstSession = sessions[0];
    const resolvedCategory = category || 'کنسرت موسیقی';
    const resolvedHallName = hallName || `سالن اصلی ${venue}`;
    const matchedBanner = resolveSubjectBanner(title, resolvedCategory);
    const bannerUrl =
      isAllowedBannerUrl(body.bannerUrl)
        ? body.bannerUrl.trim()
        : matchedBanner.url;
    const rawBannerAlt = typeof body.bannerAlt === 'string' ? body.bannerAlt.trim() : '';
    const bannerAlt = rawBannerAlt
      ? rawBannerAlt.slice(0, 220)
      : buildPerformanceImageAlt({
          title,
          category: resolvedCategory,
          venue,
          hallName: resolvedHallName,
          bannerUrl,
        });

    const newPerf: Performance = {
      id: `show-${Date.now()}-${crypto.randomInt(100, 999)}`,
      title,
      subtitle: subtitle || `${resolvedCategory} در ${venue}`,
      category: resolvedCategory,
      venue,
      hallName: resolvedHallName,
      dateLabel: firstSession.dateLabel,
      timeLabel: firstSession.timeLabel,
      duration: `${toPersianDigits(durationMinutes)} دقیقه`,
      directorOrMaestro: directorOrMaestro || 'مدیریت مرکزی تالار هنر پارس',
      description:
        description ||
        `فروش رسمی بلیط ${title} در ${venue} (${resolvedHallName}) با انتخاب آنی صندلی و صدور بلیط رسمی.`,
      bannerUrl,
      bannerAlt,
      isFeatured: true,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : true,
      pricing: { vip, standard, balcony },
      seatLayout,
      sessions,
      initialBookedSeats: [],
      organizerName: 'مدیریت مرکزی تالار',
    };

    store.customPerformances.unshift(newPerf);
    saveStore(store);

    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [`${origin}/`, buildEventCanonicalUrl(origin, newPerf.id)]);

    res.json({ success: true, performance: newPerf, ...computeAdminManagement() });
  });

  app.put('/api/admin/performances/:id', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const perf = getAllPerformances().find((p) => p.id === perfId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextOverride: PerformanceOverride = {
      ...store.performanceOverrides[perfId],
    };

    if (typeof body.title === 'string' && body.title.trim().length >= 3) {
      nextOverride.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.subtitle === 'string') {
      nextOverride.subtitle = body.subtitle.trim().slice(0, 140);
    }
    if (typeof body.category === 'string' && body.category.trim()) {
      nextOverride.category = body.category.trim().slice(0, 60);
    }
    if (typeof body.venue === 'string' && body.venue.trim().length >= 2) {
      nextOverride.venue = body.venue.trim().slice(0, 80);
    }
    if (typeof body.hallName === 'string' && body.hallName.trim()) {
      nextOverride.hallName = body.hallName.trim().slice(0, 80);
    }
    if (typeof body.directorOrMaestro === 'string' && body.directorOrMaestro.trim()) {
      nextOverride.directorOrMaestro = body.directorOrMaestro.trim().slice(0, 100);
    }
    if (typeof body.description === 'string' && body.description.trim()) {
      nextOverride.description = body.description.trim().slice(0, 600);
    }
    if (isAllowedBannerUrl(body.bannerUrl)) {
      nextOverride.bannerUrl = body.bannerUrl.trim();
    }
    if (typeof body.bannerAlt === 'string' && body.bannerAlt.trim()) {
      nextOverride.bannerAlt = body.bannerAlt.trim().slice(0, 220);
    }
    if (typeof body.isActive === 'boolean') {
      nextOverride.isActive = body.isActive;
    }
    if (body.seatLayout && typeof body.seatLayout === 'object') {
      nextOverride.seatLayout = normalizeSeatLayout(body.seatLayout as Partial<SeatLayoutConfig>);
    }

    const pricingRaw =
      body.pricing && typeof body.pricing === 'object'
        ? (body.pricing as Record<string, unknown>)
        : {
            vip: body.vipPrice ?? perf.pricing.vip,
            standard: body.standardPrice ?? perf.pricing.standard,
            balcony: body.balconyPrice ?? perf.pricing.balcony,
          };
    const vip = Math.round(Number(pricingRaw.vip));
    const standard = Math.round(Number(pricingRaw.standard));
    const balcony = Math.round(Number(pricingRaw.balcony));
    if (
      Number.isFinite(vip) && vip >= 50000 && vip <= 50_000_000 &&
      Number.isFinite(standard) && standard >= 50000 && standard <= 50_000_000 &&
      Number.isFinite(balcony) && balcony >= 50000 && balcony <= 50_000_000
    ) {
      nextOverride.pricing = { vip, standard, balcony };
    }

    const resolvedLayout = nextOverride.seatLayout ?? perf.seatLayout;
    const metrics = getSeatLayoutMetrics(resolvedLayout);
    const durMinRaw = Number(body.durationMinutes);
    const durationMinutes =
      Number.isFinite(durMinRaw) && durMinRaw >= 30 && durMinRaw <= 300
        ? Math.round(durMinRaw)
        : perf.sessions[0]?.durationMinutes ?? 95;
    if (Number.isFinite(durMinRaw) && durMinRaw >= 30 && durMinRaw <= 300) {
      nextOverride.duration = `${toPersianDigits(durationMinutes)} دقیقه`;
    }

    if (Array.isArray(body.sessions) && body.sessions.length > 0) {
      const nextSessions = sanitizeSessionsInput(
        body.sessions,
        typeof body.dateLabel === 'string' && body.dateLabel.trim() ? body.dateLabel.trim() : perf.dateLabel,
        typeof body.timeLabel === 'string' && body.timeLabel.trim() ? body.timeLabel.trim() : perf.timeLabel,
        durationMinutes,
        metrics.totalSeats,
      );
      nextOverride.sessions = nextSessions;
      nextOverride.dateLabel = nextSessions[0].dateLabel;
      nextOverride.timeLabel = nextSessions[0].timeLabel;
    }

    store.performanceOverrides[perfId] = nextOverride;
    saveStore(store);

    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [`${origin}/`, buildEventCanonicalUrl(origin, perfId)]);

    res.json({ success: true, ...computeAdminManagement() });
  });

  app.delete('/api/admin/performances/:id', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const exists = getAllPerformances().some((p) => p.id === perfId);
    if (!exists) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    store.customPerformances = store.customPerformances.filter((p) => p.id !== perfId);
    if (INITIAL_PERFORMANCES.some((p) => p.id === perfId) && !store.deletedPerformanceIds.includes(perfId)) {
      store.deletedPerformanceIds.push(perfId);
    }
    delete store.performanceOverrides[perfId];
    saveStore(store);
    res.json({ success: true, ...computeAdminManagement() });
  });

  app.post('/api/admin/demo/clear', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const ids = INITIAL_PERFORMANCES.map((p) => p.id);
    store.deletedPerformanceIds = Array.from(new Set([...store.deletedPerformanceIds, ...ids]));
    saveStore(store);
    res.json({ success: true, ...computeAdminManagement() });
  });

  app.post('/api/admin/demo/restore', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const seededSet = new Set(INITIAL_PERFORMANCES.map((p) => p.id));
    store.deletedPerformanceIds = store.deletedPerformanceIds.filter((id) => !seededSet.has(id));
    saveStore(store);
    res.json({ success: true, ...computeAdminManagement() });
  });

  app.post('/api/admin/venues', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const built = buildValidatedVenue((req.body ?? {}) as Record<string, unknown>);
    if (!built.venue) {
      res.status(400).json({ error: built.error ?? 'اطلاعات سالن نامعتبر است.' });
      return;
    }
    store.customVenues.unshift(built.venue);
    saveStore(store);
    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [buildVenueCanonicalUrl(origin, built.venue.id)]);
    res.json({ success: true, venue: built.venue, ...computeAdminManagement() });
  });

  app.put('/api/admin/venues/:id', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const venueId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const existing = getAllVenues().find((v) => v.id === venueId);
    if (!existing) {
      res.status(404).json({ error: 'سالن مورد نظر یافت نشد.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const built = buildValidatedVenue(body, existing);
    if (!built.venue) {
      res.status(400).json({ error: built.error ?? 'اطلاعات سالن نامعتبر است.' });
      return;
    }
    const customIdx = store.customVenues.findIndex((v) => v.id === venueId);
    if (customIdx >= 0) {
      store.customVenues[customIdx] = built.venue;
    } else {
      store.venueOverrides[venueId] = built.venue;
    }

    if (body.applyLayoutToShows === true) {
      for (const perf of getAllPerformances()) {
        if (perf.venue === existing.name || perf.venue === built.venue.name) {
          store.performanceOverrides[perf.id] = {
            ...store.performanceOverrides[perf.id],
            venue: built.venue.name,
            seatLayout: built.venue.seatLayout,
          };
        }
      }
    }
    saveStore(store);
    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [buildVenueCanonicalUrl(origin, venueId)]);
    res.json({ success: true, venue: built.venue, ...computeAdminManagement() });
  });

  app.delete('/api/admin/venues/:id', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const venueId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const exists = getAllVenues().some((v) => v.id === venueId);
    if (!exists) {
      res.status(404).json({ error: 'سالن مورد نظر یافت نشد.' });
      return;
    }
    store.customVenues = store.customVenues.filter((v) => v.id !== venueId);
    if (DEFAULT_SEEDED_VENUES.some((v) => v.id === venueId) && !store.deletedVenueIds.includes(venueId)) {
      store.deletedVenueIds.push(venueId);
    }
    delete store.venueOverrides[venueId];
    saveStore(store);
    res.json({ success: true, ...computeAdminManagement() });
  });

  app.patch('/api/admin/organizers/:id/verify', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const orgId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const org = store.organizers.find((o) => o.id === orgId);
    if (!org) {
      res.status(404).json({ error: 'برگزارکننده مورد نظر یافت نشد.' });
      return;
    }
    org.verified = typeof req.body?.verified === 'boolean' ? req.body.verified : !org.verified;
    saveStore(store);
    res.json({ success: true, verified: org.verified, ...computeAdminManagement() });
  });

  // ── Concert Organizer Portal Routes ─────────────────────────────────────────
  app.post('/api/organizer/register', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const rec = organizerAuthAttempts.get(ip);
    if (rec && now - rec.windowStart < 10 * 60_000 && rec.count >= 12) {
      res.status(429).json({ error: 'تعداد درخواست‌ها بیش از حد مجاز است. دقایقی دیگر تلاش کنید.' });
      return;
    }

    const body = req.body ?? {};
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const organizationName =
      typeof body.organizationName === 'string' ? body.organizationName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = normalizeDigits(body.phone);
    const password = typeof body.password === 'string' ? body.password : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'نام و نام خانوادگی نماینده باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (organizationName.length < 2 || organizationName.length > 100) {
      res.status(400).json({ error: 'نام موسسه یا گروه برگزارکننده باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (!email || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'نشانی ایمیل معتبر وارد کنید.' });
      return;
    }
    if (!/^09[0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'شماره موبایل ۱۱ رقمی معتبر با شروع ۰۹ وارد کنید.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    if (store.organizers.some((o) => o.email === email)) {
      res.status(409).json({ error: 'این ایمیل قبلاً به‌عنوان برگزارکننده ثبت شده است.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashAdminPassword(password, salt);
    const newOrg: StoredOrganizer = {
      id: `org_${Date.now()}_${crypto.randomInt(1000, 9999)}`,
      fullName,
      organizationName,
      email,
      phone,
      verified: store.organizers.length === 0,
      salt,
      passwordHash,
      createdAtIso: new Date(now).toISOString(),
    };
    store.organizers.push(newOrg);
    saveStore(store);

    const reset = !rec || now - rec.windowStart >= 10 * 60_000;
    organizerAuthAttempts.set(ip, {
      count: reset ? 1 : rec.count + 1,
      windowStart: reset ? now : rec.windowStart,
    });

    res.json({
      success: true,
      token: signOrganizerToken(newOrg.id),
      organizer: toPublicOrganizer(newOrg),
    });
  });

  app.post('/api/organizer/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const rec = organizerAuthAttempts.get(ip);
    if (rec && now - rec.windowStart < 10 * 60_000 && rec.count >= 10) {
      res.status(429).json({ error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const org = store.organizers.find((o) => o.email === email);

    let ok = false;
    if (org) {
      const candidateHash = hashAdminPassword(password, org.salt);
      ok = safeHexEqual(candidateHash, org.passwordHash);
    }

    if (!ok || !org) {
      const reset = !rec || now - rec.windowStart >= 10 * 60_000;
      organizerAuthAttempts.set(ip, {
        count: reset ? 1 : rec.count + 1,
        windowStart: reset ? now : rec.windowStart,
      });
      res.status(401).json({ error: 'ایمیل یا رمز عبور برگزارکننده نادرست است.' });
      return;
    }

    organizerAuthAttempts.delete(ip);
    res.json({
      success: true,
      token: signOrganizerToken(org.id),
      organizer: toPublicOrganizer(org),
    });
  });

  app.get('/api/organizer/overview', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز. لطفاً وارد داشبورد برگزارکننده شوید.' });
      return;
    }
    res.json(computeOrganizerOverview(org));
  });

  app.post('/api/organizer/performances/:id/claim', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const perf = getAllPerformances().find((p) => p.id === perfId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    if (perf.organizerId && perf.organizerId !== org.id) {
      res.status(409).json({ error: 'این اجرا قبلاً به برگزارکننده دیگری واگذار شده است.' });
      return;
    }
    store.performanceOverrides[perfId] = {
      ...store.performanceOverrides[perfId],
      organizerId: org.id,
      organizerName: org.organizationName,
    };
    saveStore(store);
    res.json({ success: true, overview: computeOrganizerOverview(org) });
  });

  app.post('/api/organizer/performances', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const venueId = typeof body.venueId === 'string' ? body.venueId.trim() : '';
    const matchedVenue = venueId ? getAllVenues().find((v) => v.id === venueId) : undefined;
    const venue = (typeof body.venue === 'string' ? body.venue.trim() : '') || matchedVenue?.name || '';
    const hallName =
      (typeof body.hallName === 'string' ? body.hallName.trim() : '') ||
      matchedVenue?.halls?.[0] ||
      '';
    const directorOrMaestro =
      typeof body.directorOrMaestro === 'string' ? body.directorOrMaestro.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const dateLabel = typeof body.dateLabel === 'string' ? body.dateLabel.trim() : '';
    const timeLabel = typeof body.timeLabel === 'string' ? body.timeLabel.trim() : '';
    const durationMinutesRaw = Number(body.durationMinutes);
    const durationMinutes =
      Number.isFinite(durationMinutesRaw) && durationMinutesRaw >= 30 && durationMinutesRaw <= 300
        ? Math.round(durationMinutesRaw)
        : 95;
    const matchedBanner = resolveSubjectBanner(title, category);
    const bannerUrl =
      isAllowedBannerUrl(body.bannerUrl)
        ? body.bannerUrl.trim()
        : matchedBanner.url;
    const rawBannerAlt = typeof body.bannerAlt === 'string' ? body.bannerAlt.trim() : '';
    const resolvedCategory = category || 'کنسرت زنده';
    const resolvedHallName = hallName || `سالن اصلی ${venue}`;
    const bannerAlt = rawBannerAlt
      ? rawBannerAlt.slice(0, 220)
      : buildPerformanceImageAlt({
          title,
          category: resolvedCategory,
          venue,
          hallName: resolvedHallName,
          bannerUrl,
        });

    const vip = Math.round(Number(body.vipPrice));
    const standard = Math.round(Number(body.standardPrice));
    const balcony = Math.round(Number(body.balconyPrice));

    if (title.length < 3 || title.length > 120) {
      res.status(400).json({ error: 'عنوان اجرا باید بین ۳ تا ۱۲۰ کاراکتر باشد.' });
      return;
    }
    if (venue.length < 2 || venue.length > 80) {
      res.status(400).json({ error: 'نام تالار یا مکان برگزاری را وارد کنید.' });
      return;
    }
    if (
      !Number.isFinite(vip) || vip < 50000 || vip > 50_000_000 ||
      !Number.isFinite(standard) || standard < 50000 || standard > 50_000_000 ||
      !Number.isFinite(balcony) || balcony < 50000 || balcony > 50_000_000
    ) {
      res.status(400).json({ error: 'مبالغ قیمت صندلی‌ها باید عددی معتبر (حداقل ۵۰٬۰۰۰ تومان) باشند.' });
      return;
    }

    const id = `orgshow-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const seatLayout = normalizeSeatLayout(
      body.seatLayout && typeof body.seatLayout === 'object'
        ? (body.seatLayout as Partial<SeatLayoutConfig>)
        : matchedVenue?.seatLayout,
    );
    const layoutMetrics = getSeatLayoutMetrics(seatLayout);
    const sessions = sanitizeSessionsInput(
      body.sessions,
      dateLabel || 'جمعه ۲ بهمن ۱۴۰۵',
      timeLabel || '21:00',
      durationMinutes,
      layoutMetrics.totalSeats,
    );
    const firstSession = sessions[0];

    const newPerf: Performance = {
      id,
      title,
      subtitle: subtitle || `اجرای اختصاصی ${org.organizationName}`,
      category: resolvedCategory,
      venue,
      hallName: resolvedHallName,
      dateLabel: firstSession.dateLabel,
      timeLabel: firstSession.timeLabel,
      duration: `${toPersianDigits(durationMinutes)} دقیقه`,
      directorOrMaestro: directorOrMaestro || `برگزارکننده: ${org.organizationName}`,
      description:
        description ||
        `رویداد رسمی برگزارشده توسط ${org.organizationName} با امکان انتخاب صندلی و صدور بلیط آنلاین.`,
      bannerUrl,
      bannerAlt,
      isFeatured: true,
      isActive: true,
      pricing: { vip, standard, balcony },
      seatLayout,
      sessions,
      initialBookedSeats: [],
      organizerId: org.id,
      organizerName: org.organizationName,
    };

    store.customPerformances.unshift(newPerf);
    saveStore(store);

    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [
      `${origin}/`,
      buildEventCanonicalUrl(origin, newPerf.id),
    ]);

    res.json({
      success: true,
      performance: newPerf,
      overview: computeOrganizerOverview(org),
    });
  });

  app.put('/api/organizer/performances/:id', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const perf = getAllPerformances().find((p) => p.id === perfId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    if (perf.organizerId !== org.id) {
      res.status(403).json({ error: 'شما مجوز ویرایش این اجرا را ندارید.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextOverride: PerformanceOverride = {
      ...store.performanceOverrides[perfId],
      organizerId: org.id,
      organizerName: org.organizationName,
    };

    if (typeof body.title === 'string' && body.title.trim().length >= 3) {
      nextOverride.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.subtitle === 'string') {
      nextOverride.subtitle = body.subtitle.trim().slice(0, 140);
    }
    if (typeof body.category === 'string' && body.category.trim()) {
      nextOverride.category = body.category.trim().slice(0, 60);
    }
    if (typeof body.venue === 'string' && body.venue.trim().length >= 2) {
      nextOverride.venue = body.venue.trim().slice(0, 80);
    }
    if (typeof body.hallName === 'string' && body.hallName.trim()) {
      nextOverride.hallName = body.hallName.trim().slice(0, 80);
    }
    if (typeof body.directorOrMaestro === 'string' && body.directorOrMaestro.trim()) {
      nextOverride.directorOrMaestro = body.directorOrMaestro.trim().slice(0, 100);
    }
    if (typeof body.description === 'string' && body.description.trim()) {
      nextOverride.description = body.description.trim().slice(0, 600);
    }
    if (isAllowedBannerUrl(body.bannerUrl)) {
      nextOverride.bannerUrl = body.bannerUrl.trim();
    }
    if (typeof body.bannerAlt === 'string' && body.bannerAlt.trim()) {
      nextOverride.bannerAlt = body.bannerAlt.trim().slice(0, 220);
    }
    if (typeof body.isActive === 'boolean') {
      nextOverride.isActive = body.isActive;
    }

    const pricingSrc =
      body.pricing && typeof body.pricing === 'object'
        ? (body.pricing as Record<string, unknown>)
        : body.vipPrice !== undefined || body.standardPrice !== undefined || body.balconyPrice !== undefined
          ? { vip: body.vipPrice, standard: body.standardPrice, balcony: body.balconyPrice }
          : null;
    if (pricingSrc) {
      const vip = Math.round(Number(pricingSrc.vip));
      const standard = Math.round(Number(pricingSrc.standard));
      const balcony = Math.round(Number(pricingSrc.balcony));
      if (
        !Number.isFinite(vip) || vip < 50000 || vip > 50_000_000 ||
        !Number.isFinite(standard) || standard < 50000 || standard > 50_000_000 ||
        !Number.isFinite(balcony) || balcony < 50000 || balcony > 50_000_000
      ) {
        res.status(400).json({ error: 'قیمت صندلی‌ها نامعتبر است.' });
        return;
      }
      nextOverride.pricing = { vip, standard, balcony };
    }

    if (body.seatLayout && typeof body.seatLayout === 'object') {
      nextOverride.seatLayout = normalizeSeatLayout(body.seatLayout as Partial<SeatLayoutConfig>);
    }

    const metrics = getSeatLayoutMetrics(nextOverride.seatLayout ?? perf.seatLayout);
    const durRaw = Number(body.durationMinutes);
    const durMin =
      Number.isFinite(durRaw) && durRaw >= 30 && durRaw <= 300
        ? Math.round(durRaw)
        : perf.sessions[0]?.durationMinutes ?? 95;
    if (Number.isFinite(durRaw) && durRaw >= 30 && durRaw <= 300) {
      nextOverride.duration = `${toPersianDigits(durMin)} دقیقه`;
    }
    if (Array.isArray(body.sessions) && body.sessions.length > 0) {
      const nextSessions = sanitizeSessionsInput(
        body.sessions,
        typeof body.dateLabel === 'string' && body.dateLabel.trim() ? body.dateLabel.trim() : perf.dateLabel,
        typeof body.timeLabel === 'string' && body.timeLabel.trim() ? body.timeLabel.trim() : perf.timeLabel,
        durMin,
        metrics.totalSeats,
      );
      nextOverride.sessions = nextSessions;
      nextOverride.dateLabel = nextSessions[0].dateLabel;
      nextOverride.timeLabel = nextSessions[0].timeLabel;
    }

    store.performanceOverrides[perfId] = nextOverride;
    saveStore(store);

    const origin = resolveRequestOrigin(req);
    void submitIndexNowUrls(origin, [
      `${origin}/`,
      buildEventCanonicalUrl(origin, perfId),
    ]);

    res.json({ success: true, overview: computeOrganizerOverview(org) });
  });

  app.delete('/api/organizer/performances/:id', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const perfId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const perf = getAllPerformances().find((p) => p.id === perfId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای مورد نظر یافت نشد.' });
      return;
    }
    if (perf.organizerId !== org.id) {
      res.status(403).json({ error: 'شما مجوز حذف این اجرا را ندارید.' });
      return;
    }
    const isCustom = store.customPerformances.some((p) => p.id === perfId);
    if (isCustom) {
      store.customPerformances = store.customPerformances.filter((p) => p.id !== perfId);
    } else if (!store.deletedPerformanceIds.includes(perfId)) {
      store.deletedPerformanceIds.push(perfId);
    }
    delete store.performanceOverrides[perfId];
    saveStore(store);
    res.json({ success: true, overview: computeOrganizerOverview(org) });
  });

  app.post('/api/organizer/venues', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const built = buildValidatedVenue((req.body ?? {}) as Record<string, unknown>);
    if (!built.venue) {
      res.status(400).json({ error: built.error ?? 'اطلاعات سالن نامعتبر است.' });
      return;
    }
    store.customVenues.unshift(built.venue);
    saveStore(store);
    res.json({ success: true, venue: built.venue, venues: getAllVenues() });
  });

  app.put('/api/organizer/venues/:id', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const venueId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const existing = getAllVenues().find((v) => v.id === venueId);
    if (!existing) {
      res.status(404).json({ error: 'سالن مورد نظر یافت نشد.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const built = buildValidatedVenue(body, existing);
    if (!built.venue) {
      res.status(400).json({ error: built.error ?? 'اطلاعات سالن نامعتبر است.' });
      return;
    }
    const customIdx = store.customVenues.findIndex((v) => v.id === venueId);
    if (customIdx >= 0) {
      store.customVenues[customIdx] = built.venue;
    } else {
      store.venueOverrides[venueId] = built.venue;
    }
    if (body.applyLayoutToShows === true) {
      for (const perf of getAllPerformances()) {
        if (perf.organizerId === org.id && (perf.venue === existing.name || perf.venue === built.venue.name)) {
          store.performanceOverrides[perf.id] = {
            ...store.performanceOverrides[perf.id],
            venue: built.venue.name,
            seatLayout: built.venue.seatLayout,
          };
        }
      }
    }
    saveStore(store);
    res.json({
      success: true,
      venue: built.venue,
      venues: getAllVenues(),
      overview: computeOrganizerOverview(org),
    });
  });

  app.post('/api/organizer/tickets/:ticketNumber/checkin', (req, res) => {
    const org = verifyOrganizerToken(extractBearerToken(req));
    if (!org) {
      res.status(401).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    const ticketNumber =
      typeof req.params.ticketNumber === 'string'
        ? req.params.ticketNumber.trim().toUpperCase()
        : '';
    const ticket = store.tickets.find((t) => t.ticketNumber.toUpperCase() === ticketNumber);
    if (!ticket) {
      res.status(404).json({ error: 'بلیط یافت نشد.' });
      return;
    }
    const perf = getAllPerformances().find((p) => p.id === ticket.performanceId);
    if (!perf || perf.organizerId !== org.id) {
      res.status(403).json({ error: 'این بلیط متعلق به اجراهای شما نیست.' });
      return;
    }

    if (store.checkedInTickets[ticket.ticketNumber]) {
      delete store.checkedInTickets[ticket.ticketNumber];
    } else {
      store.checkedInTickets[ticket.ticketNumber] = new Date().toISOString();
    }
    saveStore(store);

    res.json({
      success: true,
      checkedIn: Boolean(store.checkedInTickets[ticket.ticketNumber]),
      overview: computeOrganizerOverview(org),
    });
  });

  const applySeoToHtml = (
    rawHtml: string,
    req: express.Request,
  ): { html: string; statusCode: number } => {
    const origin = resolveRequestOrigin(req);
    const activeList = getActivePerformancesWithBookings();
    const venues = getAllVenues();
    const pathClean = req.path || '/';
    const eventMatch = /^\/events\/([^/?#]+)\/?$/.exec(pathClean);
    const venueMatch = /^\/venues\/([^/?#]+)\/?$/.exec(pathClean);
    const queryShow = typeof req.query.show === 'string' ? req.query.show.trim() : '';
    const showId = eventMatch ? decodeURIComponent(eventMatch[1]) : queryShow;
    const venueId = venueMatch ? decodeURIComponent(venueMatch[1]) : '';

    const focusedPerf = showId ? activeList.find((p) => p.id === showId) : undefined;
    const focusedVenue = venueId ? venues.find((v) => v.id === venueId) : undefined;
    const isSoftNotFound = Boolean((eventMatch && !focusedPerf) || (venueMatch && !focusedVenue));

    const canonicalUrl = focusedVenue
      ? buildVenueCanonicalUrl(origin, focusedVenue.id)
      : focusedPerf
        ? buildEventCanonicalUrl(origin, focusedPerf.id)
        : `${origin}/`;

    const graph = buildFullJsonLdGraph(
      activeList,
      origin,
      focusedPerf?.id,
      focusedVenue?.id,
      venues,
    );
    const safeJsonLd = JSON.stringify(graph).replace(/<\//g, '<\\/');
    const imgAbs = absoluteAssetUrl(origin, focusedPerf?.bannerUrl || DEFAULT_SHARE_IMAGE);
    const imgAlt = focusedVenue
      ? `نمای سالن ${focusedVenue.name} در ${focusedVenue.city} — ${BRAND_NAME}`
      : focusedPerf
        ? buildPerformanceImageAlt(focusedPerf)
        : 'نمای داخلی سالن اصلی کنسرت و تئاتر تالار هنر پارس';

    const replaceOrInsertMeta = (
      doc: string,
      pattern: RegExp,
      tag: string,
    ): string => (pattern.test(doc) ? doc.replace(pattern, tag) : doc.replace('</head>', `    ${tag}\n  </head>`));

    let html = rawHtml;
    html = replaceOrInsertMeta(
      html,
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<link\s+rel="alternate"\s+hreflang="fa-IR"\s+href="[^"]*"\s*\/>/,
      `<link rel="alternate" hreflang="fa-IR" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<link\s+rel="alternate"\s+hreflang="x-default"\s+href="[^"]*"\s*\/>/,
      `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:image" content="${escapeHtmlAttr(imgAbs)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:image:alt" content="${escapeHtmlAttr(imgAlt)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:image" content="${escapeHtmlAttr(imgAbs)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:image:alt" content="${escapeHtmlAttr(imgAlt)}" />`,
    );
    html = replaceOrInsertMeta(
      html,
      /<meta\s+property="og:updated_time"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:updated_time" content="${escapeHtmlAttr(new Date().toISOString())}" />`,
    );
    html = html.replace(
      /<script id="pars-live-jsonld" type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script id="pars-live-jsonld" type="application/ld+json">${safeJsonLd}</script>`,
    );

    if (isSoftNotFound) {
      html = replaceOrInsertMeta(
        html,
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/,
        '<meta name="robots" content="noindex, follow" />',
      );
    }

    if (focusedVenue) {
      const venueTitle = formatSeoTitle(`بلیط ${focusedVenue.name} (${focusedVenue.city})`);
      const venueDesc = trimDescriptionAtWord(`${focusedVenue.summary} آدرس: ${focusedVenue.address}`, 158);
      html = html
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(venueTitle)}</title>`)
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:title" content="${escapeHtmlAttr(venueTitle)}" />`,
        )
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
          `<meta name="description" content="${escapeHtmlAttr(venueDesc)}" />`,
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:description" content="${escapeHtmlAttr(venueDesc)}" />`,
        )
        .replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
          `<meta name="twitter:title" content="${escapeHtmlAttr(venueTitle)}" />`,
        )
        .replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
          `<meta name="twitter:description" content="${escapeHtmlAttr(venueDesc)}" />`,
        );
      html = replaceOrInsertMeta(
        html,
        /<meta\s+name="geo\.placename"\s+content="[^"]*"\s*\/>/,
        `<meta name="geo.placename" content="${escapeHtmlAttr(focusedVenue.city)}" />`,
      );
      html = replaceOrInsertMeta(
        html,
        /<meta\s+name="geo\.position"\s+content="[^"]*"\s*\/>/,
        `<meta name="geo.position" content="${focusedVenue.latitude};${focusedVenue.longitude}" />`,
      );
      html = replaceOrInsertMeta(
        html,
        /<meta\s+name="ICBM"\s+content="[^"]*"\s*\/>/,
        `<meta name="ICBM" content="${focusedVenue.latitude}, ${focusedVenue.longitude}" />`,
      );
    } else if (focusedPerf) {
      const eventTitle = formatSeoTitle(`بلیط ${focusedPerf.title}`);
      const eventDesc = trimDescriptionAtWord(focusedPerf.description, 158);
      const eventVenueMeta = findVenueMeta(focusedPerf.venue, venues);
      html = html
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(eventTitle)}</title>`)
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:title" content="${escapeHtmlAttr(eventTitle)}" />`,
        )
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
          `<meta name="description" content="${escapeHtmlAttr(eventDesc)}" />`,
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:description" content="${escapeHtmlAttr(eventDesc)}" />`,
        )
        .replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
          `<meta name="twitter:title" content="${escapeHtmlAttr(eventTitle)}" />`,
        )
        .replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
          `<meta name="twitter:description" content="${escapeHtmlAttr(eventDesc)}" />`,
        );
      if (eventVenueMeta) {
        html = replaceOrInsertMeta(
          html,
          /<meta\s+name="geo\.placename"\s+content="[^"]*"\s*\/>/,
          `<meta name="geo.placename" content="${escapeHtmlAttr(eventVenueMeta.city)}" />`,
        );
        html = replaceOrInsertMeta(
          html,
          /<meta\s+name="geo\.position"\s+content="[^"]*"\s*\/>/,
          `<meta name="geo.position" content="${eventVenueMeta.latitude};${eventVenueMeta.longitude}" />`,
        );
        html = replaceOrInsertMeta(
          html,
          /<meta\s+name="ICBM"\s+content="[^"]*"\s*\/>/,
          `<meta name="ICBM" content="${eventVenueMeta.latitude}, ${eventVenueMeta.longitude}" />`,
        );
      }
    }

    const ssrSnapshot = buildSsrSemanticSnapshotHtml(
      activeList,
      origin,
      focusedPerf,
      focusedVenue,
      venues,
    );
    html = html.replace('<div id="root"></div>', `<div id="root">${ssrSnapshot}</div>`);
    return { html, statusCode: isSoftNotFound ? 404 : 200 };
  };

  const DASHBOARD_ROUTE_TITLES: Record<string, string> = {
    buyer: 'داشبورد خریدار | تالار هنر پارس',
    organizer: 'داشبورد برگزارکننده | تالار هنر پارس',
    admin: 'داشبورد ادمین | تالار هنر پارس',
  };

  const applyDashboardHtml = (rawHtml: string, role: string): string => {
    const title = DASHBOARD_ROUTE_TITLES[role] ?? 'داشبورد | تالار هنر پارس';
    const robotsRe = /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/;
    const robotsTag = '<meta name="robots" content="noindex, nofollow" />';
    const withTitle = rawHtml.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(title)}</title>`);
    return robotsRe.test(withTitle)
      ? withTitle.replace(robotsRe, robotsTag)
      : withTitle.replace('</head>', `  ${robotsTag}\n</head>`);
  };

  const setSeoDiscoveryHeaders = (
    res: express.Response,
    statusCode = 200,
    isPrivateDashboard = false,
  ) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'X-Robots-Tag',
      isPrivateDashboard
        ? 'noindex, nofollow'
        : statusCode === 404
          ? 'noindex, follow'
          : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    );
    if (!isPrivateDashboard) {
      res.setHeader(
        'Link',
        [
          '</sitemap.xml>; rel="sitemap"; type="application/xml"',
          '</rss.xml>; rel="alternate"; type="application/rss+xml"',
          '</feed.json>; rel="alternate"; type="application/feed+json"',
          '</llms.txt>; rel="alternate"; type="text/plain"',
          '</llms-full.txt>; rel="alternate"; type="text/plain"',
          '</api/seo/catalog.json>; rel="alternate"; type="application/json"',
        ].join(', '),
      );
    }
  };

  app.get(['/buyer', '/organizer', '/admin'], (req, res) => {
    const role = req.path.replace(/^\/+/, '').toLowerCase();
    res.redirect(302, `/dashboard/${role}`);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    const devIndexPath = path.resolve(process.cwd(), 'index.html');
    app.get('/dashboard/:role', async (req, res, next) => {
      try {
        const role = String(req.params.role || '').toLowerCase();
        if (!DASHBOARD_ROUTE_TITLES[role]) {
          res.redirect(302, '/dashboard/buyer');
          return;
        }
        const template = fs.readFileSync(devIndexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        setSeoDiscoveryHeaders(res, 200, true);
        res.status(200).send(applyDashboardHtml(transformed, role));
      } catch (err) {
        next(err);
      }
    });
    app.get(['/', '/events/:id', '/venues/:id'], async (req, res, next) => {
      try {
        const template = fs.readFileSync(devIndexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const { html: enriched, statusCode } = applySeoToHtml(transformed, req);
        setSeoDiscoveryHeaders(res, statusCode);
        res.status(statusCode).send(enriched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('/dashboard/:role', (req, res) => {
      const role = String(req.params.role || '').toLowerCase();
      if (!DASHBOARD_ROUTE_TITLES[role]) {
        res.redirect(302, '/dashboard/buyer');
        return;
      }
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
        setSeoDiscoveryHeaders(res, 200, true);
        res.status(200).send(applyDashboardHtml(rawHtml, role));
      } catch {
        res.sendFile(distIndexPath);
      }
    });
    app.get('*', (req, res) => {
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
        const { html: enriched, statusCode } = applySeoToHtml(rawHtml, req);
        setSeoDiscoveryHeaders(res, statusCode);
        res.status(statusCode).send(enriched);
      } catch {
        res.sendFile(distIndexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Venue Ticketing Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
