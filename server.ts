import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  INITIAL_PERFORMANCES,
  SEATS_PER_ROW,
  formatSeatPersian,
  getRowTier,
  resolveTicketSchedule,
  toPersianDigits,
} from './src/data/performances.ts';
import type {
  AdminAnalyticsData,
  AdminOrganizerRow,
  AdminPerformanceRow,
  BuyerRegistration,
  OrganizerAttendee,
  OrganizerOverviewData,
  OrganizerPerformanceStat,
  OrganizerProfile,
  Performance,
  ReminderRecord,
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
  isActive?: boolean;
  pricing?: {
    vip: number;
    standard: number;
    balcony: number;
  };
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

const ALLOWED_BANNER_PATHS = new Set([
  '/src/assets/images/hero_symphony_concert_1797461400139.jpg',
  '/src/assets/images/banner_persian_traditional_1797461399557.jpg',
  '/src/assets/images/banner_theatrical_drama_1797461400620.jpg',
  '/src/assets/images/banner_piano_recital_1797461400070.jpg',
  '/src/assets/images/venue_grand_hall_1797461400736.jpg',
]);

const organizerAuthAttempts = new Map<string, { count: number; windowStart: number }>();

function maskPhone(phone: string): string {
  if (!phone || phone.length < 7) return '—';
  return `${phone.slice(0, 4)}***${phone.slice(-4)}`;
}

function getAllPerformances(): Performance[] {
  const combined = [...INITIAL_PERFORMANCES, ...store.customPerformances];
  return combined.map((perf) => {
    const ov = store.performanceOverrides[perf.id];
    if (!ov) return perf;
    return {
      ...perf,
      isActive: typeof ov.isActive === 'boolean' ? ov.isActive : perf.isActive,
      pricing: ov.pricing ? { ...ov.pricing } : perf.pricing,
      organizerId: ov.organizerId ?? perf.organizerId,
      organizerName: ov.organizerName ?? perf.organizerName,
    };
  });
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

  const totalSeatsPerSession = 10 * SEATS_PER_ROW;
  const tierCapPerSession: Record<SeatTier, number> = {
    vip: 3 * SEATS_PER_ROW,
    standard: 4 * SEATS_PER_ROW,
    balcony: 3 * SEATS_PER_ROW,
  };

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
    let perfTotal = 0;
    let perfBooked = 0;
    let perfCombinedRevenue = 0;
    const sessionStats: OrganizerPerformanceStat['sessions'] = [];

    for (const session of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, session.id);
      for (const seatId of bookedList) {
        const m = /^R(\d+)-S(\d+)$/.exec(seatId);
        const rowNum = m ? Number(m[1]) : 5;
        const { tier } = getRowTier(rowNum);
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
} {
  const allPerfs = getAllPerformances();
  const totalSeatsPerSession = 10 * SEATS_PER_ROW;
  const orgRevenue = new Map<string, number>();
  const orgPerfCount = new Map<string, number>();

  const performances: AdminPerformanceRow[] = allPerfs.map((perf) => {
    let totalSeats = 0;
    let bookedSeats = 0;
    let revenue = 0;

    for (const s of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, s.id);
      totalSeats += totalSeatsPerSession;
      bookedSeats += bookedList.length;
      for (const seatId of bookedList) {
        const m = /^R(\d+)-S(\d+)$/.exec(seatId);
        const rowNum = m ? Number(m[1]) : 5;
        const { tier } = getRowTier(rowNum);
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

  return { performances, organizers };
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
  const totalSeatsPerSession = 10 * SEATS_PER_ROW; // 140
  const tierCapacityPerSession: Record<SeatTier, number> = {
    vip: 3 * SEATS_PER_ROW, // 42
    standard: 4 * SEATS_PER_ROW, // 56
    balcony: 3 * SEATS_PER_ROW, // 42
  };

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

  for (const perf of getAllPerformances()) {
    let perfTotal = 0;
    let perfBooked = 0;
    let perfRevenue = 0;

    for (const session of perf.sessions) {
      const bookedList = getBookedSeatsForSession(perf.id, session.id);
      const sessionTierBooked: Record<SeatTier, number> = { vip: 0, standard: 0, balcony: 0 };

      for (const seatId of bookedList) {
        const match = /^R(\d+)-S(\d+)$/.exec(seatId);
        const rowNum = match ? Number(match[1]) : 5;
        const { tier } = getRowTier(rowNum);
        const priceWithTax = Math.round(perf.pricing[tier] * 1.09);
        sessionTierBooked[tier] += 1;
        tierTotals[tier].bookedSeats += 1;
        tierTotals[tier].revenue += priceWithTax;
        perfRevenue += priceWithTax;
      }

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
        vipPct: Number(((sessionTierBooked.vip / tierCapacityPerSession.vip) * 100).toFixed(1)),
        standardPct: Number(((sessionTierBooked.standard / tierCapacityPerSession.standard) * 100).toFixed(1)),
        balconyPct: Number(((sessionTierBooked.balcony / tierCapacityPerSession.balcony) * 100).toFixed(1)),
      });
    }

    totalSeatsCapacity += perfTotal;
    totalBookedSeats += perfBooked;
    totalCombinedSeatsRevenue += perfRevenue;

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
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/performances', (_req, res) => {
    const list = getAllPerformances()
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
    res.json({ performances: list });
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
          error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد پیامک صبر کنید.`,
        });
        return;
      }
      if (now - existingChallenge.windowStartedAt < 15 * 60_000 && existingChallenge.sentCountWindow >= 6) {
        res.status(429).json({
          error: 'تعداد درخواست پیامک بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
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

    const smsBody = `تالار هنر پارس: کد تایید دومرحله‌ای (2FA) ثبت‌نام و خرید بلیط شما: ${code} (اعتبار ۳ دقیقه)`;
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
      res.status(401).json({ error: 'نشست تایید پیامکی منقضی شده است.' });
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

  app.post('/api/payment/process', (req, res) => {
    const body = req.body ?? {};
    const verificationToken = typeof body.verificationToken === 'string' ? body.verificationToken : '';
    const verified = verifyToken(verificationToken);
    if (!verified) {
      res.status(401).json({ error: 'احراز هویت دو مرحله‌ای (2FA) تایید نشده یا منقضی شده است.' });
      return;
    }

    const performanceId = typeof body.performanceId === 'string' ? body.performanceId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const seatsRaw = Array.isArray(body.seats) ? body.seats : [];
    const seats: string[] = Array.from(
      new Set(
        seatsRaw.filter((s: unknown): s is string => typeof s === 'string' && /^R([1-9]|10)-S([1-9]|1[0-4])$/.test(s)),
      ),
    );

    const perf = getAllPerformances().find((p) => p.id === performanceId);
    if (!perf) {
      res.status(404).json({ error: 'اجرای انتخابی معتبر نیست.' });
      return;
    }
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
      const rowMatch = /^R(\d+)-S(\d+)$/.exec(seatId);
      const rowNum = rowMatch ? Number(rowMatch[1]) : 5;
      const { tier, tierLabel } = getRowTier(rowNum);
      const price = perf.pricing[tier];
      return {
        id: seatId,
        label: formatSeatPersian(seatId),
        tierLabel,
        price,
      };
    });

    const subtotal = seatDetails.reduce((sum, item) => sum + item.price, 0);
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
        error: `متاسفانه صندلی ${formatSeatPersian(conflictSeats[0])} هم‌اکنون توسط خریدار دیگری رزرو شده است.`,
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
          error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد پیامک صبر کنید.`,
        });
        return;
      }
      if (now - existingChallenge.windowStartedAt < 15 * 60_000 && existingChallenge.sentCountWindow >= 6) {
        res.status(429).json({
          error: 'تعداد درخواست پیامک بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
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
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً تایید پیامکی انجام دهید.' });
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
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً تایید پیامکی انجام دهید.' });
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
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً تایید پیامکی انجام دهید.' });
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
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً مجدداً تایید پیامکی انجام دهید.' });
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
        error: `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد پیامک آزمایشی صبر کنید.`,
      });
      return;
    }

    const ticket = store.tickets.find(
      (t) => t.ticketNumber === reminder.ticketNumber && t.buyerPhone === verified.phone,
    );
    const seatsLabel = ticket ? ticket.seats.map(formatSeatPersian).join('، ') : '';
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

    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const venue = typeof body.venue === 'string' ? body.venue.trim() : '';
    const hallName = typeof body.hallName === 'string' ? body.hallName.trim() : '';
    const directorOrMaestro =
      typeof body.directorOrMaestro === 'string' ? body.directorOrMaestro.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const dateLabel = typeof body.dateLabel === 'string' ? body.dateLabel.trim() : '';
    const timeLabel = typeof body.timeLabel === 'string' ? body.timeLabel.trim() : '';
    const durationMinutesRaw = Number(body.durationMinutes);
    const durationMinutes =
      Number.isFinite(durationMinutesRaw) && durationMinutesRaw >= 30 && durationMinutesRaw <= 300
        ? Math.round(durationMinutesRaw)
        : 90;
    const bannerUrl =
      typeof body.bannerUrl === 'string' && ALLOWED_BANNER_PATHS.has(body.bannerUrl.trim())
        ? body.bannerUrl.trim()
        : '/src/assets/images/hero_symphony_concert_1797461400139.jpg';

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
    if (!dateLabel || !timeLabel) {
      res.status(400).json({ error: 'تاریخ و ساعت سانس اول را وارد کنید.' });
      return;
    }

    const id = `orgshow-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const startDate = new Date(Date.now() + 14 * 24 * 60 * 60_000);
    const parsedTime = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(normalizeDigits(timeLabel));
    if (parsedTime) {
      startDate.setUTCHours(Number(parsedTime[1]) - 3, Number(parsedTime[2]) - 30, 0, 0);
    }

    const newPerf: Performance = {
      id,
      title,
      subtitle: subtitle || `اجرای اختصاصی ${org.organizationName}`,
      category: category || 'کنسرت زنده',
      venue,
      hallName: hallName || `سالن اصلی ${venue}`,
      dateLabel,
      timeLabel,
      duration: `${toPersianDigits(durationMinutes)} دقیقه`,
      directorOrMaestro: directorOrMaestro || `برگزارکننده: ${org.organizationName}`,
      description:
        description ||
        `رویداد رسمی برگزارشده توسط ${org.organizationName} با امکان انتخاب صندلی و صدور بلیط آنلاین.`,
      bannerUrl,
      isFeatured: true,
      isActive: true,
      pricing: { vip, standard, balcony },
      sessions: [
        {
          id: 's1',
          dateLabel,
          timeLabel,
          remainingEstimate: 140,
          startIso: startDate.toISOString(),
          durationMinutes,
        },
      ],
      initialBookedSeats: [],
      organizerId: org.id,
      organizerName: org.organizationName,
    };

    store.customPerformances.unshift(newPerf);
    saveStore(store);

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

    const body = req.body ?? {};
    const nextOverride: PerformanceOverride = {
      ...store.performanceOverrides[perfId],
      organizerId: org.id,
      organizerName: org.organizationName,
    };

    if (typeof body.isActive === 'boolean') {
      nextOverride.isActive = body.isActive;
    }
    if (body.pricing && typeof body.pricing === 'object') {
      const vip = Math.round(Number(body.pricing.vip));
      const standard = Math.round(Number(body.pricing.standard));
      const balcony = Math.round(Number(body.pricing.balcony));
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

    store.performanceOverrides[perfId] = nextOverride;
    saveStore(store);

    res.json({ success: true, overview: computeOrganizerOverview(org) });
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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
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
