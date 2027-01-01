import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  LogOut,
  Printer,
  Search,
  ShieldCheck,
  Smartphone,
  Ticket,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  formatSeatPersian,
  formatToman,
  getRowTier,
  toPersianDigits,
} from '../data/performances.ts';
import {
  fetchUserProfileFromFirestore,
  fetchUserTicketsFromFirestore,
  signInWithGoogle,
  signOutUser,
  updateUserProfileInFirestore,
  type StoredFirestoreTicket,
} from '../firebase.ts';
import type {
  BuyerRegistration,
  BuyerStats,
  Performance,
  ReminderRecord,
  SmsPreviewMessage,
  TicketRecord,
  TransactionRecord,
} from '../types/ticket.ts';
import {
  computeInvoiceBreakdown,
  downloadOfficialInvoice,
  printOfficialInvoice,
} from '../utils/invoiceGenerator.ts';
import { TicketConfirmation } from './TicketConfirmation.tsx';
import { TicketRemindersPanel, type LocalCalendarLink } from './TicketRemindersPanel.tsx';

type ProfileTab = 'info' | 'purchases' | 'transactions';
type TxFilter = 'all' | 'succeeded' | 'failed';

interface BuyerProfileProps {
  firebaseUser: User | null;
  performances: Performance[];
  sessionToken: string;
  sessionBuyer: BuyerRegistration;
  lastIssuedTicket: TicketRecord | null;
  quickFillOtp: string | null;
  onConsumeQuickFillOtp: () => void;
  onSmsPreview: (msg: SmsPreviewMessage) => void;
  onSessionVerified: (buyer: BuyerRegistration, token: string) => void;
  onSignOutSession: () => void;
  onNavigateToPerformances: () => void;
  embedded?: boolean;
}

