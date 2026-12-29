import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Lock, LogOut, PauseCircle, PlayCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import type {
  AdminAnalyticsData,
  AdminOrganizerRow,
  AdminPerformanceRow,
} from '../types/ticket.ts';

interface AdminAnalyticsProps {
  lastIssuedTicketId: string | null;
  embedded?: boolean;
  onPerformancesChanged?: () => void;
}

type AdminTab = 'analytics' | 'management';

type AdminAuthStatus = {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
};

type TooltipPayloadItem = {
  name?: string;
  value?: number;
  payload?: Record<string, unknown>;
};

function DailySalesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as AdminAnalyticsData['dailySales'][number] | undefined;
  if (!row) return null;

  return (
    <div
      dir="rtl"
      className="rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="font-semibold text-[#D4A34C]">{row.label}</div>
      <div className="mt-1.5 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-5">
          <span>فروش روزانه:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            {formatToman(row.onlineSales)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>تعداد سفارش:</span>
          <span className="tabular-nums">{toPersianDigits(row.ordersCount)} سفارش</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>صندلی فروخته‌شده:</span>
          <span className="tabular-nums">{toPersianDigits(row.seatsSold)} صندلی</span>
        </div>
      </div>
    </div>
  );
}

function PerformanceOccupancyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as
    | AdminAnalyticsData['occupancyByPerformance'][number]
    | undefined;
  if (!row) return null;

  return (
    <div
      dir="rtl"
      className="rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="font-semibold text-[#D4A34C]">{row.title}</div>
      <div className="mt-1.5 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-5">
          <span>درصد اشغال:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            ٪{toPersianDigits(row.occupancyPct)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>صندلی اشغال‌شده:</span>
          <span className="tabular-nums">
            {toPersianDigits(row.bookedSeats)} از {toPersianDigits(row.totalSeats)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>مجموع ارزش فروش:</span>
          <span className="tabular-nums font-medium">{formatToman(row.revenue)}</span>
        </div>
      </div>
    </div>
  );
}

function TierOccupancyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as AdminAnalyticsData['tierOccupancy'][number] | undefined;
  if (!row) return null;

  return (
    <div
      dir="rtl"
      className="rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="font-semibold text-[#D4A34C]">{row.tierLabel}</div>
      <div className="mt-1.5 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-5">
          <span>درصد اشغال:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            ٪{toPersianDigits(row.occupancyPct)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>تعداد صندلی:</span>
          <span className="tabular-nums">
            {toPersianDigits(row.bookedSeats)} / {toPersianDigits(row.totalSeats)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>درآمد تراز:</span>
          <span className="tabular-nums">{formatToman(row.revenue)}</span>
        </div>
      </div>
    </div>
  );
}

function formatShortTomanAxis(value: number): string {
  if (value === 0) return '۰';
  if (value >= 1_000_000) {
    return `${toPersianDigits((value / 1_000_000).toFixed(1))}م`;
  }
  if (value >= 1_000) {
    return `${toPersianDigits(Math.round(value / 1_000))}هـ`;
  }
  return toPersianDigits(value);
}

function getTierBarColor(tier: string): string {
  if (tier === 'vip') return '#D4A34C';
  if (tier === 'standard') return '#34D399';
  return '#60A5FA';
}

function getOccupancyBarColor(pct: number): string {
  if (pct >= 65) return '#34D399';
  if (pct >= 25) return '#D4A34C';
  return '#94A3B8';
}

function formatDateFa(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fa-IR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminAnalytics({
  lastIssuedTicketId,
  embedded = false,
  onPerformancesChanged,
}: AdminAnalyticsProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [adminToken, setAdminToken] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [adminTab, setAdminTab] = useState<AdminTab>('analytics');
  const [daysWindow, setDaysWindow] = useState<7 | 14 | 30>(14);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [managedPerformances, setManagedPerformances] = useState<AdminPerformanceRow[]>([]);
  const [managedOrganizers, setManagedOrganizers] = useState<AdminOrganizerRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (!res.ok) return;
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
    } catch {
      // Ignore transient failure
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const fetchAnalytics = useCallback(
    async (token: string, days: 7 | 14 | 30) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [analyticsRes, mgmtRes] = await Promise.all([
          fetch(`/api/admin/analytics?days=${days}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/admin/management', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        if (analyticsRes.status === 401 || mgmtRes.status === 401) {
          setAdminToken('');
          setAnalytics(null);
          setManagedPerformances([]);
          setManagedOrganizers([]);
          return;
        }
        const data = (await analyticsRes.json()) as AdminAnalyticsData & { error?: string };
        if (!analyticsRes.ok) {
          setDataError(data.error ?? 'خطا در دریافت آمار تحلیلی سالن.');
          return;
        }
        setAnalytics(data);
        if (mgmtRes.ok) {
          const mgmtData = (await mgmtRes.json()) as {
            performances?: AdminPerformanceRow[];
            organizers?: AdminOrganizerRow[];
          };
          setManagedPerformances(Array.isArray(mgmtData.performances) ? mgmtData.performances : []);
          setManagedOrganizers(Array.isArray(mgmtData.organizers) ? mgmtData.organizers : []);
        }
      } catch {
        setDataError('ارتباط با سرور آمار مدیریت برقرار نشد.');
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  const handleTogglePerfAdmin = async (perfId: string, nextActive: boolean) => {
    setDataError(null);
    try {
      const res = await fetch(`/api/admin/performances/${encodeURIComponent(perfId)}/toggle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = (await res.json()) as {
        performances?: AdminPerformanceRow[];
        organizers?: AdminOrganizerRow[];
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'تغییر وضعیت اجرا ناموفق بود.');
        return;
      }
      if (data.performances) setManagedPerformances(data.performances);
      if (data.organizers) setManagedOrganizers(data.organizers);
      onPerformancesChanged?.();
      void fetchAnalytics(adminToken, daysWindow);
    } catch {
      setDataError('خطا در تغییر وضعیت اجرا.');
    }
  };

  const handleVerifyOrgAdmin = async (orgId: string, nextVerified: boolean) => {
    setDataError(null);
    try {
      const res = await fetch(`/api/admin/organizers/${encodeURIComponent(orgId)}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ verified: nextVerified }),
      });
      const data = (await res.json()) as {
        performances?: AdminPerformanceRow[];
        organizers?: AdminOrganizerRow[];
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'تغییر وضعیت تأیید برگزارکننده ناموفق بود.');
        return;
      }
      if (data.performances) setManagedPerformances(data.performances);
      if (data.organizers) setManagedOrganizers(data.organizers);
    } catch {
      setDataError('خطا در بروزرسانی وضعیت برگزارکننده.');
    }
  };

  useEffect(() => {
    if (adminToken) {
      void fetchAnalytics(adminToken, daysWindow);
    }
  }, [adminToken, daysWindow, lastIssuedTicketId, fetchAnalytics]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password.trim().length < 6) {
      setAuthError('رمز عبور مدیریت باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('تکرار رمز عبور با مقدار واردشده مطابقت ندارد.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'تنظیم رمز مدیریت ناموفق بود.');
        return;
      }
      setAdminToken(data.token);
      setPassword('');
      setConfirmPassword('');
      setAuthStatus({ configured: true, mode: 'claimed' });
    } catch {
      setAuthError('ارتباط با سرور برقرار نشد.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'رمز عبور مدیریت نادرست است.');
        return;
      }
      setAdminToken(data.token);
      setPassword('');
    } catch {
      setAuthError('ارتباط با سرور برقرار نشد.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setAdminToken('');
    setAnalytics(null);
    setPassword('');
    setAuthError(null);
  };

  const hasAnyOnlineSales = Boolean(
    analytics && analytics.dailySales.some((d) => d.onlineSales > 0),
  );

  const content = (
    <div id="admin" className="no-print">
      {/* Section Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#D4A34C]">پنل مدیریت کل سامانه</p>
          <h3 className="font-display mt-1.5 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
            داشبورد ادمین، فروش روزانه و مدیریت برگزارکنندگان
          </h3>
        </div>

          {adminToken && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loadingData}
                onClick={() => void fetchAnalytics(adminToken, daysWindow)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-3.5 py-2 text-xs font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>بروزرسانی آمار</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161B] px-3.5 py-2 text-xs font-medium text-[#E5DFD3] transition-colors hover:border-rose-400/60 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>خروج مدیر</span>
              </button>
            </div>
          )}
        </div>

        {/* Auth Gate */}
        {!adminToken ? (
          <div className="mx-auto max-w-xl rounded-xl border border-white/10 bg-[#141418] p-6 sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 text-[#D4A34C]">
                {authStatus?.mode === 'unclaimed' ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <Lock className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F5F2EB]">
                  {authStatus?.mode === 'unclaimed'
                    ? 'تنظیم اولیه رمز ورود پنل مدیریت'
                    : 'ورود به پنل مدیریت و گزارش‌های تحلیلی'}
                </h3>
                <p className="mt-0.5 text-xs text-[#9E978B]">
                  {authStatus?.mode === 'unclaimed'
                    ? 'برای نخستین بار، یک رمز عبور حداقل ۶ کاراکتری برای دسترسی به آمار فروش و اشغال سالن تعریف کنید.'
                    : 'برای مشاهده نمودارهای فروش روزانه و درصد اشغال صندلی‌ها، رمز مدیریت را وارد کنید.'}
                </p>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
              >
                {authError}
              </div>
            )}

            {authStatus?.mode === 'unclaimed' ? (
              <form onSubmit={handleClaimAdmin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                    رمز عبور جدید مدیریت
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="حداقل ۶ کاراکتر"
                    className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                    تکرار رمز عبور مدیریت
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="تکرار رمز عبور"
                    className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-lg bg-[#D4A34C] px-5 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                >
                  {authLoading ? 'در حال ثبت رمز...' : 'ثبت رمز و ورود به داشبورد'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginAdmin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0C9BC]">
                    رمز عبور مدیریت
                  </label>
                  <input
                    type="password"
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="رمز عبور پنل مدیریت"
                    className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-4 py-2.5 text-left text-sm text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-lg bg-[#D4A34C] px-5 py-2.5 text-sm font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] disabled:opacity-60"
                >
                  {authLoading ? 'در حال بررسی...' : 'ورود به داشبورد تحلیلی'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Analytics Dashboard */
          <div className="space-y-6">
            {dataError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
              >
                {dataError}
              </div>
            )}

            {/* Admin Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#141418] p-1">
              <button
                type="button"
                onClick={() => setAdminTab('analytics')}
                className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                  adminTab === 'analytics'
                    ? 'bg-[#D4A34C] text-[#0E0E11]'
                    : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                }`}
              >
                آمار و نمودارهای فروش
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('management')}
                className={`shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                  adminTab === 'management'
                    ? 'bg-[#D4A34C] text-[#0E0E11]'
                    : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                }`}
              >
                مدیریت اجراها و برگزارکنندگان ({toPersianDigits(managedPerformances.length)})
              </button>
            </div>

            {adminTab === 'management' ? (
              <div className="space-y-6">
                {/* All Performances Table */}
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                  <div className="border-b border-white/10 px-5 py-4 sm:px-6">
                    <h4 className="text-sm font-bold text-[#F5F2EB]">
                      همه اجراهای ثبت‌شده در سامانه
                    </h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[740px] text-right text-xs">
                      <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                        <tr>
                          <th className="px-4 py-3 font-medium">اجرا</th>
                          <th className="px-4 py-3 font-medium">برگزارکننده</th>
                          <th className="px-4 py-3 font-medium">اشغال</th>
                          <th className="px-4 py-3 font-medium">ارزش فروش</th>
                          <th className="px-4 py-3 font-medium">وضعیت فروش</th>
                          <th className="px-4 py-3 font-medium">اقدام</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {managedPerformances.map((p) => (
                          <tr key={p.id} className="hover:bg-white/[0.03]">
                            <td className="px-4 py-3">
                              <div className="font-medium text-[#F5F2EB]">{p.title}</div>
                              <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                {p.category} · {p.venue}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-[#D0C9BC]">{p.organizerName}</td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#B8B2A6]">
                              ٪{toPersianDigits(p.occupancyPct)} ({toPersianDigits(p.bookedSeats)}/
                              {toPersianDigits(p.totalSeats)})
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[#D4A34C]">
                              {formatToman(p.revenue)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`font-semibold ${
                                  p.isActive ? 'text-emerald-400' : 'text-amber-300'
                                }`}
                              >
                                {p.isActive ? 'فعال' : 'متوقف'}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <button
                                type="button"
                                onClick={() => void handleTogglePerfAdmin(p.id, !p.isActive)}
                                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-3 py-1.5 text-[11px] font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
                              >
                                {p.isActive ? (
                                  <>
                                    <PauseCircle className="h-3.5 w-3.5 text-amber-300" />
                                    <span>توقف</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>فعال‌سازی</span>
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Organizers Table */}
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                  <div className="border-b border-white/10 px-5 py-4 sm:px-6">
                    <h4 className="text-sm font-bold text-[#F5F2EB]">
                      فهرست برگزارکنندگان کنسرت ({toPersianDigits(managedOrganizers.length)})
                    </h4>
                  </div>
                  {managedOrganizers.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#9E978B]">
                      هنوز برگزارکننده‌ای ثبت‌نام نکرده است.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-right text-xs">
                        <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                          <tr>
                            <th className="px-4 py-3 font-medium">موسسه / گروه</th>
                            <th className="px-4 py-3 font-medium">نماینده</th>
                            <th className="px-4 py-3 font-medium">تعداد اجرا</th>
                            <th className="px-4 py-3 font-medium">فروش کل</th>
                            <th className="px-4 py-3 font-medium">وضعیت تایید</th>
                            <th className="px-4 py-3 font-medium">اقدام</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {managedOrganizers.map((org) => (
                            <tr key={org.id} className="hover:bg-white/[0.03]">
                              <td className="px-4 py-3 font-medium text-[#F5F2EB]">
                                {org.organizationName}
                              </td>
                              <td className="px-4 py-3">
                                <div className="text-[#D0C9BC]">{org.fullName}</div>
                                <div className="font-mono-tabular mt-0.5 text-[11px] text-[#9E978B]" dir="ltr">
                                  {org.email}
                                </div>
                              </td>
                              <td className="tabular-nums px-4 py-3 text-[#B8B2A6]">
                                {toPersianDigits(org.performancesCount)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[#D4A34C]">
                                {formatToman(org.totalRevenue)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                {org.verified ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>تأییدشده</span>
                                  </span>
                                ) : (
                                  <span className="text-amber-300">در انتظار تأیید</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyOrgAdmin(org.id, !org.verified)}
                                  className="rounded-lg border border-white/15 bg-[#1C1C23] px-3 py-1.5 text-[11px] font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
                                >
                                  {org.verified ? 'لغو تأیید' : 'تأیید برگزارکننده'}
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
            ) : !analytics ? (
              <div className="rounded-xl border border-white/10 bg-[#141418] p-10 text-center text-xs text-[#9E978B]">
                در حال محاسبه آمار فروش و اشغال سالن...
              </div>
            ) : (
              <>
                {/* 4-Column KPI Row */}
                <div className="grid grid-cols-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#141418] sm:grid-cols-4 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
                  <div className="p-5 sm:p-6">
                    <div className="text-xs text-[#9E978B]">درصد اشغال کل سالن</div>
                    <div className="tabular-nums mt-2 text-2xl font-bold text-[#D4A34C]">
                      ٪{toPersianDigits(analytics.summary.overallOccupancyPct)}
                    </div>
                    <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                      {toPersianDigits(analytics.summary.totalBookedSeats)} از{' '}
                      {toPersianDigits(analytics.summary.totalSeatsCapacity)} صندلی
                    </div>
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="text-xs text-[#9E978B]">مجموع ارزش فروش و رزروها</div>
                    <div className="tabular-nums mt-2 text-xl font-bold text-[#F5F2EB] sm:text-2xl">
                      {formatToman(analytics.summary.totalCombinedRevenue)}
                    </div>
                    <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                      با احتساب مالیات بر ارزش افزوده
                    </div>
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="text-xs text-[#9E978B]">فروش آنلاین ثبت‌شده</div>
                    <div className="tabular-nums mt-2 text-xl font-bold text-emerald-400 sm:text-2xl">
                      {formatToman(analytics.summary.totalOnlineRevenue)}
                    </div>
                    <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                      {toPersianDigits(analytics.summary.totalOrdersCount)} سفارش آنلاین
                    </div>
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="text-xs text-[#9E978B]">نرخ موفقیت پرداخت</div>
                    <div className="tabular-nums mt-2 text-2xl font-bold text-[#F5F2EB]">
                      ٪{toPersianDigits(analytics.summary.paymentSuccessRatePct)}
                    </div>
                    <div className="tabular-nums mt-1 text-[11px] text-[#9E978B]">
                      {toPersianDigits(analytics.summary.totalTransactionsSucceeded)} موفق ·{' '}
                      {toPersianDigits(analytics.summary.totalTransactionsFailed)} ناموفق
                    </div>
                  </div>
                </div>

                {/* Charts Row 1: Daily Sales + Performance Occupancy */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Daily Sales Area Chart */}
                  <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6 lg:col-span-7">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#F5F2EB]">
                          نمودار میزان فروش روزانه (تومان)
                        </h3>
                        <p className="mt-1 text-xs text-[#9E978B]">
                          روند خریدهای آنلاین ثبت‌شده در بازه زمانی انتخابی
                        </p>
                      </div>

                      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                        {([7, 14, 30] as const).map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setDaysWindow(days)}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              daysWindow === days
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            {toPersianDigits(days)} روز
                          </button>
                        ))}
                      </div>
                    </div>

                    <div dir="ltr" className="h-[290px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={analytics.dailySales}
                          margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="dailySalesFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#D4A34C" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#D4A34C" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                          <XAxis
                            dataKey="label"
                            stroke="#8F897D"
                            tick={{ fill: '#B8B2A6', fontSize: 11 }}
                            tickLine={false}
                            axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                          />
                          <YAxis
                            stroke="#8F897D"
                            tick={{ fill: '#B8B2A6', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={formatShortTomanAxis}
                            width={54}
                          />
                          <Tooltip content={<DailySalesTooltip />} />
                          <Area
                            type="monotone"
                            dataKey="onlineSales"
                            stroke="#D4A34C"
                            strokeWidth={2.5}
                            fill="url(#dailySalesFill)"
                            activeDot={{ r: 5, fill: '#D4A34C', stroke: '#0E0E11', strokeWidth: 2 }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {!hasAnyOnlineSales && (
                      <p className="mt-3 text-center text-xs text-[#9E978B]">
                        هنوز خرید آنلاین جدیدی ثبت نشده است؛ با نهایی شدن هر خرید، فروش روزانه به‌صورت زنده در این نمودار ثبت می‌شود.
                      </p>
                    )}
                  </div>

                  {/* Performance Occupancy % Bar Chart */}
                  <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6 lg:col-span-5">
                    <div className="mb-5">
                      <h3 className="text-sm font-bold text-[#F5F2EB]">
                        درصد اشغال صندلی‌ها به تفکیک اجرا
                      </h3>
                      <p className="mt-1 text-xs text-[#9E978B]">
                        محاسبه‌شده از مجموع سانس‌های هر اجرا (هر سانس ۱۴۰ صندلی)
                      </p>
                    </div>

                    <div dir="ltr" className="h-[290px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={analytics.occupancyByPerformance}
                          margin={{ top: 10, right: 10, left: -10, bottom: 10 }}
                        >
                          <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                          <XAxis
                            dataKey="shortTitle"
                            stroke="#8F897D"
                            tick={{ fill: '#B8B2A6', fontSize: 11 }}
                            tickLine={false}
                            axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                          />
                          <YAxis
                            domain={[0, 100]}
                            stroke="#8F897D"
                            tick={{ fill: '#B8B2A6', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => `٪${toPersianDigits(v)}`}
                            width={48}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                            content={<PerformanceOccupancyTooltip />}
                          />
                          <Bar dataKey="occupancyPct" radius={[6, 6, 0, 0]} maxBarSize={44}>
                            {analytics.occupancyByPerformance.map((entry) => (
                              <Cell
                                key={entry.performanceId}
                                fill={getOccupancyBarColor(entry.occupancyPct)}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Charts Row 2: Tier Occupancy + Session Table */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Tier Occupancy Bar Chart */}
                  <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6 lg:col-span-5">
                    <div className="mb-5">
                      <h3 className="text-sm font-bold text-[#F5F2EB]">
                        درصد اشغال بر اساس تراز صندلی‌ها
                      </h3>
                      <p className="mt-1 text-xs text-[#9E978B]">
                        مقایسه جایگاه ویژه (VIP)، همکف استاندارد و بالکن
                      </p>
                    </div>

                    <div dir="ltr" className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={analytics.tierOccupancy}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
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
                            tickLine={false}
                            tickFormatter={(v) => `٪${toPersianDigits(v)}`}
                          />
                          <YAxis
                            type="category"
                            dataKey="tierLabel"
                            stroke="#8F897D"
                            tick={{ fill: '#E5DFD3', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            width={108}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                            content={<TierOccupancyTooltip />}
                          />
                          <Bar dataKey="occupancyPct" radius={[0, 6, 6, 0]} barSize={26}>
                            {analytics.tierOccupancy.map((entry) => (
                              <Cell key={entry.tier} fill={getTierBarColor(entry.tier)} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-xs">
                      {analytics.tierOccupancy.map((t) => (
                        <div key={t.tier}>
                          <div className="truncate text-[#9E978B]">{t.tierLabel}</div>
                          <div className="tabular-nums mt-1 font-bold text-[#F5F2EB]">
                            ٪{toPersianDigits(t.occupancyPct)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Session Occupancy Table */}
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418] lg:col-span-7">
                    <div className="border-b border-white/10 px-5 py-4 sm:px-6">
                      <h3 className="text-sm font-bold text-[#F5F2EB]">
                        جزئیات درصد اشغال به تفکیک سانس‌ها
                      </h3>
                      <p className="mt-0.5 text-xs text-[#9E978B]">
                        ظرفیت هر سانس: ۱۴۰ صندلی (۴۲ ویژه، ۵۶ همکف، ۴۲ بالکن)
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-right text-xs">
                        <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                          <tr>
                            <th className="px-4 py-3 font-medium">اجرا و سانس</th>
                            <th className="px-4 py-3 font-medium">رزروشده</th>
                            <th className="px-4 py-3 font-medium">درصد اشغال</th>
                            <th className="px-4 py-3 font-medium">ویژه / همکف / بالکن</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {analytics.occupancyBySession.map((s) => (
                            <tr key={s.id} className="hover:bg-white/[0.03]">
                              <td className="px-4 py-3">
                                <div className="font-medium text-[#F5F2EB]">
                                  {s.performanceTitle}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                  {s.dateLabel} · {toPersianDigits(s.timeLabel)}
                                </div>
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#D0C9BC]">
                                {toPersianDigits(s.bookedSeats)} / {toPersianDigits(s.totalSeats)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                                    <div
                                      className="h-full rounded-full bg-[#D4A34C]"
                                      style={{ width: `${Math.min(100, s.occupancyPct)}%` }}
                                    />
                                  </div>
                                  <span className="tabular-nums font-semibold text-[#F5F2EB]">
                                    ٪{toPersianDigits(s.occupancyPct)}
                                  </span>
                                </div>
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#B8B2A6]">
                                ٪{toPersianDigits(s.vipPct)} · ٪{toPersianDigits(s.standardPct)} · ٪
                                {toPersianDigits(s.balconyPct)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Recent Online Orders */}
                {analytics.recentOrders.length > 0 && (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                    <div className="border-b border-white/10 px-5 py-4 sm:px-6">
                      <h3 className="text-sm font-bold text-[#F5F2EB]">آخرین سفارش‌های آنلاین</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-right text-xs">
                        <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                          <tr>
                            <th className="px-4 py-3 font-medium">شماره بلیط</th>
                            <th className="px-4 py-3 font-medium">خریدار</th>
                            <th className="px-4 py-3 font-medium">اجرا و سانس</th>
                            <th className="px-4 py-3 font-medium">تعداد صندلی</th>
                            <th className="px-4 py-3 font-medium">مبلغ پرداختی</th>
                            <th className="px-4 py-3 font-medium">زمان ثبت</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {analytics.recentOrders.map((order) => (
                            <tr key={order.ticketNumber} className="hover:bg-white/[0.03]">
                              <td
                                className="font-mono-tabular whitespace-nowrap px-4 py-3 font-semibold text-[#D4A34C]"
                                dir="ltr"
                              >
                                {order.ticketNumber}
                              </td>
                              <td className="px-4 py-3 text-[#F5F2EB]">{order.buyerName}</td>
                              <td className="px-4 py-3 text-[#D0C9BC]">
                                <div className="max-w-[230px] truncate">
                                  {order.performanceTitle}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                  {order.dateLabel} · {toPersianDigits(order.timeLabel)}
                                </div>
                              </td>
                              <td className="tabular-nums px-4 py-3 text-[#D0C9BC]">
                                {toPersianDigits(order.seatsCount)} صندلی
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[#F5F2EB]">
                                {formatToman(order.totalAmount)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#9E978B]">
                                {formatDateFa(order.createdAtIso)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
    </div>
  );

  if (embedded) return content;

  return (
    <section className="no-print border-b border-white/10 bg-[#0E0E11] py-16">
      <div className="mx-auto max-w-[1280px] px-6">{content}</div>
    </section>
  );
}
