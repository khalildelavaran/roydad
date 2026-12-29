export type SeatTier = 'vip' | 'standard' | 'balcony';

export interface PerformanceSession {
  id: string;
  dateLabel: string;
  timeLabel: string;
  remainingEstimate: number;
  startIso?: string;
  durationMinutes?: number;
}

export interface Performance {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  venue: string;
  hallName: string;
  dateLabel: string;
  timeLabel: string;
  duration: string;
  directorOrMaestro: string;
  description: string;
  bannerUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  pricing: {
    vip: number;
    standard: number;
    balcony: number;
  };
  sessions: PerformanceSession[];
  initialBookedSeats: string[];
  bookedSeats?: string[];
  organizerId?: string;
  organizerName?: string;
}

export interface SeatItem {
  id: string;
  row: number;
  rowLabel: string;
  number: number;
  tier: SeatTier;
  tierLabel: string;
  price: number;
}

export interface BuyerRegistration {
  fullName: string;
  phone: string;
  nationalId: string;
  email: string;
}

export interface TicketRecord {
  id: string;
  ticketNumber: string;
  trackingCode: string;
  performanceId: string;
  performanceTitle: string;
  venue: string;
  hallName: string;
  sessionId: string;
  dateLabel: string;
  timeLabel: string;
  seats: string[];
  seatDetails: {
    id: string;
    label: string;
    tierLabel: string;
    price: number;
  }[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  cardMasked: string;
  bankName: string;
  status: 'confirmed';
  createdAtIso: string;
}

export interface SmsPreviewMessage {
  id: string;
  sender: string;
  recipient: string;
  body: string;
  code: string;
  receivedAt: string;
}

export interface TransactionRecord {
  id: string;
  trackingCode: string;
  ticketNumber?: string;
  performanceId: string;
  performanceTitle: string;
  amount: number;
  subtotal: number;
  taxAmount: number;
  cardMasked: string;
  bankName: string;
  buyerPhone: string;
  seatsCount: number;
  status: 'succeeded' | 'failed';
  failureReason?: string;
  createdAtIso: string;
}

export interface BuyerStats {
  totalOrders: number;
  totalSeats: number;
  totalSpent: number;
  succeededTransactions: number;
  failedTransactions: number;
  avgOrderValue: number;
  categoryBreakdown: {
    category: string;
    orders: number;
    seats: number;
    amount: number;
  }[];
}

export interface AdminAnalyticsData {
  daysWindow: number;
  generatedAtIso: string;
  summary: {
    totalSeatsCapacity: number;
    totalBookedSeats: number;
    totalAvailableSeats: number;
    overallOccupancyPct: number;
    totalOnlineRevenue: number;
    totalPrebookedRevenue: number;
    totalCombinedRevenue: number;
    totalOrdersCount: number;
    totalTransactionsSucceeded: number;
    totalTransactionsFailed: number;
    paymentSuccessRatePct: number;
  };
  dailySales: {
    dateKey: string;
    label: string;
    onlineSales: number;
    ordersCount: number;
    seatsSold: number;
  }[];
  occupancyByPerformance: {
    performanceId: string;
    title: string;
    shortTitle: string;
    category: string;
    venue: string;
    totalSeats: number;
    bookedSeats: number;
    availableSeats: number;
    occupancyPct: number;
    revenue: number;
  }[];
  occupancyBySession: {
    id: string;
    performanceId: string;
    performanceTitle: string;
    dateLabel: string;
    timeLabel: string;
    totalSeats: number;
    bookedSeats: number;
    occupancyPct: number;
    vipPct: number;
    standardPct: number;
    balconyPct: number;
  }[];
  tierOccupancy: {
    tier: SeatTier;
    tierLabel: string;
    totalSeats: number;
    bookedSeats: number;
    occupancyPct: number;
    revenue: number;
  }[];
  recentOrders: {
    ticketNumber: string;
    performanceTitle: string;
    dateLabel: string;
    timeLabel: string;
    seatsCount: number;
    totalAmount: number;
    buyerName: string;
    createdAtIso: string;
  }[];
}

export interface ReminderRecord {
  id: string;
  ticketNumber: string;
  performanceId: string;
  performanceTitle: string;
  venue: string;
  sessionId: string;
  dateLabel: string;
  timeLabel: string;
  showStartIso: string;
  hoursBefore: number;
  scheduledForIso: string;
  buyerPhone: string;
  smsEnabled: boolean;
  smsStatus: 'scheduled' | 'sent' | 'cancelled';
  lastSmsSentAtIso?: string;
  googleCalendarEventId?: string;
  googleCalendarHtmlLink?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OrganizerProfile {
  id: string;
  fullName: string;
  organizationName: string;
  email: string;
  phone: string;
  verified: boolean;
  createdAtIso: string;
}

export interface OrganizerAttendee {
  ticketNumber: string;
  performanceId: string;
  performanceTitle: string;
  sessionId: string;
  dateLabel: string;
  timeLabel: string;
  buyerName: string;
  buyerPhoneMasked: string;
  seats: string[];
  seatsCount: number;
  totalAmount: number;
  checkedIn: boolean;
  checkedInAtIso?: string;
  createdAtIso: string;
}

export interface OrganizerPerformanceStat {
  performance: Performance;
  totalSeats: number;
  bookedSeats: number;
  availableSeats: number;
  occupancyPct: number;
  onlineOrdersCount: number;
  onlineRevenue: number;
  combinedRevenue: number;
  checkedInCount: number;
  sessions: {
    id: string;
    dateLabel: string;
    timeLabel: string;
    totalSeats: number;
    bookedSeats: number;
    occupancyPct: number;
  }[];
}

export interface OrganizerOverviewData {
  organizer: OrganizerProfile;
  summary: {
    totalPerformances: number;
    activePerformances: number;
    totalSeatsCapacity: number;
    totalBookedSeats: number;
    overallOccupancyPct: number;
    totalOnlineRevenue: number;
    totalCombinedRevenue: number;
    totalOrdersCount: number;
    checkedInTickets: number;
  };
  performances: OrganizerPerformanceStat[];
  unassignedPerformances: {
    id: string;
    title: string;
    venue: string;
    dateLabel: string;
    category: string;
  }[];
  tierOccupancy: {
    tier: SeatTier;
    tierLabel: string;
    totalSeats: number;
    bookedSeats: number;
    occupancyPct: number;
  }[];
  attendees: OrganizerAttendee[];
}

export interface AdminPerformanceRow {
  id: string;
  title: string;
  category: string;
  venue: string;
  organizerId?: string;
  organizerName: string;
  isActive: boolean;
  sessionsCount: number;
  totalSeats: number;
  bookedSeats: number;
  occupancyPct: number;
  revenue: number;
  pricing: {
    vip: number;
    standard: number;
    balcony: number;
  };
}

export interface AdminOrganizerRow {
  id: string;
  fullName: string;
  organizationName: string;
  email: string;
  phoneMasked: string;
  verified: boolean;
  performancesCount: number;
  totalRevenue: number;
  createdAtIso: string;
}