function formatDateFa(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fa-IR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function firestoreTicketToTicketRecord(
  t: StoredFirestoreTicket,
  performances: Performance[],
  fallbackEmail: string,
): TicketRecord {
  const perf = performances.find((p) => p.id === t.performanceId);
  const seatDetails = t.seats.map((seatId) => {
    const match = /^R(\d+)-S(\d+)$/.exec(seatId);
    const row = match ? Number(match[1]) : 5;
    const { tier, tierLabel } = getRowTier(row);
    const price = perf?.pricing[tier] ?? Math.round(t.totalAmount / Math.max(t.seats.length, 1));
    return {
      id: seatId,
      label: formatSeatPersian(seatId),
      tierLabel,
      price,
    };
  });
  const subtotal = Math.round(t.totalAmount / 1.09);
  const taxAmount = Math.max(0, t.totalAmount - subtotal);
  return {
    id: t.id,
    ticketNumber: t.ticketNumber,
    trackingCode: t.trackingCode,
    performanceId: t.performanceId,
    performanceTitle: t.performanceTitle,
    venue: t.venue,
    hallName: perf?.hallName ?? t.venue,
    sessionId: 's1',
    dateLabel: t.dateLabel,
    timeLabel: t.timeLabel,
    seats: t.seats,
    seatDetails,
    subtotal,
    taxAmount,
    totalAmount: t.totalAmount,
    buyerName: t.buyerName,
    buyerPhone: t.buyerPhone,
    buyerEmail: fallbackEmail,
    cardMasked: '****-****-****-****',
    bankName: 'شبکه شتاب بانکی',
    status: 'confirmed',
    createdAtIso: t.createdAtIso ?? new Date().toISOString(),
  };
}

export function BuyerProfile({
  firebaseUser,
  performances,
  sessionToken,
  sessionBuyer,
  lastIssuedTicket,
  quickFillOtp,
  onConsumeQuickFillOtp,
  onSmsPreview,
  onSessionVerified,
  onSignOutSession,
  onNavigateToPerformances,
  embedded = false,
}: BuyerProfileProps) {
  const isUnlocked = Boolean(firebaseUser || sessionToken);

  const [activeTab, setActiveTab] = useState<ProfileTab>('purchases');
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // OTP Login Gate State
  const [loginPhone, setLoginPhone] = useState(sessionBuyer.phone || '');
  const [loginPhase, setLoginPhase] = useState<'phone' | 'otp'>('phone');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Loaded data from server (2FA) & Firestore (Google)
  const [serverTickets, setServerTickets] = useState<TicketRecord[]>([]);
  const [serverTransactions, setServerTransactions] = useState<TransactionRecord[]>([]);
  const [cloudTickets, setCloudTickets] = useState<StoredFirestoreTicket[]>([]);
  const [profileForm, setProfileForm] = useState<BuyerRegistration>({
    fullName: sessionBuyer.fullName || firebaseUser?.displayName || '',
    phone: sessionBuyer.phone || '',
    nationalId: sessionBuyer.nationalId || '',
    email: sessionBuyer.email || firebaseUser?.email || '',
  });
  const [profileUpdatedAt, setProfileUpdatedAt] = useState<string | undefined>(undefined);
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters & Modal Ticket Preview
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<TxFilter>('all');
  const [previewTicket, setPreviewTicket] = useState<TicketRecord | null>(null);
  const [expandedTaxTicket, setExpandedTaxTicket] = useState<string | null>(null);
  const [downloadedInvoiceKey, setDownloadedInvoiceKey] = useState<string | null>(null);
  const [printedInvoiceKey, setPrintedInvoiceKey] = useState<string | null>(null);

  const handlePrintInvoice = (ticket: TicketRecord) => {
    printOfficialInvoice(ticket);
    setPrintedInvoiceKey(ticket.ticketNumber);
    window.setTimeout(() => {
      setPrintedInvoiceKey((prev) => (prev === ticket.ticketNumber ? null : prev));
    }, 2400);
  };

  const handleDownloadInvoice = (ticket: TicketRecord) => {
    downloadOfficialInvoice(ticket);
    setDownloadedInvoiceKey(ticket.ticketNumber);
    window.setTimeout(() => {
      setDownloadedInvoiceKey((prev) => (prev === ticket.ticketNumber ? null : prev));
    }, 2400);
  };

  // Reminders state
  const [serverReminders, setServerReminders] = useState<ReminderRecord[]>([]);
  const [localCalendarLinks, setLocalCalendarLinks] = useState<Record<string, LocalCalendarLink>>({});
  const [showPhoneVerifyModal, setShowPhoneVerifyModal] = useState(false);

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const t = window.setInterval(() => setOtpCountdown((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [otpCountdown]);

  useEffect(() => {
    if (loginPhase === 'otp' && quickFillOtp && /^\d{6}$/.test(quickFillOtp)) {
      setOtpDigits(quickFillOtp.split(''));
      onConsumeQuickFillOtp();
    }
  }, [loginPhase, quickFillOtp, onConsumeQuickFillOtp]);

  const loadAccountData = useCallback(async () => {
    if (!firebaseUser && !sessionToken) return;
    setLoadingData(true);
    setDataError(null);
    let nextFullName = '';
    let nextPhone = '';
    let nextNationalId = '';
    let nextEmail = '';
    let nextUpdated: string | undefined;

    try {
      if (sessionToken) {
        const [overviewRes, remindersRes] = await Promise.all([
          fetch('/api/profile/overview', {
            headers: { Authorization: `Bearer ${sessionToken}` },
          }),
          fetch('/api/profile/reminders', {
            headers: { Authorization: `Bearer ${sessionToken}` },
          }),
        ]);
        if (overviewRes.ok) {
          const data = (await overviewRes.json()) as {
            profile: BuyerRegistration & { updatedAtIso?: string };
            tickets: TicketRecord[];
            transactions: TransactionRecord[];
          };
          setServerTickets(Array.isArray(data.tickets) ? data.tickets : []);
          setServerTransactions(Array.isArray(data.transactions) ? data.transactions : []);
          if (data.profile) {
            nextFullName = data.profile.fullName;
            nextPhone = data.profile.phone;
            nextNationalId = data.profile.nationalId;
            nextEmail = data.profile.email;
            nextUpdated = data.profile.updatedAtIso;
          }
        } else if (overviewRes.status === 401 && !firebaseUser) {
          onSignOutSession();
          return;
        }
        if (remindersRes.ok) {
          const rData = (await remindersRes.json()) as { reminders?: ReminderRecord[] };
          setServerReminders(Array.isArray(rData.reminders) ? rData.reminders : []);
        } else {
          setServerReminders([]);
        }
      } else {
        setServerTickets([]);
        setServerTransactions([]);
        setServerReminders([]);
      }

      if (firebaseUser) {
        const [fsProfile, fsTickets] = await Promise.all([
          fetchUserProfileFromFirestore(firebaseUser),
          fetchUserTicketsFromFirestore(firebaseUser),
        ]);
        setCloudTickets(fsTickets);
        if (fsProfile) {
          if (!nextFullName) nextFullName = fsProfile.fullName;
          if (!nextPhone) nextPhone = fsProfile.phone;
          if (!nextNationalId) nextNationalId = fsProfile.nationalId;
          if (!nextEmail) nextEmail = fsProfile.email;
          if (!nextUpdated) nextUpdated = fsProfile.updatedAtIso;
        } else {
          if (!nextFullName && firebaseUser.displayName) nextFullName = firebaseUser.displayName;
          if (!nextEmail && firebaseUser.email) nextEmail = firebaseUser.email;
        }
      } else {
        setCloudTickets([]);
      }

      if (nextFullName || nextPhone || nextEmail) {
        setProfileForm((prev) => ({
          fullName: nextFullName || prev.fullName,
          phone: nextPhone || prev.phone,
          nationalId: nextNationalId || prev.nationalId,
          email: nextEmail || prev.email,
        }));
      }
      setProfileUpdatedAt(nextUpdated);
    } catch (err) {
      console.error('Error loading buyer profile overview:', err);
      setDataError('دریافت برخی اطلاعات حساب با خطا مواجه شد.');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, sessionToken, onSignOutSession]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData, lastIssuedTicket]);

  // Merged deduplicated tickets
  const mergedTickets = useMemo(() => {
    const byNumber = new Map<string, TicketRecord>();
    for (const t of serverTickets) {
      byNumber.set(t.ticketNumber, t);
    }
    for (const ft of cloudTickets) {
      if (!byNumber.has(ft.ticketNumber)) {
        byNumber.set(
          ft.ticketNumber,
          firestoreTicketToTicketRecord(ft, performances, firebaseUser?.email ?? ''),
        );
      }
    }
    return Array.from(byNumber.values()).sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
    );
  }, [serverTickets, cloudTickets, performances, firebaseUser]);

  // Merged deduplicated transactions
  const mergedTransactions = useMemo(() => {
    const byTracking = new Map<string, TransactionRecord>();
    for (const tx of serverTransactions) {
      byTracking.set(tx.trackingCode, tx);
    }
    for (const t of mergedTickets) {
      if (!byTracking.has(t.trackingCode)) {
        byTracking.set(t.trackingCode, {
          id: `tx_merged_${t.id}`,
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
        });
      }
    }
    return Array.from(byTracking.values()).sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
    );
  }, [serverTransactions, mergedTickets]);

  // Compute accurate buyer statistics
  const stats = useMemo<BuyerStats>(() => {
    const totalOrders = mergedTickets.length;
    const totalSeats = mergedTickets.reduce((acc, t) => acc + t.seats.length, 0);
    const totalSpent = mergedTickets.reduce((acc, t) => acc + t.totalAmount, 0);
    const succeededTransactions = mergedTransactions.filter((t) => t.status === 'succeeded').length;
    const failedTransactions = mergedTransactions.filter((t) => t.status === 'failed').length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalSpent / totalOrders) : 0;

    const categoryMap = new Map<string, { orders: number; seats: number; amount: number }>();
    for (const t of mergedTickets) {
      const perf = performances.find((p) => p.id === t.performanceId);
      const cat = perf?.category ?? 'سایر اجراها';
      const existing = categoryMap.get(cat) ?? { orders: 0, seats: 0, amount: 0 };
      categoryMap.set(cat, {
        orders: existing.orders + 1,
        seats: existing.seats + t.seats.length,
        amount: existing.amount + t.totalAmount,
      });
    }

    const categoryBreakdown = Array.from(categoryMap.entries())
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.amount - a.amount);

    return {
      totalOrders,
      totalSeats,
      totalSpent,
      succeededTransactions,
      failedTransactions,
      avgOrderValue,
      categoryBreakdown,
    };
  }, [mergedTickets, mergedTransactions, performances]);

  const filteredTickets = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    if (!q) return mergedTickets;
    return mergedTickets.filter(
      (t) =>
        t.performanceTitle.toLowerCase().includes(q) ||
        t.ticketNumber.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q),
    );
  }, [mergedTickets, purchaseSearch]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return mergedTransactions.filter((tx) => {
      if (txFilter !== 'all' && tx.status !== txFilter) return false;
      if (!q) return true;
      return (
        tx.trackingCode.toLowerCase().includes(q) ||
        (tx.ticketNumber?.toLowerCase().includes(q) ?? false) ||
        tx.performanceTitle.toLowerCase().includes(q) ||
        tx.bankName.toLowerCase().includes(q)
      );
    });
  }, [mergedTransactions, txFilter, txSearch]);

  const handleRequestProfileOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/profile/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: loginPhone }),
      });
      const data = (await res.json()) as {
        error?: string;
        previewSms?: SmsPreviewMessage;
      };
      if (!res.ok) {
        setAuthError(data.error ?? 'خطا در ارسال کد ثبت‌نام.');
        return;
      }
      if (data.previewSms) {
        onSmsPreview(data.previewSms);
      }
      setLoginPhase('otp');
      setOtpCountdown(30);
      setOtpDigits(['', '', '', '', '', '']);
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch {
      setAuthError('ارتباط با سامانه ثبت‌نام برقرار نشد.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, raw: string) => {
    const cleaned = raw
      .replace(/[^\d۰-۹]/g, '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, idx) => {
        next[idx] = c;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(chars.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleVerifyProfileOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setAuthError('کد ۶ رقمی ارسال‌شده به موبایل را کامل وارد کنید.');
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/profile/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: loginPhone, code }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        verificationToken?: string;
        profile?: BuyerRegistration;
        error?: string;
      };
      if (!res.ok || !data.verified || !data.verificationToken || !data.profile) {
        setAuthError(data.error ?? 'کد تایید نامعتبر است.');
        return;
      }
      onSessionVerified(data.profile, data.verificationToken);
      setLoginPhase('phone');
      setOtpDigits(['', '', '', '', '', '']);
      setShowPhoneVerifyModal(false);
    } catch {
      setAuthError('خطا در بررسی کد تایید.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('ورود با حساب گوگل لغو شد یا با خطا مواجه شد.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    const trimmedName = profileForm.fullName.trim();
    const normalizedPhone = profileForm.phone
      .trim()
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const normalizedNational = profileForm.nationalId
      .trim()
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const trimmedEmail = profileForm.email.trim();

    if (trimmedName.length < 2) {
      setSaveMessage({ type: 'err', text: 'نام و نام خانوادگی باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (normalizedPhone && !/^09[0-9]{9}$/.test(normalizedPhone)) {
      setSaveMessage({ type: 'err', text: 'شماره موبایل معتبر ۱۱ رقمی با شروع ۰۹ وارد کنید.' });
      return;
    }
    if (normalizedNational && !/^[0-9]{10}$/.test(normalizedNational)) {
      setSaveMessage({ type: 'err', text: 'کد ملی باید دقیقاً ۱۰ رقم باشد.' });
      return;
    }

    setSaveLoading(true);
    try {
      let updatedToken = sessionToken;
      let updatedBuyer: BuyerRegistration = {
        fullName: trimmedName,
        phone: normalizedPhone,
        nationalId: normalizedNational,
        email: trimmedEmail,
      };

      if (sessionToken) {
        const res = await fetch('/api/profile/update', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            fullName: trimmedName,
            nationalId: normalizedNational,
            email: trimmedEmail,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          profile?: BuyerRegistration & { updatedAtIso?: string };
          verificationToken?: string;
          error?: string;
        };
        if (!res.ok || !data.profile) {
          setSaveMessage({ type: 'err', text: data.error ?? 'ذخیره اطلاعات ناموفق بود.' });
          return;
        }
        updatedBuyer = data.profile;
        if (data.verificationToken) updatedToken = data.verificationToken;
        setProfileUpdatedAt(data.profile.updatedAtIso);
        onSessionVerified(updatedBuyer, updatedToken);
      }

      if (firebaseUser) {
        if (/^09[0-9]{9}$/.test(updatedBuyer.phone) && /^[0-9]{10}$/.test(updatedBuyer.nationalId)) {
          await updateUserProfileInFirestore(firebaseUser, updatedBuyer);
        } else if (!sessionToken) {
          setSaveMessage({
            type: 'err',
            text: 'برای ذخیره پروفایل در حساب ابری، وارد کردن شماره موبایل ۱۱ رقمی و کد ملی ۱۰ رقمی الزامی است.',
          });
          return;
        }
      }

      setProfileForm(updatedBuyer);
      setSaveMessage({ type: 'ok', text: 'اطلاعات پروفایل شما با موفقیت ذخیره شد.' });
    } catch (err) {
      console.error('Error saving profile:', err);
      setSaveMessage({ type: 'err', text: 'ذخیره تغییرات با خطا مواجه شد.' });
    } finally {
      setSaveLoading(false);
    }
  };

  const handleLogoutAll = async () => {
    setPreviewTicket(null);
    setShowPhoneVerifyModal(false);
    setServerTickets([]);
    setServerTransactions([]);
    setServerReminders([]);
    setLocalCalendarLinks({});
    setCloudTickets([]);
    onSignOutSession();
    if (firebaseUser) {
      await signOutUser();
    }
  };

  const handleReminderSaved = useCallback((saved: ReminderRecord) => {
    setServerReminders((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id || r.ticketNumber === saved.ticketNumber);
      if (idx === -1) return [saved, ...prev];
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
  }, []);

  const handleReminderRemoved = useCallback((reminderId: string) => {
    setServerReminders((prev) => prev.filter((r) => r.id !== reminderId));
  }, []);

  const handleLocalCalendarChange = useCallback(
    (ticketNumber: string, link: LocalCalendarLink | null) => {
      setLocalCalendarLinks((prev) => {
        const next = { ...prev };
        if (link) {
          next[ticketNumber] = link;
        } else {
          delete next[ticketNumber];
        }
        return next;
      });
    },
    [],
  );

  const maxCategoryAmount = stats.categoryBreakdown[0]?.amount || 1;

  const profileContent = (
    <div id="profile" className="no-print">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#D4A34C]">حساب کاربری و سوابق مالی</p>
          <h3 className="font-display mt-1.5 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
            داشبورد خریدار، آمار خرید و تراکنش‌ها
          </h3>
        </div>

          {isUnlocked && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#B8B2A6]">
              <span>
                {firebaseUser && sessionToken
                  ? 'حساب گوگل + ثبت‌نام'
                  : firebaseUser
                    ? `حساب گوگل: ${firebaseUser.email}`
                    : `شماره ثبت‌نام‌شده: ${profileForm.phone}`}
              </span>
              <button
                type="button"
                onClick={() => void handleLogoutAll()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-3.5 py-2 font-medium text-[#F5F2EB] transition-colors hover:border-rose-400/60 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>خروج از حساب</span>
              </button>
            </div>
          )}
        </div>

        {!isUnlocked ? (
          /* Access Gate: Registration OR Google Sign-In */
          <div className="grid grid-cols-1 gap-6 rounded-xl border border-white/10 bg-[#141418] p-6 sm:p-8 lg:grid-cols-12">
            {/* Registration Login */}
            <div className="space-y-4 lg:col-span-7 lg:border-l lg:border-white/10 lg:pl-8">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
                <Smartphone className="h-4 w-4 text-[#D4A34C]" />
                <span>ورود و ثبت‌نام با شماره موبایل</span>
              </div>
              <p className="text-xs leading-relaxed text-[#9E978B]">
                برای مشاهده پروفایل، آمار خریدهای قبلی و تاریخچه کامل تراکنش‌های بانکی خود، شماره موبایل ثبت‌شده هنگام خرید را وارد کنید.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
                >
                  {authError}
                </div>
              )}

              {loginPhase === 'phone' ? (
                <form onSubmit={handleRequestProfileOtp} className="flex flex-col gap-3 sm:flex-row">
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="09123456789"
                    className="font-mono-tabular flex-1 rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-6 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                  >
                    {authLoading ? 'در حال ارسال...' : 'ارسال کد ورود'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyProfileOtp} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B8B2A6]">
                    <span>
                      کد ۶ رقمی ارسال‌شده به{' '}
                      <span className="font-mono-tabular font-semibold text-[#F5F2EB]" dir="ltr">
                        {loginPhone}
                      </span>{' '}
                      را وارد کنید.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginPhase('phone');
                        setAuthError(null);
                      }}
                      className="text-[#D4A34C] hover:underline"
                    >
                      تغییر شماره
                    </button>
                  </div>

                  <div className="flex items-center gap-2" dir="ltr">
                    {otpDigits.map((d, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={d}
                        onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                            otpRefs.current[idx - 1]?.focus();
                          }
                        }}
                        aria-label={`رقم ${idx + 1} کد ورود`}
                        className="font-mono-tabular h-11 w-10 rounded-lg border border-white/20 bg-[#0E0E11] text-center text-base font-bold text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                      />
                    ))}
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="mr-auto shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                    >
                      {authLoading ? 'بررسی...' : 'تایید و ورود'}
                    </button>
                  </div>

                  <div className="text-xs text-[#9E978B]">
                    {otpCountdown > 0 ? (
                      <span className="tabular-nums">
                        ارسال مجدد کد تا {toPersianDigits(otpCountdown)} ثانیه دیگر
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={() => void handleRequestProfileOtp()}
                        className="font-medium text-[#D4A34C] hover:underline"
                      >
                        ارسال مجدد کد تایید
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* Google Account Access */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-5 lg:pr-2">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
                  <ShieldCheck className="h-4 w-4 text-[#D4A34C]" />
                  <span>ورود با حساب ابری گوگل</span>
                </div>
                <p className="text-xs leading-relaxed text-[#9E978B]">
                  اگر هنگام خرید حساب گوگل خود را متصل کرده‌اید، با ورود مجدد به همان حساب می‌توانید به بلیط‌های ذخیره‌شده و مشخصات پروفایل دسترسی دائمی داشته باشید.
                </p>
              </div>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full rounded-lg border border-white/20 bg-[#1C1C23] px-5 py-3 text-sm font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
              >
                ورود با حساب گوگل
              </button>
            </div>
          </div>
        ) : (
          /* Unlocked Profile & Analytics Dashboard */
          <div className="space-y-6">
            {dataError && (
              <div
                role="alert"
                className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
              >
                {dataError}
              </div>
            )}

            {/* 4-Column KPI Summary Row */}
            <div className="grid grid-cols-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#141418] sm:grid-cols-4 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
              <div className="p-5 sm:p-6">
                <div className="text-xs text-[#9E978B]">تعداد خریدهای موفق</div>
                <div className="tabular-nums mt-2 text-2xl font-bold text-[#F5F2EB]">
                  {toPersianDigits(stats.totalOrders)}{' '}
                  <span className="text-xs font-normal text-[#9E978B]">سفارش</span>
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <div className="text-xs text-[#9E978B]">کل صندلی‌های رزروشده</div>
                <div className="tabular-nums mt-2 text-2xl font-bold text-[#F5F2EB]">
                  {toPersianDigits(stats.totalSeats)}{' '}
                  <span className="text-xs font-normal text-[#9E978B]">صندلی</span>
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <div className="text-xs text-[#9E978B]">مجموع مبلغ پرداخت‌شده</div>
                <div className="tabular-nums mt-2 text-xl font-bold text-[#D4A34C] sm:text-2xl">
                  {formatToman(stats.totalSpent)}
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <div className="text-xs text-[#9E978B]">میانگین هر سفارش</div>
                <div className="tabular-nums mt-2 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
                  {formatToman(stats.avgOrderValue)}
                </div>
              </div>
            </div>

            {/* Segmented Tab Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#141418] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('purchases')}
                  className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                    activeTab === 'purchases'
                      ? 'bg-[#D4A34C] text-[#0E0E11]'
                      : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  آمار و خریدهای قبلی ({toPersianDigits(stats.totalOrders)})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('transactions')}
                  className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                    activeTab === 'transactions'
                      ? 'bg-[#D4A34C] text-[#0E0E11]'
                      : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  تراکنش‌های قبلی ({toPersianDigits(mergedTransactions.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('info')}
                  className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                    activeTab === 'info'
                      ? 'bg-[#D4A34C] text-[#0E0E11]'
                      : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  مشخصات خریدار
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#9E978B]">
                <span>موفق: {toPersianDigits(stats.succeededTransactions)}</span>
                <span aria-hidden="true">·</span>
                <span>ناموفق: {toPersianDigits(stats.failedTransactions)}</span>
              </div>
            </div>

            {loadingData ? (
              <div className="rounded-xl border border-white/10 bg-[#141418] p-8 text-center text-xs text-[#9E978B]">
                در حال بارگذاری اطلاعات پروفایل و سوابق...
              </div>
            ) : (
              <>
                {/* Tab 1: Purchase Statistics & History */}
                {activeTab === 'purchases' && (
                  <div className="space-y-6">
                    {/* Category Breakdown Chart */}
                    {stats.categoryBreakdown.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-[#141418] p-6">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#F5F2EB]">
                            توزیع خرید بر اساس سبک اجرا
                          </h3>
                          <span className="text-xs text-[#9E978B]">بر مبنای مبلغ پرداخت‌شده</span>
                        </div>
                        <div className="space-y-3.5">
                          {stats.categoryBreakdown.map((item) => {
                            const widthPct = Math.max(
                              6,
                              Math.round((item.amount / maxCategoryAmount) * 100),
                            );
                            return (
                              <div key={item.category} className="space-y-1.5">
                                <div className="flex items-center justify-between gap-4 text-xs">
                                  <span className="font-medium text-[#E5DFD3]">
                                    {item.category}{' '}
                                    <span className="text-[#9E978B]">
                                      · {toPersianDigits(item.orders)} سفارش ·{' '}
                                      {toPersianDigits(item.seats)} صندلی
                                    </span>
                                  </span>
                                  <span className="tabular-nums font-semibold text-[#D4A34C]">
                                    {formatToman(item.amount)}
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                                  <div
                                    className="h-full rounded-full bg-[#D4A34C] transition-all duration-300"
                                    style={{ width: `${widthPct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Search Bar & Purchase List */}
                    <div className="space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <h3 className="text-base font-semibold text-[#F5F2EB]">
                          فهرست بلیط‌ها و خریدهای قبلی
                        </h3>
                        <div className="relative w-full sm:w-72">
                          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A756B]" />
                          <input
                            type="text"
                            value={purchaseSearch}
                            onChange={(e) => setPurchaseSearch(e.target.value)}
                            placeholder="جستجو بر اساس اجرا یا شماره بلیط..."
                            className="w-full rounded-lg border border-white/15 bg-[#141418] py-2 pl-3 pr-9 text-xs text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                          />
                        </div>
                      </div>

                      {filteredTickets.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] p-8 text-center">
                          <Ticket className="mx-auto h-8 w-8 text-[#6B665D]" />
                          <p className="mt-3 text-sm font-medium text-[#D0C9BC]">
                            {mergedTickets.length === 0
                              ? 'هنوز خریدی برای این حساب ثبت نشده است.'
                              : 'نتیجه‌ای با عبارت جستجوشده یافت نشد.'}
                          </p>
                          {mergedTickets.length === 0 && (
                            <button
                              type="button"
                              onClick={onNavigateToPerformances}
                              className="mt-4 rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A]"
                            >
                              مشاهده اجراها و خرید بلیط
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {filteredTickets.map((ticket) => {
                            const ticketReminder = serverReminders.find(
                              (r) => r.ticketNumber === ticket.ticketNumber,
                            );
                            const invoice = computeInvoiceBreakdown(ticket);
                            const isTaxOpen = expandedTaxTicket === ticket.ticketNumber;
                            const isDownloaded = downloadedInvoiceKey === ticket.ticketNumber;
                            const isPrinted = printedInvoiceKey === ticket.ticketNumber;
                            return (
                              <article
                                key={ticket.ticketNumber}
                                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#16161B] p-5"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <h4 className="truncate text-sm font-semibold text-[#F5F2EB]">
                                        {ticket.performanceTitle}
                                      </h4>
                                      <p className="mt-1 text-xs text-[#9E978B]">
                                        {ticket.venue} · {ticket.dateLabel} · ساعت{' '}
                                        {toPersianDigits(ticket.timeLabel)}
                                      </p>
                                    </div>
                                    <span
                                      className="font-mono-tabular shrink-0 text-xs font-bold text-[#D4A34C]"
                                      dir="ltr"
                                    >
                                      {ticket.ticketNumber}
                                    </span>
                                  </div>

                                  <div className="mt-3 text-xs leading-relaxed text-[#D0C9BC]">
                                    صندلی‌ها: {ticket.seats.map((s) => formatSeatPersian(s)).join(' ، ')}
                                  </div>

                                  {/* Compact Tax Summary & Toggleable Breakdown */}
                                  <div className="mt-3 rounded-lg border border-white/10 bg-[#101014] px-3 py-2 text-[11px]">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#B8B2A6]">
                                        <span className="tabular-nums">
                                          پایه: <span className="text-[#E5DFD3]">{formatToman(invoice.subtotal)}</span>
                                        </span>
                                        <span className="tabular-nums">
                                          مالیات ۹٪: <span className="text-[#D4A34C]">{formatToman(invoice.taxAmount)}</span>
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedTaxTicket((prev) =>
                                            prev === ticket.ticketNumber ? null : ticket.ticketNumber,
                                          )
                                        }
                                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-[#D4A34C] hover:underline"
                                      >
                                        <span>{isTaxOpen ? 'بستن جزئیات مالیات' : 'تفکیک مالیات'}</span>
                                        {isTaxOpen ? (
                                          <ChevronUp className="h-3 w-3" />
                                        ) : (
                                          <ChevronDown className="h-3 w-3" />
                                        )}
                                      </button>
                                    </div>

                                    {isTaxOpen && (
                                      <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2.5 text-[#D0C9BC]">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[#9E978B]">شماره فاکتور:</span>
                                          <span className="font-mono-tabular font-semibold text-[#F5F2EB]" dir="ltr">
                                            {invoice.invoiceNumber}
                                          </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[#9E978B]">مالیات بر ارزش افزوده (۶٪):</span>
                                          <span className="tabular-nums">{formatToman(invoice.vatCore6)}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[#9E978B]">عوارض ارزش افزوده (۳٪):</span>
                                          <span className="tabular-nums">{formatToman(invoice.duties3)}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
                                          <span className="text-[#9E978B]">معادل ریالی کل:</span>
                                          <span className="tabular-nums font-medium text-[#F5F2EB]">
                                            {toPersianDigits(invoice.totalAmountRial.toLocaleString('en-US'))} ریال
                                          </span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-3.5 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[#9E978B]">مبلغ کل پرداخت‌شده:</span>
                                    <span className="tabular-nums text-sm font-bold text-[#F5F2EB]">
                                      {formatToman(ticket.totalAmount)}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handlePrintInvoice(ticket)}
                                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                                        isPrinted
                                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                                          : 'border-[#D4A34C]/60 bg-[#D4A34C]/15 text-[#D4A34C] hover:bg-[#D4A34C] hover:text-[#0E0E11]'
                                      }`}
                                    >
                                      <FileText className="h-3.5 w-3.5" />
                                      <span>{isPrinted ? 'آماده چاپ / PDF' : 'چاپ / PDF فاکتور'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleDownloadInvoice(ticket)}
                                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                                        isDownloaded
                                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                                          : 'border-white/15 bg-[#1E1E26] text-[#D0C9BC] hover:border-white/35 hover:text-[#F5F2EB]'
                                      }`}
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      <span>{isDownloaded ? 'دانلود شد' : 'دانلود فاکتور'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setPreviewTicket(ticket)}
                                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1E1E26] px-2.5 py-1.5 font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
                                    >
                                      <Printer className="h-3.5 w-3.5" />
                                      <span>مشاهده بلیط</span>
                                    </button>
                                  </div>
                                </div>

                                <TicketRemindersPanel
                                  ticket={ticket}
                                  performances={performances}
                                  sessionToken={sessionToken}
                                  reminder={ticketReminder}
                                  localCalendarLink={localCalendarLinks[ticket.ticketNumber]}
                                  onReminderSaved={handleReminderSaved}
                                  onReminderRemoved={handleReminderRemoved}
                                  onLocalCalendarChange={handleLocalCalendarChange}
                                  onSmsPreview={onSmsPreview}
                                  onOpenPhoneVerify={() => {
                                    setAuthError(null);
                                    setLoginPhone(profileForm.phone || ticket.buyerPhone || '');
                                    setLoginPhase('phone');
                                    setShowPhoneVerifyModal(true);
                                  }}
                                />
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tab 2: Transaction History Table */}
                {activeTab === 'transactions' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#141418] p-1">
                        {(
                          [
                            ['all', 'همه'],
                            ['succeeded', 'موفق'],
                            ['failed', 'ناموفق'],
                          ] as const
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setTxFilter(key)}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                              txFilter === key
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A756B]" />
                        <input
                          type="text"
                          value={txSearch}
                          onChange={(e) => setTxSearch(e.target.value)}
                          placeholder="جستجو در کد پیگیری، بانک یا اجرا..."
                          className="w-full rounded-lg border border-white/15 bg-[#141418] py-2 pl-3 pr-9 text-xs text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                      {filteredTransactions.length === 0 ? (
                        <div className="p-8 text-center text-xs text-[#9E978B]">
                          تراکنشی مطابق با فیلتر انتخاب‌شده یافت نشد.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[780px] text-right text-xs">
                            <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                              <tr>
                                <th className="px-4 py-3 font-medium">کد پیگیری</th>
                                <th className="px-4 py-3 font-medium">شرح اجرا</th>
                                <th className="px-4 py-3 font-medium">کارت و بانک</th>
                                <th className="px-4 py-3 font-medium">مبلغ</th>
                                <th className="px-4 py-3 font-medium">تاریخ تراکنش</th>
                                <th className="px-4 py-3 font-medium">وضعیت</th>
                                <th className="px-4 py-3 font-medium">رسید</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                              {filteredTransactions.map((tx) => {
                                const linkedTicket = tx.ticketNumber
                                  ? mergedTickets.find((t) => t.ticketNumber === tx.ticketNumber)
                                  : undefined;
                                return (
                                  <tr
                                    key={tx.id}
                                    className="transition-colors hover:bg-white/[0.03]"
                                  >
                                    <td
                                      className="font-mono-tabular whitespace-nowrap px-4 py-3.5 font-semibold text-[#D4A34C]"
                                      dir="ltr"
                                    >
                                      {tx.trackingCode}
                                    </td>
                                    <td className="px-4 py-3.5">
                                      <div className="max-w-[230px] truncate font-medium text-[#F5F2EB]">
                                        {tx.performanceTitle}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                        {toPersianDigits(tx.seatsCount)} صندلی
                                        {tx.ticketNumber ? ` · ${tx.ticketNumber}` : ''}
                                      </div>
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5 text-[#D0C9BC]">
                                      <div className="font-mono-tabular text-[11px]" dir="ltr">
                                        {tx.cardMasked}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                        {tx.bankName}
                                      </div>
                                    </td>
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 font-semibold text-[#F5F2EB]">
                                      {formatToman(tx.amount)}
                                    </td>
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#B8B2A6]">
                                      {formatDateFa(tx.createdAtIso)}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5">
                                      {tx.status === 'succeeded' ? (
                                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          <span>موفق</span>
                                        </span>
                                      ) : (
                                        <div>
                                          <span className="inline-flex items-center gap-1.5 font-medium text-rose-400">
                                            <XCircle className="h-3.5 w-3.5" />
                                            <span>ناموفق</span>
                                          </span>
                                          {tx.failureReason && (
                                            <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                              {tx.failureReason}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5">
                                      {linkedTicket ? (
                                        <div className="flex items-center gap-3">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewTicket(linkedTicket)}
                                            className="text-[#E5DFD3] hover:text-[#D4A34C] hover:underline"
                                          >
                                            مشاهده بلیط
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handlePrintInvoice(linkedTicket)}
                                            className="inline-flex items-center gap-1 font-medium text-[#D4A34C] hover:underline"
                                          >
                                            <FileText className="h-3.5 w-3.5" />
                                            <span>فاکتور / PDF</span>
                                          </button>
                                        </div>
                                      ) : (
                                        <span className="text-[#6B665D]">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tab 3: Buyer Profile Info & Edit */}
                {activeTab === 'info' && (
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-xl border border-white/10 bg-[#141418] p-6 sm:p-8"
                  >
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div className="flex items-center gap-2.5">
                        <UserIcon className="h-5 w-5 text-[#D4A34C]" />
                        <h3 className="text-base font-semibold text-[#F5F2EB]">
                          مشخصات هویتی خریدار
                        </h3>
                      </div>
                      {profileUpdatedAt && (
                        <span className="tabular-nums text-xs text-[#9E978B]">
                          آخرین بروزرسانی: {formatDateFa(profileUpdatedAt)}
                        </span>
                      )}
                    </div>

                    {saveMessage && (
                      <div
                        role={saveMessage.type === 'err' ? 'alert' : 'status'}
                        className={`mb-5 rounded-lg border px-4 py-3 text-xs font-medium ${
                          saveMessage.type === 'ok'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        }`}
                      >
                        {saveMessage.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                          نام و نام خانوادگی
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          value={profileForm.fullName}
                          onChange={(e) =>
                            setProfileForm((p) => ({ ...p, fullName: e.target.value }))
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                          شماره موبایل {sessionToken ? '(ثبت‌نام‌شده)' : ''}
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          readOnly={Boolean(sessionToken)}
                          value={profileForm.phone}
                          onChange={(e) =>
                            setProfileForm((p) => ({ ...p, phone: e.target.value }))
                          }
                          placeholder="09123456789"
                          className={`font-mono-tabular w-full rounded-lg border border-white/15 px-4 py-2.5 text-left text-sm focus:border-[#D4A34C] focus:outline-none ${
                            sessionToken
                              ? 'cursor-not-allowed bg-[#1A1A20] text-[#9E978B]'
                              : 'bg-[#0E0E11] text-[#F5F2EB]'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                          کد ملی (۱۰ رقمی)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          maxLength={10}
                          value={profileForm.nationalId}
                          onChange={(e) =>
                            setProfileForm((p) => ({ ...p, nationalId: e.target.value }))
                          }
                          placeholder="0012345678"
                          className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                          نشانی ایمیل
                        </label>
                        <input
                          type="email"
                          dir="ltr"
                          value={profileForm.email}
                          onChange={(e) =>
                            setProfileForm((p) => ({ ...p, email: e.target.value }))
                          }
                          placeholder="name@example.com"
                          className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-end border-t border-white/10 pt-5">
                      <button
                        type="submit"
                        disabled={saveLoading}
                        className="rounded-lg bg-[#D4A34C] px-6 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                      >
                        {saveLoading ? 'در حال ذخیره...' : 'ذخیره تغییرات پروفایل'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        )}

      {/* Ticket Preview Modal */}
      {previewTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="مشاهده بلیط صادرشده"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewTicket(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0E0E11] p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="no-print mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#F5F2EB]">جزئیات و چاپ بلیط</span>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                aria-label="بستن"
                className="rounded-lg border border-white/15 p-1.5 text-[#B8B2A6] hover:border-[#D4A34C] hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <TicketConfirmation ticket={previewTicket} />
          </div>
        </div>
      )}

      {/* Inline SMS 2FA Verification Modal (for Google-only users activating SMS reminders) */}
      {showPhoneVerifyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ثبت‌نام و تایید شماره موبایل"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setShowPhoneVerifyModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
                <Smartphone className="h-4 w-4 text-[#D4A34C]" />
                <span>ثبت‌نام و تایید شماره موبایل</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPhoneVerifyModal(false)}
                aria-label="بستن"
                className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10 hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-[#9E978B]">
              برای فعال‌سازی یادآوری اجراها، لطفاً ثبت‌نام شماره موبایل خرید خود را تکمیل کنید.
            </p>

            {authError && (
              <div
                role="alert"
                className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {authError}
              </div>
            )}

            {loginPhase === 'phone' ? (
              <form onSubmit={handleRequestProfileOtp} className="space-y-3">
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  placeholder="09123456789"
                  className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                >
                  {authLoading ? 'در حال ارسال...' : 'ارسال کد تایید'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyProfileOtp} className="space-y-4">
                <div className="flex items-center justify-between text-xs text-[#B8B2A6]">
                  <span>کد ۶ رقمی ارسال‌شده را وارد کنید.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginPhase('phone');
                      setAuthError(null);
                    }}
                    className="text-[#D4A34C] hover:underline"
                  >
                    تغییر شماره
                  </button>
                </div>

                <div className="flex items-center justify-center gap-2" dir="ltr">
                  {otpDigits.map((d, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={d}
                      onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                          otpRefs.current[idx - 1]?.focus();
                        }
                      }}
                      aria-label={`رقم ${idx + 1} کد تایید`}
                      className="font-mono-tabular h-11 w-10 rounded-lg border border-white/20 bg-[#0E0E11] text-center text-base font-bold text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                >
                  {authLoading ? 'بررسی...' : 'تایید و تکمیل ثبت‌نام'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return profileContent;

  return (
    <section className="no-print border-b border-white/10 bg-[#0E0E11] py-16">
      <div className="mx-auto max-w-[1280px] px-6">{profileContent}</div>
    </section>
  );
}
