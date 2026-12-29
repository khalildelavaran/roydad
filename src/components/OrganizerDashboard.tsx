import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  Edit3,
  LogOut,
  Mic2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { formatSeatPersian, formatToman, toPersianDigits } from '../data/performances.ts';
import type { OrganizerOverviewData, OrganizerPerformanceStat } from '../types/ticket.ts';

interface OrganizerDashboardProps {
  lastIssuedTicketId: string | null;
  onPerformancesChanged: () => void;
}

type OrganizerTab = 'overview' | 'shows' | 'attendees';
type AuthMode = 'login' | 'register';

const BANNER_OPTIONS = [
  {
    url: '/src/assets/images/hero_symphony_concert_1797461400139.jpg',
    label: 'ارکستر سمفونیک',
  },
  {
    url: '/src/assets/images/banner_persian_traditional_1797461399557.jpg',
    label: 'موسیقی سنتی ایرانی',
  },
  {
    url: '/src/assets/images/banner_theatrical_drama_1797461400620.jpg',
    label: 'تئاتر صحنه‌ای',
  },
  {
    url: '/src/assets/images/banner_piano_recital_1797461400070.jpg',
    label: 'رسیتال پیانو و ویولن',
  },
  {
    url: '/src/assets/images/venue_grand_hall_1797461400736.jpg',
    label: 'نمای تالار اصلی',
  },
];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatShortToman(val: number): string {
  if (val === 0) return '۰';
  if (val >= 1_000_000) return `${toPersianDigits((val / 1_000_000).toFixed(1))}م`;
  if (val >= 1_000) return `${toPersianDigits(Math.round(val / 1_000))}هـ`;
  return toPersianDigits(val);
}

function ShowRevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: { title?: string; revenue?: number; occupancyPct?: number; bookedSeats?: number; totalSeats?: number } }[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="font-semibold text-[#D4A34C]">{row.title}</div>
      <div className="mt-1.5 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-4">
          <span>ارزش فروش:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            {formatToman(row.revenue ?? 0)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>اشغال سالن:</span>
          <span className="tabular-nums">
            ٪{toPersianDigits(row.occupancyPct ?? 0)} ({toPersianDigits(row.bookedSeats ?? 0)} /{' '}
            {toPersianDigits(row.totalSeats ?? 0)})
          </span>
        </div>
      </div>
    </div>
  );
}

function TierTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: { tierLabel?: string; occupancyPct?: number; bookedSeats?: number; totalSeats?: number } }[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="font-semibold text-[#D4A34C]">{row.tierLabel}</div>
      <div className="mt-1.5 space-y-1 text-[#D0C9BC]">
        <div>درصد اشغال: ٪{toPersianDigits(row.occupancyPct ?? 0)}</div>
        <div>
          صندلی‌ها: {toPersianDigits(row.bookedSeats ?? 0)} از {toPersianDigits(row.totalSeats ?? 0)}
        </div>
      </div>
    </div>
  );
}

export function OrganizerDashboard({
  lastIssuedTicketId,
  onPerformancesChanged,
}: OrganizerDashboardProps) {
  const [token, setToken] = useState<string>('');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Auth form fields
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Dashboard state
  const [activeTab, setActiveTab] = useState<OrganizerTab>('overview');
  const [overview, setOverview] = useState<OrganizerOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [attendeeSearch, setAttendeeSearch] = useState('');

  // Create show modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newShow, setNewShow] = useState({
    title: '',
    subtitle: '',
    category: 'کنسرت زنده',
    venue: 'تالار وحدت تهران',
    hallName: 'سالن اصلی تالار وحدت',
    directorOrMaestro: '',
    description: '',
    dateLabel: 'جمعه ۲ بهمن ۱۴۰۵',
    timeLabel: '21:00',
    durationMinutes: '95',
    vipPrice: '1500000',
    standardPrice: '980000',
    balconyPrice: '650000',
    bannerUrl: BANNER_OPTIONS[0].url,
  });
  const [createLoading, setCreateLoading] = useState(false);

  // Edit pricing modal
  const [editingShow, setEditingShow] = useState<OrganizerPerformanceStat | null>(null);
  const [editPricing, setEditPricing] = useState({ vip: '', standard: '', balcony: '' });
  const [editLoading, setEditLoading] = useState(false);

  const loadOverview = useCallback(async (activeToken: string) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/organizer/overview', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken('');
        setOverview(null);
        return;
      }
      const data = (await res.json()) as OrganizerOverviewData & { error?: string };
      if (!res.ok) {
        setActionMessage({ type: 'err', text: data.error ?? 'خطا در دریافت اطلاعات برگزارکننده.' });
        return;
      }
      setOverview(data);
    } catch {
      setActionMessage({ type: 'err', text: 'ارتباط با سرور برگزارکننده برقرار نشد.' });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadOverview(token);
    }
  }, [token, lastIssuedTicketId, loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/api/organizer/register' : '/api/organizer/login';
      const payload =
        authMode === 'register'
          ? { fullName, organizationName, email, phone, password }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'ورود به پنل برگزارکننده ناموفق بود.');
        return;
      }
      setToken(data.token);
      setPassword('');
      setActionMessage(null);
    } catch {
      setAuthError('ارتباط با سرور برقرار نشد.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setOverview(null);
    setPassword('');
    setAuthError(null);
    setActionMessage(null);
  };

  const handleClaimPerformance = async (perfId: string) => {
    setActionMessage(null);
    try {
      const res = await fetch(`/api/organizer/performances/${encodeURIComponent(perfId)}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { overview?: OrganizerOverviewData; error?: string };
      if (!res.ok || !data.overview) {
        setActionMessage({ type: 'err', text: data.error ?? 'افزودن این اجرا ممکن نشد.' });
        return;
      }
      setOverview(data.overview);
      onPerformancesChanged();
      setActionMessage({ type: 'ok', text: 'مدیریت این اجرا با موفقیت به پنل شما اضافه شد.' });
    } catch {
      setActionMessage({ type: 'err', text: 'خطا در اتصال به سرور.' });
    }
  };

  const handleToggleSale = async (perfStat: OrganizerPerformanceStat) => {
    setActionMessage(null);
    try {
      const nextActive = !perfStat.performance.isActive;
      const res = await fetch(
        `/api/organizer/performances/${encodeURIComponent(perfStat.performance.id)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isActive: nextActive }),
        },
      );
      const data = (await res.json()) as { overview?: OrganizerOverviewData; error?: string };
      if (!res.ok || !data.overview) {
        setActionMessage({ type: 'err', text: data.error ?? 'تغییر وضعیت فروش ناموفق بود.' });
        return;
      }
      setOverview(data.overview);
      onPerformancesChanged();
      setActionMessage({
        type: 'ok',
        text: nextActive
          ? `فروش بلیط «${perfStat.performance.title}» فعال شد.`
          : `فروش بلیط «${perfStat.performance.title}» موقتاً متوقف شد.`,
      });
    } catch {
      setActionMessage({ type: 'err', text: 'خطا در تغییر وضعیت فروش.' });
    }
  };

  const handleCreatePerformance = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/organizer/performances', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newShow),
      });
      const data = (await res.json()) as { overview?: OrganizerOverviewData; error?: string };
      if (!res.ok || !data.overview) {
        setActionMessage({ type: 'err', text: data.error ?? 'ثبت اجرای جدید ناموفق بود.' });
        return;
      }
      setOverview(data.overview);
      setShowCreateModal(false);
      setActiveTab('shows');
      onPerformancesChanged();
      setActionMessage({ type: 'ok', text: 'اجرای جدید با موفقیت ثبت شد و در صفحه اصلی منتشر گردید.' });
    } catch {
      setActionMessage({ type: 'err', text: 'ارتباط با سرور برقرار نشد.' });
    } finally {
      setCreateLoading(false);
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShow) return;
    setEditLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/organizer/performances/${encodeURIComponent(editingShow.performance.id)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pricing: {
              vip: Number(editPricing.vip),
              standard: Number(editPricing.standard),
              balcony: Number(editPricing.balcony),
            },
          }),
        },
      );
      const data = (await res.json()) as { overview?: OrganizerOverviewData; error?: string };
      if (!res.ok || !data.overview) {
        setActionMessage({ type: 'err', text: data.error ?? 'بروزرسانی قیمت‌ها ناموفق بود.' });
        return;
      }
      setOverview(data.overview);
      setEditingShow(null);
      onPerformancesChanged();
      setActionMessage({ type: 'ok', text: 'تعرفه صندلی‌ها با موفقیت بروزرسانی شد.' });
    } catch {
      setActionMessage({ type: 'err', text: 'خطا در ذخیره تعرفه.' });
    } finally {
      setEditLoading(false);
    }
  };

  const handleToggleCheckIn = async (ticketNumber: string) => {
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/organizer/tickets/${encodeURIComponent(ticketNumber)}/checkin`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = (await res.json()) as {
        overview?: OrganizerOverviewData;
        checkedIn?: boolean;
        error?: string;
      };
      if (!res.ok || !data.overview) {
        setActionMessage({ type: 'err', text: data.error ?? 'ثبت پذیرش ناموفق بود.' });
        return;
      }
      setOverview(data.overview);
      setActionMessage({
        type: 'ok',
        text: data.checkedIn
          ? `ورود بلیط ${ticketNumber} ثبت شد.`
          : `ثبت ورود بلیط ${ticketNumber} لغو شد.`,
      });
    } catch {
      setActionMessage({ type: 'err', text: 'خطا در ثبت پذیرش.' });
    }
  };

  const filteredAttendees = useMemo(() => {
    if (!overview) return [];
    const q = attendeeSearch.trim().toLowerCase();
    if (!q) return overview.attendees;
    return overview.attendees.filter(
      (a) =>
        a.ticketNumber.toLowerCase().includes(q) ||
        a.buyerName.toLowerCase().includes(q) ||
        a.performanceTitle.toLowerCase().includes(q),
    );
  }, [overview, attendeeSearch]);

  const handleExportAttendeesCsv = () => {
    if (!overview || filteredAttendees.length === 0) return;
    const headers = [
      'شماره بلیط',
      'عنوان اجرا',
      'تاریخ سانس',
      'ساعت',
      'نام خریدار',
      'تلفن',
      'صندلی‌ها',
      'مبلغ (تومان)',
      'وضعیت پذیرش',
    ];
    const rows = filteredAttendees.map((a) => [
      escapeCsvCell(a.ticketNumber),
      escapeCsvCell(a.performanceTitle),
      escapeCsvCell(a.dateLabel),
      escapeCsvCell(a.timeLabel),
      escapeCsvCell(a.buyerName),
      escapeCsvCell(a.buyerPhoneMasked),
      escapeCsvCell(a.seats.join(' | ')),
      escapeCsvCell(a.totalAmount),
      escapeCsvCell(a.checkedIn ? 'وارد شده' : 'در انتظار ورود'),
    ]);
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendees-${overview.organizer.id}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const revenueChartData = useMemo(
    () =>
      (overview?.performances ?? []).map((p) => ({
        title: p.performance.title.slice(0, 22),
        revenue: p.combinedRevenue,
        occupancyPct: p.occupancyPct,
        bookedSeats: p.bookedSeats,
        totalSeats: p.totalSeats,
      })),
    [overview],
  );

  return (
    <div id="organizer" className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#D4A34C]">پنل برگزارکنندگان کنسرت و نمایش</p>
          <h3 className="font-display mt-1.5 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
            داشبورد برگزارکننده کنسرت
          </h3>
        </div>

        {token && overview && (
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="text-[#B8B2A6]">
              {overview.organizer.organizationName}{' '}
              <span className="text-[#9E978B]">
                ({overview.organizer.verified ? 'تأییدشده' : 'در انتظار تأیید ادمین'})
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D4A34C] px-3.5 py-2 font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>ثبت اجرای جدید</span>
            </button>
            <button
              type="button"
              disabled={loadingData}
              onClick={() => void loadOverview(token)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-3 py-2 font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-3 py-2 font-medium text-[#E5DFD3] hover:border-rose-400/60 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        )}
      </div>

      {!token ? (
        /* Organizer Login / Registration Gate */
        <div className="mx-auto max-w-xl rounded-xl border border-white/10 bg-[#141418] p-6 sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 text-[#D4A34C]">
              <Mic2 className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-[#F5F2EB]">
                ورود یا ثبت‌نام برگزارکننده کنسرت
              </h4>
              <p className="mt-0.5 text-xs text-[#9E978B]">
                مدیریت فروش سانس‌ها، تغییر تعرفه صندلی‌ها، ثبت اجرای جدید و کنترل ورود مهمانان.
              </p>
            </div>
          </div>

          <div className="mb-5 flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                authMode === 'login'
                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
              }`}
            >
              ورود برگزارکننده
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                authMode === 'register'
                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
              }`}
            >
              ثبت‌نام برگزارکننده جدید
            </button>
          </div>

          {authError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                      نام و نام خانوادگی نماینده
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثلاً سهراب کاظمی"
                      className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                      نام موسسه / گروه برگزارکننده
                    </label>
                    <input
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="موسسه فرهنگی آوای پارس"
                      className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                    شماره موبایل هماهنگی
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">ایمیل سازمانی</label>
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="organizer@example.com"
                className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">رمز عبور</label>
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۶ کاراکتر"
                className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-[#D4A34C] px-5 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
            >
              {authLoading
                ? 'در حال بررسی...'
                : authMode === 'register'
                  ? 'ایجاد حساب و ورود به داشبورد'
                  : 'ورود به داشبورد برگزارکننده'}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {actionMessage && (
            <div
              role={actionMessage.type === 'err' ? 'alert' : 'status'}
              className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                actionMessage.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {actionMessage.text}
            </div>
          )}

          {!overview ? (
            <div className="rounded-xl border border-white/10 bg-[#141418] p-8 text-center text-xs text-[#9E978B]">
              در حال بارگذاری اطلاعات برگزارکننده...
            </div>
          ) : (
            <>
              {/* 4-Column KPI Row */}
              <div className="grid grid-cols-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#141418] sm:grid-cols-4 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
                <div className="p-5 sm:p-6">
                  <div className="text-xs text-[#9E978B]">اجراهای تحت مدیریت</div>
                  <div className="tabular-nums mt-2 text-2xl font-bold text-[#F5F2EB]">
                    {toPersianDigits(overview.summary.totalPerformances)}{' '}
                    <span className="text-xs font-normal text-[#9E978B]">
                      ({toPersianDigits(overview.summary.activePerformances)} فعال)
                    </span>
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs text-[#9E978B]">صندلی‌های فروخته‌شده</div>
                  <div className="tabular-nums mt-2 text-2xl font-bold text-[#D4A34C]">
                    ٪{toPersianDigits(overview.summary.overallOccupancyPct)}
                  </div>
                  <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                    {toPersianDigits(overview.summary.totalBookedSeats)} از{' '}
                    {toPersianDigits(overview.summary.totalSeatsCapacity)} صندلی
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs text-[#9E978B]">مجموع درآمد اجراها</div>
                  <div className="tabular-nums mt-2 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
                    {formatToman(overview.summary.totalCombinedRevenue)}
                  </div>
                  <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                    آنلاین: {formatToman(overview.summary.totalOnlineRevenue)}
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs text-[#9E978B]">پذیرش ورودی سالن</div>
                  <div className="tabular-nums mt-2 text-2xl font-bold text-emerald-400">
                    {toPersianDigits(overview.summary.checkedInTickets)}{' '}
                    <span className="text-xs font-normal text-[#9E978B]">
                      از {toPersianDigits(overview.summary.totalOrdersCount)} بلیط
                    </span>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#141418] p-1">
                {(
                  [
                    ['overview', 'آمار و نمودارهای فروش'],
                    ['shows', `مدیریت اجراها (${toPersianDigits(overview.performances.length)})`],
                    ['attendees', `فهرست مهمانان و پذیرش (${toPersianDigits(overview.attendees.length)})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                      activeTab === key
                        ? 'bg-[#D4A34C] text-[#0E0E11]'
                        : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Overview Charts + Claim unassigned shows */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {overview.performances.length > 0 ? (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6 lg:col-span-7">
                        <h4 className="text-sm font-bold text-[#F5F2EB]">
                          ارزش فروش به تفکیک اجرا (تومان)
                        </h4>
                        <div dir="ltr" className="mt-4 h-[260px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={revenueChartData} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                              <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                              <XAxis
                                dataKey="title"
                                stroke="#8F897D"
                                tick={{ fill: '#B8B2A6', fontSize: 11 }}
                                tickLine={false}
                              />
                              <YAxis
                                stroke="#8F897D"
                                tick={{ fill: '#B8B2A6', fontSize: 11 }}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={formatShortToman}
                                width={54}
                              />
                              <Tooltip
                                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                                content={<ShowRevenueTooltip />}
                              />
                              <Bar dataKey="revenue" fill="#D4A34C" radius={[6, 6, 0, 0]} maxBarSize={48} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6 lg:col-span-5">
                        <h4 className="text-sm font-bold text-[#F5F2EB]">
                          درصد اشغال تراز صندلی‌های شما
                        </h4>
                        <div dir="ltr" className="mt-4 h-[260px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={overview.tierOccupancy}
                              layout="vertical"
                              margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                            >
                              <CartesianGrid
                                stroke="rgba(255,255,255,0.08)"
                                strokeDasharray="3 3"
                                horizontal={false}
                              />
                              <XAxis
                                type="number"
                                domain={[0, 100]}
                                stroke="#8F897D"
                                tick={{ fill: '#B8B2A6', fontSize: 11 }}
                                tickFormatter={(v) => `٪${toPersianDigits(v)}`}
                              />
                              <YAxis
                                type="category"
                                dataKey="tierLabel"
                                stroke="#8F897D"
                                tick={{ fill: '#E5DFD3', fontSize: 11 }}
                                width={108}
                              />
                              <Tooltip
                                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                                content={<TierTooltip />}
                              />
                              <Bar dataKey="occupancyPct" radius={[0, 6, 6, 0]} barSize={26}>
                                {overview.tierOccupancy.map((t) => (
                                  <Cell
                                    key={t.tier}
                                    fill={
                                      t.tier === 'vip'
                                        ? '#D4A34C'
                                        : t.tier === 'standard'
                                          ? '#34D399'
                                          : '#60A5FA'
                                    }
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] p-8 text-center">
                      <Mic2 className="mx-auto h-8 w-8 text-[#D4A34C]" />
                      <p className="mt-3 text-sm font-semibold text-[#F5F2EB]">
                        هنوز اجرایی به حساب شما متصل نشده است.
                      </p>
                      <p className="mt-1 text-xs text-[#9E978B]">
                        یک اجرای جدید ثبت کنید یا از فهرست اجراهای آماده سالن پایین، مدیریت یک اجرا را بر عهده بگیرید.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCreateModal(true)}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#D4A34C] px-5 py-2.5 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>ثبت اولین اجرای شما</span>
                      </button>
                    </div>
                  )}

                  {/* Unassigned catalog performances to claim */}
                  {overview.unassignedPerformances.length > 0 && (
                    <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6">
                      <h4 className="text-sm font-bold text-[#F5F2EB]">
                        اجراهای سالن بدون برگزارکننده اختصاصی
                      </h4>
                      <p className="mt-1 text-xs text-[#9E978B]">
                        می‌توانید مدیریت فروش و فهرست مهمانان هر یک از اجراهای زیر را به داشبورد خود اضافه کنید.
                      </p>
                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                        {overview.unassignedPerformances.map((up) => (
                          <div
                            key={up.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#16161B] p-4"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[#F5F2EB]">
                                {up.title}
                              </div>
                              <div className="mt-1 text-[11px] text-[#9E978B]">
                                {up.category} · {up.venue} · {up.dateLabel}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleClaimPerformance(up.id)}
                              className="shrink-0 whitespace-nowrap rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-1.5 text-[11px] font-semibold text-[#D4A34C] hover:bg-[#D4A34C]/20"
                            >
                              افزودن به اجراهای من
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Manage Performances */}
              {activeTab === 'shows' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {overview.performances.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] p-8 text-center text-xs text-[#9E978B] md:col-span-2">
                      اجرایی برای نمایش وجود ندارد. با دکمه «ثبت اجرای جدید» رویداد خود را ایجاد کنید.
                    </div>
                  ) : (
                    overview.performances.map((stat) => {
                      const perf = stat.performance;
                      return (
                        <article
                          key={perf.id}
                          className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#16161B] p-5"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h4 className="truncate text-sm font-bold text-[#F5F2EB]">
                                  {perf.title}
                                </h4>
                                <p className="mt-1 text-xs text-[#9E978B]">
                                  {perf.venue} · {perf.dateLabel} · {toPersianDigits(perf.timeLabel)}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 text-xs font-semibold ${
                                  perf.isActive ? 'text-emerald-400' : 'text-amber-300'
                                }`}
                              >
                                {perf.isActive ? 'در حال فروش' : 'متوقف'}
                              </span>
                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-[11px]">
                              <div>
                                <div className="text-[#9E978B]">VIP</div>
                                <div className="tabular-nums mt-0.5 font-semibold text-[#F5F2EB]">
                                  {formatToman(perf.pricing.vip)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[#9E978B]">همکف</div>
                                <div className="tabular-nums mt-0.5 font-semibold text-[#F5F2EB]">
                                  {formatToman(perf.pricing.standard)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[#9E978B]">بالکن</div>
                                <div className="tabular-nums mt-0.5 font-semibold text-[#F5F2EB]">
                                  {formatToman(perf.pricing.balcony)}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between text-xs text-[#B8B2A6]">
                              <span className="tabular-nums">
                                اشغال: ٪{toPersianDigits(stat.occupancyPct)} (
                                {toPersianDigits(stat.bookedSeats)} /{' '}
                                {toPersianDigits(stat.totalSeats)})
                              </span>
                              <span className="tabular-nums font-semibold text-[#D4A34C]">
                                {formatToman(stat.combinedRevenue)}
                              </span>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShow(stat);
                                setEditPricing({
                                  vip: String(perf.pricing.vip),
                                  standard: String(perf.pricing.standard),
                                  balcony: String(perf.pricing.balcony),
                                });
                              }}
                              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1E1E26] px-3 py-1.5 text-xs font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>ویرایش قیمت</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleSale(stat)}
                              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1E1E26] px-3 py-1.5 text-xs font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
                            >
                              {perf.isActive ? (
                                <>
                                  <PauseCircle className="h-3.5 w-3.5 text-amber-300" />
                                  <span>توقف فروش</span>
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>فعال‌سازی فروش</span>
                                </>
                              )}
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab 3: Attendees & Gate Check-in */}
              {activeTab === 'attendees' && (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-80">
                      <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A756B]" />
                      <input
                        type="text"
                        value={attendeeSearch}
                        onChange={(e) => setAttendeeSearch(e.target.value)}
                        placeholder="جستجو با نام خریدار، اجرا یا شماره بلیط..."
                        className="w-full rounded-lg border border-white/15 bg-[#141418] py-2 pl-3 pr-9 text-xs text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={filteredAttendees.length === 0}
                      onClick={handleExportAttendeesCsv}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-4 py-2 text-xs font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>خروجی اکسل (CSV)</span>
                    </button>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                    {filteredAttendees.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#9E978B]">
                        هنوز خرید آنلاین جدیدی برای اجراهای شما ثبت نشده است.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] text-right text-xs">
                          <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                            <tr>
                              <th className="px-4 py-3 font-medium">شماره بلیط</th>
                              <th className="px-4 py-3 font-medium">نام مهمان</th>
                              <th className="px-4 py-3 font-medium">اجرا و سانس</th>
                              <th className="px-4 py-3 font-medium">صندلی‌ها</th>
                              <th className="px-4 py-3 font-medium">مبلغ</th>
                              <th className="px-4 py-3 font-medium">وضعیت ورود</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10">
                            {filteredAttendees.map((att) => (
                              <tr key={att.ticketNumber} className="hover:bg-white/[0.03]">
                                <td
                                  className="font-mono-tabular whitespace-nowrap px-4 py-3 font-semibold text-[#D4A34C]"
                                  dir="ltr"
                                >
                                  {att.ticketNumber}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-medium text-[#F5F2EB]">{att.buyerName}</div>
                                  <div className="font-mono-tabular mt-0.5 text-[11px] text-[#9E978B]" dir="ltr">
                                    {att.buyerPhoneMasked}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-[#D0C9BC]">
                                  <div className="max-w-[200px] truncate">{att.performanceTitle}</div>
                                  <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                    {att.dateLabel} · {toPersianDigits(att.timeLabel)}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-[#B8B2A6]">
                                  {att.seats.map(formatSeatPersian).join(' ، ')}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[#F5F2EB]">
                                  {formatToman(att.totalAmount)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleCheckIn(att.ticketNumber)}
                                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                                      att.checkedIn
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        : 'border-white/15 bg-[#1C1C23] text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]'
                                    }`}
                                  >
                                    {att.checkedIn ? (
                                      <>
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>پذیرش شده</span>
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-3.5 w-3.5" />
                                        <span>ثبت ورود</span>
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Create New Concert Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ثبت اجرای جدید"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreatePerformance}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-base font-bold text-[#F5F2EB]">ثبت کنسرت یا اجرای جدید</h4>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="بستن"
                className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10 hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[#D0C9BC]">عنوان اجرا</label>
                <input
                  type="text"
                  required
                  value={newShow.title}
                  onChange={(e) => setNewShow((p) => ({ ...p, title: e.target.value }))}
                  placeholder="مثلاً کنسرت بزرگ شب‌های زمستان"
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">سبک / دسته‌بندی</label>
                <input
                  type="text"
                  value={newShow.category}
                  onChange={(e) => setNewShow((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">نام تالار</label>
                <input
                  type="text"
                  required
                  value={newShow.venue}
                  onChange={(e) => setNewShow((p) => ({ ...p, venue: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">تاریخ سانس</label>
                <input
                  type="text"
                  required
                  value={newShow.dateLabel}
                  onChange={(e) => setNewShow((p) => ({ ...p, dateLabel: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">ساعت شروع</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={newShow.timeLabel}
                  onChange={(e) => setNewShow((p) => ({ ...p, timeLabel: e.target.value }))}
                  placeholder="21:00"
                  className="font-mono-tabular w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-left text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت جایگاه VIP (تومان)</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={newShow.vipPrice}
                  onChange={(e) => setNewShow((p) => ({ ...p, vipPrice: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت همکف استاندارد (تومان)</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={newShow.standardPrice}
                  onChange={(e) => setNewShow((p) => ({ ...p, standardPrice: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت بالکن (تومان)</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={newShow.balconyPrice}
                  onChange={(e) => setNewShow((p) => ({ ...p, balconyPrice: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">تصویر بنر اجرا</label>
                <select
                  value={newShow.bannerUrl}
                  onChange={(e) => setNewShow((p) => ({ ...p, bannerUrl: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                >
                  {BANNER_OPTIONS.map((opt) => (
                    <option key={opt.url} value={opt.url}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[#D0C9BC]">توضیحات کوتاه</label>
                <textarea
                  rows={2}
                  value={newShow.description}
                  onChange={(e) => setNewShow((p) => ({ ...p, description: e.target.value }))}
                  placeholder="معرفی هنرمندان، نوازندگان و حال‌وهوای اجرا..."
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-white/15 bg-[#1C1C23] px-4 py-2 text-xs font-medium text-[#E5DFD3]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={createLoading}
                className="rounded-lg bg-[#D4A34C] px-5 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A] disabled:opacity-60"
              >
                {createLoading ? 'در حال ثبت...' : 'انتشار اجرا در سامانه'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Pricing Modal */}
      {editingShow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ویرایش تعرفه اجرا"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setEditingShow(null)}
        >
          <form
            onSubmit={handleSavePricing}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#F5F2EB]">
                ویرایش تعرفه «{editingShow.performance.title}»
              </h4>
              <button
                type="button"
                onClick={() => setEditingShow(null)}
                aria-label="بستن"
                className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">جایگاه ویژه (VIP)</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={editPricing.vip}
                  onChange={(e) => setEditPricing((p) => ({ ...p, vip: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">همکف استاندارد</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={editPricing.standard}
                  onChange={(e) => setEditPricing((p) => ({ ...p, standard: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">بالکن طبقه اول</label>
                <input
                  type="number"
                  required
                  min={50000}
                  value={editPricing.balcony}
                  onChange={(e) => setEditPricing((p) => ({ ...p, balcony: e.target.value }))}
                  className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingShow(null)}
                className="rounded-lg border border-white/15 bg-[#1C1C23] px-4 py-2 text-xs text-[#E5DFD3]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={editLoading}
                className="rounded-lg bg-[#D4A34C] px-4 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A] disabled:opacity-60"
              >
                {editLoading ? 'ذخیره...' : 'ذخیره تعرفه‌ها'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
