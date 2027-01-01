import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  LogOut,
  PauseCircle,
  PieChart as PieChartIcon,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import { DEFAULT_SEEDED_VENUES } from '../utils/seoSchema.ts';
import type {
  AdminAnalyticsData,
  AdminOrganizerRow,
  AdminPerformanceRow,
  ManagedVenue,
  Performance,
} from '../types/ticket.ts';
import { PerformanceEditorModal } from './PerformanceEditorModal.tsx';
import { VenueSeatManager } from './VenueSeatManager.tsx';

interface AdminAnalyticsProps {
  lastIssuedTicketId: string | null;
  embedded?: boolean;
  venues?: ManagedVenue[];
  onPerformancesChanged?: () => void;
  onVenuesChanged?: () => void;
}

type AdminTab = 'analytics' | 'management';
type AdminMgmtSubTab = 'shows' | 'venues' | 'organizers';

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

const CATEGORY_PALETTE = [
  '#D4A34C',
  '#34D399',
  '#60A5FA',
  '#F472B6',
  '#A78BFA',
  '#FB923C',
];

function getCategoryColor(index: number): string {
  return CATEGORY_PALETTE[index % CATEGORY_PALETTE.length];
}

function CategoryMonthlyTooltip({
  active,
  payload,
  categories,
  hiddenCategories,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  categories: string[];
  hiddenCategories: Set<string>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as Record<string, unknown> | undefined;
  if (!row) return null;
  const label = typeof row.label === 'string' ? row.label : '';
  const visibleItems = categories
    .map((category, idx) => ({
      category,
      color: getCategoryColor(idx),
      value: typeof row[category] === 'number' ? (row[category] as number) : 0,
      hidden: hiddenCategories.has(category),
    }))
    .filter((item) => !item.hidden);
  const visibleTotal = visibleItems.reduce((sum, item) => sum + item.value, 0);

  return (
    <div
      dir="rtl"
      className="min-w-[210px] rounded-lg border border-white/15 bg-[#191921] px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-xl"
    >
      <div className="mb-2 border-b border-white/10 pb-1.5 font-semibold text-[#D4A34C]">
        {label}
      </div>
      <div className="space-y-1.5 text-[#D0C9BC]">
        {visibleItems.map((item) => (
          <div key={item.category} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.category}</span>
            </span>
            <span className="tabular-nums font-medium text-[#F5F2EB]">
              {formatToman(item.value)}
            </span>
          </div>
        ))}
        <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-white/10 pt-1.5 font-semibold text-[#F5F2EB]">
          <span>جمع کل ماه:</span>
          <span className="tabular-nums text-[#D4A34C]">{formatToman(visibleTotal)}</span>
        </div>
      </div>
    </div>
  );
}

type MonthlyTotalDatum = {
  monthKey: string;
  label: string;
  value: number;
  sharePct: number;
  growthPct: number | null;
  color: string;
  isPeak: boolean;
};

type PieSliceDatum = {
  name: string;
  value: number;
  sharePct: number;
  color: string;
  subtitle?: string;
};

function MonthlySalesBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as MonthlyTotalDatum | undefined;
  if (!row) return null;

  return (
    <div
      dir="rtl"
      className="min-w-[205px] rounded-xl border border-[#D4A34C]/35 bg-[#191921]/95 px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-2xl backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-3 font-semibold text-[#D4A34C]">
        <span>{row.label}</span>
        {row.isPeak && row.value > 0 && (
          <span className="rounded bg-[#D4A34C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#F2CF88]">
            اوج فروش
          </span>
        )}
      </div>
      <div className="mt-2 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-4">
          <span>مجموع فروش ماه:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            {formatToman(row.value)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>سهم از کل دوره:</span>
          <span className="tabular-nums font-medium text-[#E8BE6E]">
            ٪{toPersianDigits(row.sharePct.toFixed(1))}
          </span>
        </div>
        {row.growthPct !== null && (
          <div className="flex items-center justify-between gap-4">
            <span>تغییر نسبت به ماه قبل:</span>
            <span
              className={`tabular-nums font-medium ${
                row.growthPct > 0
                  ? 'text-emerald-400'
                  : row.growthPct < 0
                    ? 'text-rose-400'
                    : 'text-[#B8B2A6]'
              }`}
              dir="ltr"
            >
              {row.growthPct > 0 ? '+' : ''}
              {toPersianDigits(row.growthPct.toFixed(0))}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function MonthlySharePieTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as PieSliceDatum | undefined;
  if (!row) return null;

  return (
    <div
      dir="rtl"
      className="min-w-[190px] rounded-xl border border-white/15 bg-[#191921]/95 px-3.5 py-2.5 text-xs text-[#F5F2EB] shadow-2xl backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 font-semibold text-[#F5F2EB]">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: row.color }}
        />
        <span>{row.name}</span>
      </div>
      <div className="mt-2 space-y-1 text-[#D0C9BC]">
        <div className="flex items-center justify-between gap-4">
          <span>مبلغ فروش:</span>
          <span className="tabular-nums font-semibold text-[#F5F2EB]">
            {formatToman(row.value)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>سهم نسبی:</span>
          <span className="tabular-nums font-semibold text-[#D4A34C]">
            ٪{toPersianDigits(row.sharePct.toFixed(1))}
          </span>
        </div>
        {row.subtitle && (
          <div className="text-[11px] text-[#9E978B]">{row.subtitle}</div>
        )}
      </div>
    </div>
  );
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
  venues,
  onPerformancesChanged,
  onVenuesChanged,
}: AdminAnalyticsProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [adminToken, setAdminToken] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [adminTab, setAdminTab] = useState<AdminTab>('analytics');
  const [mgmtSubTab, setMgmtSubTab] = useState<AdminMgmtSubTab>('shows');
  const [daysWindow, setDaysWindow] = useState<7 | 14 | 30>(14);
  const [catSourceMode, setCatSourceMode] = useState<'combined' | 'online'>('combined');
  const [catChartMode, setCatChartMode] = useState<'bar' | 'line'>('bar');
  const [monthlyViewMode, setMonthlyViewMode] = useState<'both' | 'bar' | 'pie'>('both');
  const [monthlyPieDimension, setMonthlyPieDimension] = useState<'months' | 'categories'>('months');
  const [hoveredPieIndex, setHoveredPieIndex] = useState<number | null>(null);
  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(() => new Set());
  const [revSourceMode, setRevSourceMode] = useState<'combined' | 'online'>('combined');
  const [commissionRatePct, setCommissionRatePct] = useState<number>(5);
  const [revSortKey, setRevSortKey] = useState<'gross' | 'base' | 'tax' | 'commission' | 'net' | 'seats'>('gross');
  const [revSortDir, setRevSortDir] = useState<'desc' | 'asc'>('desc');
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [managedPerformances, setManagedPerformances] = useState<AdminPerformanceRow[]>([]);
  const [managedOrganizers, setManagedOrganizers] = useState<AdminOrganizerRow[]>([]);
  const [managedVenues, setManagedVenues] = useState<ManagedVenue[]>(
    () => venues ?? DEFAULT_SEEDED_VENUES,
  );
  const [hasSeededDemosActive, setHasSeededDemosActive] = useState<boolean>(true);
  const [mgmtNotice, setMgmtNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [confirmDeletePerfId, setConfirmDeletePerfId] = useState<string | null>(null);
  const [perfEditorOpen, setPerfEditorOpen] = useState(false);
  const [perfEditorMode, setPerfEditorMode] = useState<'create' | 'edit'>('create');
  const [editingPerf, setEditingPerf] = useState<Performance | null>(null);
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
            venues?: ManagedVenue[];
            hasSeededDemosActive?: boolean;
          };
          setManagedPerformances(Array.isArray(mgmtData.performances) ? mgmtData.performances : []);
          setManagedOrganizers(Array.isArray(mgmtData.organizers) ? mgmtData.organizers : []);
          if (Array.isArray(mgmtData.venues)) {
            setManagedVenues(mgmtData.venues);
          }
          if (typeof mgmtData.hasSeededDemosActive === 'boolean') {
            setHasSeededDemosActive(mgmtData.hasSeededDemosActive);
          }
        }
      } catch {
        setDataError('ارتباط با سرور آمار مدیریت برقرار نشد.');
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  const applyMgmtPayload = (data: {
    performances?: unknown[];
    organizers?: unknown[];
    venues?: ManagedVenue[];
    hasSeededDemosActive?: boolean;
  }) => {
    if (Array.isArray(data.performances)) {
      setManagedPerformances(data.performances as AdminPerformanceRow[]);
    }
    if (Array.isArray(data.organizers)) {
      setManagedOrganizers(data.organizers as AdminOrganizerRow[]);
    }
    if (Array.isArray(data.venues)) {
      setManagedVenues(data.venues);
    }
    if (typeof data.hasSeededDemosActive === 'boolean') {
      setHasSeededDemosActive(data.hasSeededDemosActive);
    }
  };

  const handleTogglePerfAdmin = async (perfId: string, nextActive: boolean) => {
    setDataError(null);
    setMgmtNotice(null);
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
        venues?: ManagedVenue[];
        hasSeededDemosActive?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'تغییر وضعیت اجرا ناموفق بود.');
        return;
      }
      applyMgmtPayload(data);
      onPerformancesChanged?.();
      void fetchAnalytics(adminToken, daysWindow);
    } catch {
      setDataError('خطا در تغییر وضعیت اجرا.');
    }
  };

  const handleDeletePerfAdmin = async (perf: AdminPerformanceRow) => {
    setDataError(null);
    setMgmtNotice(null);
    try {
      const res = await fetch(`/api/admin/performances/${encodeURIComponent(perf.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as {
        performances?: AdminPerformanceRow[];
        organizers?: AdminOrganizerRow[];
        venues?: ManagedVenue[];
        hasSeededDemosActive?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'حذف اجرا ناموفق بود.');
        return;
      }
      setConfirmDeletePerfId(null);
      applyMgmtPayload(data);
      setMgmtNotice({ type: 'ok', text: `اجرای «${perf.title}» با موفقیت حذف شد.` });
      onPerformancesChanged?.();
      void fetchAnalytics(adminToken, daysWindow);
    } catch {
      setDataError('خطا در ارتباط با سرور هنگام حذف اجرا.');
    }
  };

  const handleDemoAction = async (action: 'clear' | 'restore') => {
    setDemoBusy(true);
    setDataError(null);
    setMgmtNotice(null);
    try {
      const res = await fetch(`/api/admin/demo/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as {
        performances?: AdminPerformanceRow[];
        organizers?: AdminOrganizerRow[];
        venues?: ManagedVenue[];
        hasSeededDemosActive?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'عملیات مدیریت اجراهای نمونه ناموفق بود.');
        return;
      }
      applyMgmtPayload(data);
      setMgmtNotice({
        type: 'ok',
        text:
          action === 'clear'
            ? 'همه اجراهای دمو و نمونه پاک‌سازی شدند. اکنون فقط اجراهای واقعی تعریف‌شده نمایش داده می‌شوند.'
            : 'اجراهای نمونه اولیه مجدداً به سامانه بازگردانده شدند.',
      });
      onPerformancesChanged?.();
      void fetchAnalytics(adminToken, daysWindow);
    } catch {
      setDataError('خطا در ارتباط با سرور.');
    } finally {
      setDemoBusy(false);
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
        venues?: ManagedVenue[];
        hasSeededDemosActive?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setDataError(data.error ?? 'تغییر وضعیت تأیید برگزارکننده ناموفق بود.');
        return;
      }
      applyMgmtPayload(data);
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

  const toggleCategorySeries = useCallback((category: string) => {
    setHiddenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }, []);

  const monthlyCategorySeries = useMemo(() => {
    const breakdown = analytics?.monthlyCategoryBreakdown;
    if (!breakdown) return [];
    const source =
      catSourceMode === 'combined' ? breakdown.bySessionMonth : breakdown.byPurchaseMonth;
    return source.map((m) => ({
      monthKey: m.monthKey,
      label: m.label,
      totalRevenue: m.totalRevenue,
      ...m.byCategory,
    }));
  }, [analytics, catSourceMode]);

  const activeCategorySummaries = useMemo(() => {
    const breakdown = analytics?.monthlyCategoryBreakdown;
    if (!breakdown) return [];
    return catSourceMode === 'combined'
      ? breakdown.categoryTotalsCombined
      : breakdown.categoryTotalsOnline;
  }, [analytics, catSourceMode]);

  const categoryList = analytics?.monthlyCategoryBreakdown?.categories ?? [];
  const lastVisibleCategoryIdx = categoryList.reduce(
    (lastIdx, cat, idx) => (hiddenCategories.has(cat) ? lastIdx : idx),
    -1,
  );
  const hasMonthlyCategoryRevenue = monthlyCategorySeries.some((m) => m.totalRevenue > 0);

  const monthlyAnalysisData = useMemo<{
    bars: MonthlyTotalDatum[];
    monthSlices: PieSliceDatum[];
    categorySlices: PieSliceDatum[];
    totalRevenue: number;
    peakMonth: MonthlyTotalDatum | null;
    averageMonthlyRevenue: number;
  }>(() => {
    const breakdown = analytics?.monthlyCategoryBreakdown;
    if (!breakdown) {
      return {
        bars: [],
        monthSlices: [],
        categorySlices: [],
        totalRevenue: 0,
        peakMonth: null,
        averageMonthlyRevenue: 0,
      };
    }

    const source =
      catSourceMode === 'combined' ? breakdown.bySessionMonth : breakdown.byPurchaseMonth;
    const totalRevenue = source.reduce((sum, m) => sum + m.totalRevenue, 0);
    const maxVal = source.reduce((mx, m) => Math.max(mx, m.totalRevenue), 0);

    const bars: MonthlyTotalDatum[] = source.map((m, idx) => {
      const prevVal = idx > 0 ? source[idx - 1].totalRevenue : 0;
      const growthPct =
        idx > 0 && prevVal > 0 ? ((m.totalRevenue - prevVal) / prevVal) * 100 : null;
      const isPeak = maxVal > 0 && m.totalRevenue === maxVal;
      return {
        monthKey: m.monthKey,
        label: m.label,
        value: m.totalRevenue,
        sharePct: totalRevenue > 0 ? (m.totalRevenue / totalRevenue) * 100 : 0,
        growthPct,
        color: isPeak ? '#D4A34C' : getCategoryColor(idx),
        isPeak,
      };
    });

    const monthSlices: PieSliceDatum[] = bars
      .filter((b) => b.value > 0)
      .map((b) => ({
        name: b.label,
        value: b.value,
        sharePct: b.sharePct,
        color: b.color,
        subtitle: b.isPeak ? 'پرفروش‌ترین ماه دوره' : undefined,
      }));

    const catSource =
      catSourceMode === 'combined'
        ? breakdown.categoryTotalsCombined
        : breakdown.categoryTotalsOnline;
    const catTotal = catSource.reduce((sum, c) => sum + c.revenue, 0);
    const categorySlices: PieSliceDatum[] = catSource
      .filter((c) => c.revenue > 0)
      .map((c) => {
        const idx = breakdown.categories.indexOf(c.category);
        return {
          name: c.category,
          value: c.revenue,
          sharePct: catTotal > 0 ? (c.revenue / catTotal) * 100 : 0,
          color: getCategoryColor(idx >= 0 ? idx : 0),
          subtitle: `${toPersianDigits(c.bookedSeats)} صندلی فروخته‌شده`,
        };
      });

    const peakMonth = bars.find((b) => b.isPeak) ?? null;
    const activeMonthsCount = bars.filter((b) => b.value > 0).length || 1;
    const averageMonthlyRevenue = Math.round(totalRevenue / activeMonthsCount);

    return {
      bars,
      monthSlices,
      categorySlices,
      totalRevenue,
      peakMonth,
      averageMonthlyRevenue,
    };
  }, [analytics, catSourceMode]);

  const toggleRevSort = useCallback((key: 'gross' | 'base' | 'tax' | 'commission' | 'net' | 'seats') => {
    setRevSortKey((prevKey) => {
      if (prevKey === key) {
        setRevSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
        return prevKey;
      }
      setRevSortDir('desc');
      return key;
    });
  }, []);

  const revenueTableData = useMemo(() => {
    const rb = analytics?.revenueBreakdown;
    if (!rb) return null;

    const computedRows = rb.rows.map((r) => {
      const isOnline = revSourceMode === 'online';
      const base = isOnline ? r.onlineBaseSubtotal : r.baseSubtotal;
      const vat6 = isOnline ? r.onlineVatCore6 : r.vatCore6;
      const duties3 = isOnline ? r.onlineDuties3 : r.duties3;
      const tax = isOnline ? r.onlineTaxAmount : r.taxAmount;
      const gross = isOnline ? r.onlineGrossRevenue : r.grossRevenue;
      const seats = isOnline ? r.onlineSeats : r.bookedSeats;
      const commission = Math.round((base * commissionRatePct) / 100);
      const net = Math.max(0, base - commission);
      return {
        performanceId: r.performanceId,
        title: r.title,
        shortTitle: r.shortTitle,
        category: r.category,
        venue: r.venue,
        sessionsCount: r.sessionsCount,
        totalSeats: r.totalSeats,
        ordersCount: r.onlineOrdersCount,
        seats,
        base,
        vat6,
        duties3,
        tax,
        commission,
        net,
        gross,
      };
    });

    const sortedRows = [...computedRows].sort((a, b) => {
      const diff = a[revSortKey] - b[revSortKey];
      return revSortDir === 'desc' ? -diff : diff;
    });

    const totals = computedRows.reduce(
      (acc, r) => ({
        seats: acc.seats + r.seats,
        ordersCount: acc.ordersCount + r.ordersCount,
        totalSeats: acc.totalSeats + r.totalSeats,
        base: acc.base + r.base,
        vat6: acc.vat6 + r.vat6,
        duties3: acc.duties3 + r.duties3,
        tax: acc.tax + r.tax,
        commission: acc.commission + r.commission,
        net: acc.net + r.net,
        gross: acc.gross + r.gross,
      }),
      {
        seats: 0,
        ordersCount: 0,
        totalSeats: 0,
        base: 0,
        vat6: 0,
        duties3: 0,
        tax: 0,
        commission: 0,
        net: 0,
        gross: 0,
      },
    );

    return { rows: sortedRows, totals, vatRatePct: rb.vatRatePct };
  }, [analytics, commissionRatePct, revSortDir, revSortKey, revSourceMode]);

  const handleExportRevenueCsv = useCallback(() => {
    if (!revenueTableData) return;
    const escapeCsvCell = (val: string | number): string => {
      const str = String(val);
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = [
      'عنوان اجرا',
      'سبک',
      'محل اجرا',
      revSourceMode === 'online' ? 'صندلی آنلاین' : 'صندلی رزروشده',
      'فروش پایه (تومان)',
      'مالیات ۶٪ (تومان)',
      'عوارض ۳٪ (تومان)',
      'جمع مالیات ۹٪ (تومان)',
      `کارمزد سامانه ${commissionRatePct}% (تومان)`,
      'خالص برگزارکننده (تومان)',
      'جمع کل دریافتی (تومان)',
    ];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...revenueTableData.rows.map((r) =>
        [
          r.title,
          r.category,
          r.venue,
          r.seats,
          r.base,
          r.vat6,
          r.duties3,
          r.tax,
          r.commission,
          r.net,
          r.gross,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
      [
        'جمع کل',
        '',
        '',
        revenueTableData.totals.seats,
        revenueTableData.totals.base,
        revenueTableData.totals.vat6,
        revenueTableData.totals.duties3,
        revenueTableData.totals.tax,
        revenueTableData.totals.commission,
        revenueTableData.totals.net,
        revenueTableData.totals.gross,
      ]
        .map(escapeCsvCell)
        .join(','),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `revenue-tax-commission-${revSourceMode}-${commissionRatePct}pct.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [commissionRatePct, revSourceMode, revenueTableData]);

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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#141418] p-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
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
                  مدیریت اجراها، سالن‌ها و صندلی‌ها ({toPersianDigits(managedPerformances.length)})
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPerfEditorMode('create');
                  setEditingPerf(null);
                  setPerfEditorOpen(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#D4A34C] px-3.5 py-2 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>تعریف رویداد جدید</span>
              </button>
            </div>

            {adminTab === 'management' ? (
              <div className="space-y-6">
                {mgmtNotice && (
                  <div
                    role={mgmtNotice.type === 'err' ? 'alert' : 'status'}
                    className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                      mgmtNotice.type === 'ok'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    {mgmtNotice.text}
                  </div>
                )}

                {/* Management Sub-Tabs & Action Toolbar */}
                <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#141418] p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMgmtSubTab('shows')}
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        mgmtSubTab === 'shows'
                          ? 'border-[#D4A34C] bg-[#D4A34C]/15 text-[#F2CF88]'
                          : 'border-white/10 bg-[#0E0E11] text-[#B8B2A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      اجراها، کنسرت‌ها و تئاترها ({toPersianDigits(managedPerformances.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMgmtSubTab('venues')}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        mgmtSubTab === 'venues'
                          ? 'border-[#D4A34C] bg-[#D4A34C]/15 text-[#F2CF88]'
                          : 'border-white/10 bg-[#0E0E11] text-[#B8B2A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      <span>سالن‌ها و تعریف صندلی ({toPersianDigits(managedVenues.length)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMgmtSubTab('organizers')}
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        mgmtSubTab === 'organizers'
                          ? 'border-[#D4A34C] bg-[#D4A34C]/15 text-[#F2CF88]'
                          : 'border-white/10 bg-[#0E0E11] text-[#B8B2A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      برگزارکنندگان ({toPersianDigits(managedOrganizers.length)})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasSeededDemosActive ? (
                      <button
                        type="button"
                        disabled={demoBusy}
                        onClick={() => void handleDemoAction('clear')}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{demoBusy ? 'در حال پاک‌سازی...' : 'حذف اجراهای دمو'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={demoBusy}
                        onClick={() => void handleDemoAction('restore')}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-2 text-xs font-medium text-[#F2CF88] transition-colors hover:bg-[#D4A34C]/20 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{demoBusy ? 'در حال بازگردانی...' : 'بازگردانی اجراهای نمونه'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {mgmtSubTab === 'shows' && (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
                      <h4 className="text-sm font-bold text-[#F5F2EB]">
                        همه اجراها، کنسرت‌ها و نمایش‌های سامانه
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setPerfEditorMode('create');
                          setEditingPerf(null);
                          setPerfEditorOpen(true);
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D4A34C] px-3.5 py-1.5 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>تعریف اجرای جدید</span>
                      </button>
                    </div>
                    {managedPerformances.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm font-medium text-[#E5DFD3]">
                          در حال حاضر هیچ اجرایی در سامانه ثبت نیست.
                        </p>
                        <p className="mt-1 text-xs text-[#9E978B]">
                          می‌توانید رویداد جدید (کنسرت، تئاتر، نمایش، فیلم، جشنواره یا مسابقه) تعریف کنید یا کاتالوگ نمونه را بازگردانید.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPerfEditorMode('create');
                            setEditingPerf(null);
                            setPerfEditorOpen(true);
                          }}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#D4A34C] px-4 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>تعریف اولین رویداد</span>
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-right text-xs">
                          <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                            <tr>
                              <th className="px-4 py-3 font-medium">اجرا</th>
                              <th className="px-4 py-3 font-medium">برگزارکننده</th>
                              <th className="px-4 py-3 font-medium">اشغال</th>
                              <th className="px-4 py-3 font-medium">ارزش فروش</th>
                              <th className="px-4 py-3 font-medium">وضعیت فروش</th>
                              <th className="px-4 py-3 font-medium">مدیریت و اقدام</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10">
                            {managedPerformances.map((p) => {
                              const isConfirming = confirmDeletePerfId === p.id;
                              return (
                                <tr key={p.id} className="hover:bg-white/[0.03]">
                                  <td className="px-4 py-3">
                                    <div className="font-medium text-[#F5F2EB]">{p.title}</div>
                                    <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                      {p.category} · {p.venue} · {toPersianDigits(p.sessionsCount)} سانس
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
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPerfEditorMode('edit');
                                          setEditingPerf(p.performance ?? null);
                                          setPerfEditorOpen(true);
                                        }}
                                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-2.5 py-1.5 text-[11px] font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                        <span>ویرایش</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleTogglePerfAdmin(p.id, !p.isActive)}
                                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-2.5 py-1.5 text-[11px] font-medium text-[#E5DFD3] hover:border-[#D4A34C] hover:text-[#D4A34C]"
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
                                      {isConfirming ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => void handleDeletePerfAdmin(p)}
                                            className="shrink-0 whitespace-nowrap rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                                          >
                                            تایید حذف
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeletePerfId(null)}
                                            className="shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-[#141418] px-2 py-1.5 text-[11px] text-[#9E978B]"
                                          >
                                            لغو
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeletePerfId(p.id)}
                                          aria-label={`حذف ${p.title}`}
                                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#141418] px-2 py-1.5 text-[11px] text-[#9E978B] hover:border-rose-500/40 hover:text-rose-300"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {mgmtSubTab === 'venues' && (
                  <VenueSeatManager
                    venues={managedVenues}
                    authToken={adminToken}
                    mode="admin"
                    onUpdated={(payload) => {
                      applyMgmtPayload(payload);
                      onVenuesChanged?.();
                      onPerformancesChanged?.();
                      void fetchAnalytics(adminToken, daysWindow);
                    }}
                  />
                )}

                {mgmtSubTab === 'organizers' && (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                    <div className="border-b border-white/10 px-5 py-4 sm:px-6">
                      <h4 className="text-sm font-bold text-[#F5F2EB]">
                        فهرست برگزارکنندگان کنسرت و نمایش ({toPersianDigits(managedOrganizers.length)})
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
                )}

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

                {/* Dedicated Monthly Sales Analysis (Bar + Donut/Pie Charts) */}
                {analytics.monthlyCategoryBreakdown && (() => {
                  const activeSlices =
                    monthlyPieDimension === 'months'
                      ? monthlyAnalysisData.monthSlices
                      : monthlyAnalysisData.categorySlices;
                  const activeHoveredSlice =
                    hoveredPieIndex !== null && hoveredPieIndex >= 0 && hoveredPieIndex < activeSlices.length
                      ? activeSlices[hoveredPieIndex]
                      : null;

                  return (
                    <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6">
                      <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-[#F5F2EB]">
                            تحلیل فروش ماهانه (نمودار میله‌ای و دایره‌ای)
                          </h3>
                          <p className="mt-1 text-xs text-[#9E978B]">
                            مقایسه حجم فروش ماه‌های دوره و سهم نسبی هر ماه یا سبک اجرا از کل درآمد
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCatSourceMode('combined');
                                setHoveredPieIndex(null);
                              }}
                              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                                catSourceMode === 'combined'
                                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                              }`}
                            >
                              کل فروش (ماه اجرا)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCatSourceMode('online');
                                setHoveredPieIndex(null);
                              }}
                              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                                catSourceMode === 'online'
                                  ? 'bg-[#D4A34C] text-[#0E0E11]'
                                  : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                              }`}
                            >
                              آنلاین (ماه پرداخت)
                            </button>
                          </div>

                          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                            <button
                              type="button"
                              onClick={() => setMonthlyViewMode('both')}
                              className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                monthlyViewMode === 'both'
                                  ? 'bg-white/15 text-[#F5F2EB]'
                                  : 'text-[#9E978B] hover:text-[#F5F2EB]'
                              }`}
                            >
                              ترکیبی
                            </button>
                            <button
                              type="button"
                              onClick={() => setMonthlyViewMode('bar')}
                              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                monthlyViewMode === 'bar'
                                  ? 'bg-white/15 text-[#F5F2EB]'
                                  : 'text-[#9E978B] hover:text-[#F5F2EB]'
                              }`}
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              <span>میله‌ای</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMonthlyViewMode('pie')}
                              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                monthlyViewMode === 'pie'
                                  ? 'bg-white/15 text-[#F5F2EB]'
                                  : 'text-[#9E978B] hover:text-[#F5F2EB]'
                              }`}
                            >
                              <PieChartIcon className="h-3.5 w-3.5" />
                              <span>دایره‌ای</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Compact Summary Strip */}
                      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg border border-white/10 bg-[#0E0E11]/80 px-4 py-3">
                          <div className="text-[11px] text-[#9E978B]">مجموع فروش کل بازه</div>
                          <div className="tabular-nums mt-1 text-base font-bold text-[#F5F2EB]">
                            {formatToman(monthlyAnalysisData.totalRevenue)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-white/10 bg-[#0E0E11]/80 px-4 py-3">
                          <div className="text-[11px] text-[#9E978B]">میانگین ماهانه (ماه‌های فعال)</div>
                          <div className="tabular-nums mt-1 text-base font-bold text-emerald-400">
                            {formatToman(monthlyAnalysisData.averageMonthlyRevenue)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#D4A34C]/25 bg-[#D4A34C]/[0.06] px-4 py-3">
                          <div className="text-[11px] text-[#E5CF9E]">پرفروش‌ترین ماه</div>
                          <div className="mt-1 flex items-baseline justify-between gap-2">
                            <span className="truncate text-sm font-bold text-[#F5F2EB]">
                              {monthlyAnalysisData.peakMonth
                                ? monthlyAnalysisData.peakMonth.label
                                : '—'}
                            </span>
                            {monthlyAnalysisData.peakMonth && (
                              <span className="tabular-nums shrink-0 text-xs font-semibold text-[#D4A34C]">
                                ٪{toPersianDigits(monthlyAnalysisData.peakMonth.sharePct.toFixed(0))}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {monthlyAnalysisData.totalRevenue <= 0 ? (
                        <div className="rounded-lg border border-dashed border-white/10 bg-[#0E0E11]/60 px-4 py-10 text-center text-xs text-[#9E978B]">
                          {catSourceMode === 'online'
                            ? 'هنوز خرید آنلاین جدیدی در ماه‌های اخیر ثبت نشده است؛ با نهایی شدن هر خرید، نمودارهای میله‌ای و دایره‌ای ماهانه به‌صورت زنده به‌روزرسانی می‌شوند.'
                            : 'در حال حاضر فروشی برای ماه‌های فعال ثبت نشده است.'}
                        </div>
                      ) : (
                        <div
                          className={`grid grid-cols-1 gap-6 ${
                            monthlyViewMode === 'both' ? 'lg:grid-cols-12' : ''
                          }`}
                        >
                          {/* Monthly Total Sales Bar Chart */}
                          {monthlyViewMode !== 'pie' && (
                            <div
                              className={`rounded-xl border border-white/10 bg-[#101015] p-4 ${
                                monthlyViewMode === 'both' ? 'lg:col-span-7' : ''
                              }`}
                            >
                              <div className="mb-3 flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#E5DFD3]">
                                  مقایسه میله‌ای مجموع فروش ماهانه
                                </span>
                                <span className="text-[11px] text-[#9E978B]">
                                  طلایی = اوج فروش
                                </span>
                              </div>
                              <div dir="ltr" className="h-[270px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart
                                    data={monthlyAnalysisData.bars}
                                    margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
                                  >
                                    <defs>
                                      <linearGradient id="monthlyPeakBar" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#F0C975" stopOpacity={0.95} />
                                        <stop offset="100%" stopColor="#B88430" stopOpacity={0.85} />
                                      </linearGradient>
                                      <linearGradient id="monthlyNormalBar" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#34D399" stopOpacity={0.9} />
                                        <stop offset="100%" stopColor="#059669" stopOpacity={0.72} />
                                      </linearGradient>
                                    </defs>
                                    <CartesianGrid stroke="rgba(255,255,255,0.07)" strokeDasharray="3 3" vertical={false} />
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
                                      width={56}
                                    />
                                    <Tooltip
                                      cursor={{ fill: 'rgba(212,163,76,0.08)' }}
                                      content={<MonthlySalesBarTooltip />}
                                    />
                                    <Bar
                                      dataKey="value"
                                      radius={[8, 8, 2, 2]}
                                      maxBarSize={54}
                                      animationDuration={550}
                                    >
                                      {monthlyAnalysisData.bars.map((entry) => (
                                        <Cell
                                          key={entry.monthKey}
                                          fill={
                                            entry.isPeak
                                              ? 'url(#monthlyPeakBar)'
                                              : 'url(#monthlyNormalBar)'
                                          }
                                        />
                                      ))}
                                    </Bar>
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                            </div>
                          )}

                          {/* Interactive Monthly / Category Donut Pie Chart */}
                          {monthlyViewMode !== 'bar' && (
                            <div
                              className={`flex flex-col rounded-xl border border-white/10 bg-[#101015] p-4 ${
                                monthlyViewMode === 'both' ? 'lg:col-span-5' : ''
                              }`}
                            >
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#E5DFD3]">
                                  نمودار دایره‌ای سهم فروش
                                </span>
                                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0A0A0E] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMonthlyPieDimension('months');
                                      setHoveredPieIndex(null);
                                    }}
                                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                      monthlyPieDimension === 'months'
                                        ? 'bg-[#D4A34C] text-[#0E0E11]'
                                        : 'text-[#9E978B] hover:text-[#F5F2EB]'
                                    }`}
                                  >
                                    بر اساس ماه
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMonthlyPieDimension('categories');
                                      setHoveredPieIndex(null);
                                    }}
                                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                      monthlyPieDimension === 'categories'
                                        ? 'bg-[#D4A34C] text-[#0E0E11]'
                                        : 'text-[#9E978B] hover:text-[#F5F2EB]'
                                    }`}
                                  >
                                    بر اساس سبک
                                  </button>
                                </div>
                              </div>

                              <div
                                className={`grid flex-1 items-center gap-4 ${
                                  monthlyViewMode === 'pie' ? 'md:grid-cols-12' : 'grid-cols-1'
                                }`}
                              >
                                <div
                                  dir="ltr"
                                  className={`relative h-[220px] w-full ${
                                    monthlyViewMode === 'pie' ? 'md:col-span-6 md:h-[260px]' : ''
                                  }`}
                                >
                                  <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                      <Pie
                                        data={activeSlices}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={62}
                                        outerRadius={90}
                                        paddingAngle={3}
                                        stroke="#101015"
                                        strokeWidth={2}
                                        onMouseEnter={(_, idx) => setHoveredPieIndex(idx)}
                                        onMouseLeave={() => setHoveredPieIndex(null)}
                                        animationDuration={550}
                                      >
                                        {activeSlices.map((slice, idx) => (
                                          <Cell
                                            key={slice.name}
                                            fill={slice.color}
                                            fillOpacity={
                                              hoveredPieIndex === null || hoveredPieIndex === idx
                                                ? 1
                                                : 0.42
                                            }
                                            style={{
                                              cursor: 'pointer',
                                              transition: 'fill-opacity 180ms ease, transform 200ms ease',
                                              transformOrigin: 'center',
                                            }}
                                          />
                                        ))}
                                      </Pie>
                                      <Tooltip content={<MonthlySharePieTooltip />} />
                                    </PieChart>
                                  </ResponsiveContainer>

                                  {/* Center KPI readout inside donut */}
                                  <div
                                    dir="rtl"
                                    className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
                                  >
                                    <span className="max-w-[110px] truncate text-[10px] font-medium text-[#9E978B]">
                                      {activeHoveredSlice ? activeHoveredSlice.name : 'جمع کل فروش'}
                                    </span>
                                    <span className="tabular-nums mt-0.5 text-sm font-bold text-[#F5F2EB]">
                                      {activeHoveredSlice
                                        ? `٪${toPersianDigits(activeHoveredSlice.sharePct.toFixed(1))}`
                                        : formatShortTomanAxis(monthlyAnalysisData.totalRevenue)}
                                    </span>
                                    <span className="tabular-nums mt-0.5 text-[10px] text-[#D4A34C]">
                                      {activeHoveredSlice
                                        ? formatShortTomanAxis(activeHoveredSlice.value)
                                        : 'تومان'}
                                    </span>
                                  </div>
                                </div>

                                <div
                                  className={`space-y-1.5 ${
                                    monthlyViewMode === 'pie' ? 'md:col-span-6' : ''
                                  }`}
                                >
                                  {activeSlices.map((slice, idx) => {
                                    const isActive = hoveredPieIndex === idx;
                                    return (
                                      <button
                                        key={slice.name}
                                        type="button"
                                        onMouseEnter={() => setHoveredPieIndex(idx)}
                                        onMouseLeave={() => setHoveredPieIndex(null)}
                                        onFocus={() => setHoveredPieIndex(idx)}
                                        onBlur={() => setHoveredPieIndex(null)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-right text-[11px] transition-all duration-150 ${
                                          isActive
                                            ? 'border-[#D4A34C]/45 bg-[#D4A34C]/10'
                                            : 'border-white/5 bg-white/[0.02] hover:border-white/15'
                                        }`}
                                      >
                                        <span className="flex min-w-0 items-center gap-2 text-[#E5DFD3]">
                                          <span
                                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                                            style={{ backgroundColor: slice.color }}
                                          />
                                          <span className="truncate font-medium">{slice.name}</span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-2">
                                          <span className="tabular-nums text-[#9E978B]">
                                            {formatShortTomanAxis(slice.value)}
                                          </span>
                                          <span className="tabular-nums w-10 text-left font-semibold text-[#D4A34C]">
                                            ٪{toPersianDigits(slice.sharePct.toFixed(0))}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Sales Performance Breakdown by Category & Month */}
                {analytics.monthlyCategoryBreakdown && (
                  <div className="rounded-xl border border-white/10 bg-[#141418] p-5 sm:p-6">
                    <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[#F5F2EB]">
                          عملکرد فروش و روند درآمد به تفکیک سبک اجرا و ماه
                        </h3>
                        <p className="mt-1 text-xs text-[#9E978B]">
                          مقایسه سهم درآمدی سبک‌های مختلف اجرا در بازه ماهانه (با امکان فیلتر هر سبک روی نمودار)
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                          <button
                            type="button"
                            onClick={() => setCatSourceMode('combined')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              catSourceMode === 'combined'
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            کل فروش (ماه اجرا)
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatSourceMode('online')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              catSourceMode === 'online'
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            آنلاین (ماه پرداخت)
                          </button>
                        </div>

                        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                          <button
                            type="button"
                            onClick={() => setCatChartMode('bar')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              catChartMode === 'bar'
                                ? 'bg-white/15 text-[#F5F2EB]'
                                : 'text-[#9E978B] hover:text-[#F5F2EB]'
                            }`}
                          >
                            ستونی انباشته
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatChartMode('line')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              catChartMode === 'line'
                                ? 'bg-white/15 text-[#F5F2EB]'
                                : 'text-[#9E978B] hover:text-[#F5F2EB]'
                            }`}
                          >
                            روند خطی
                          </button>
                        </div>
                      </div>
                    </div>

                    <div dir="ltr" className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        {catChartMode === 'bar' ? (
                          <BarChart
                            data={monthlyCategorySeries}
                            margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                          >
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
                              width={56}
                            />
                            <Tooltip
                              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                              content={
                                <CategoryMonthlyTooltip
                                  categories={categoryList}
                                  hiddenCategories={hiddenCategories}
                                />
                              }
                            />
                            {categoryList.map((category, idx) =>
                              hiddenCategories.has(category) ? null : (
                                <Bar
                                  key={category}
                                  dataKey={category}
                                  stackId="revenue"
                                  fill={getCategoryColor(idx)}
                                  maxBarSize={56}
                                  radius={
                                    idx === lastVisibleCategoryIdx ? [6, 6, 0, 0] : [0, 0, 0, 0]
                                  }
                                />
                              ),
                            )}
                          </BarChart>
                        ) : (
                          <LineChart
                            data={monthlyCategorySeries}
                            margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                          >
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
                              width={56}
                            />
                            <Tooltip
                              content={
                                <CategoryMonthlyTooltip
                                  categories={categoryList}
                                  hiddenCategories={hiddenCategories}
                                />
                              }
                            />
                            {categoryList.map((category, idx) =>
                              hiddenCategories.has(category) ? null : (
                                <Line
                                  key={category}
                                  type="monotone"
                                  dataKey={category}
                                  stroke={getCategoryColor(idx)}
                                  strokeWidth={2.5}
                                  dot={{ r: 4, fill: getCategoryColor(idx), stroke: '#0E0E11', strokeWidth: 1.5 }}
                                  activeDot={{ r: 6 }}
                                />
                              ),
                            )}
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>

                    {!hasMonthlyCategoryRevenue && (
                      <p className="mt-3 text-center text-xs text-[#9E978B]">
                        {catSourceMode === 'online'
                          ? 'هنوز خرید آنلاین جدیدی در ۶ ماه اخیر ثبت نشده است؛ با ثبت هر خرید، سهم هر سبک به‌صورت زنده در این نمودار نمایش داده می‌شود.'
                          : 'در حال حاضر درآمدی برای سانس‌های فعال ثبت نشده است.'}
                      </p>
                    )}

                    {/* Interactive Category Share & Series Toggle Row */}
                    {activeCategorySummaries.length > 0 && (
                      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
                        {activeCategorySummaries.map((item) => {
                          const colorIdx = categoryList.indexOf(item.category);
                          const color = getCategoryColor(colorIdx >= 0 ? colorIdx : 0);
                          const isHidden = hiddenCategories.has(item.category);
                          return (
                            <button
                              key={item.category}
                              type="button"
                              onClick={() => toggleCategorySeries(item.category)}
                              className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-right transition-colors ${
                                isHidden
                                  ? 'border-white/5 bg-[#0E0E11]/60 opacity-50 hover:opacity-80'
                                  : 'border-white/10 bg-[#191920] hover:border-white/25'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-2 text-[11px]">
                                <span className="flex items-center gap-1.5 font-medium text-[#E5DFD3]">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: color }}
                                  />
                                  <span className="truncate">{item.category}</span>
                                </span>
                                <span className="tabular-nums font-semibold text-[#D4A34C]">
                                  ٪{toPersianDigits(item.sharePct)}
                                </span>
                              </div>
                              <div className="tabular-nums mt-1.5 text-xs font-bold text-[#F5F2EB]">
                                {formatToman(item.revenue)}
                              </div>
                              <div className="tabular-nums mt-0.5 text-[11px] text-[#9E978B]">
                                {toPersianDigits(item.bookedSeats)} صندلی
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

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

                {/* Detailed Revenue Breakdown Table with Tax & Commission Summaries */}
                {revenueTableData && (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#141418]">
                    <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[#F5F2EB]">
                          جدول تفکیک درآمد، مالیات بر ارزش افزوده و کارمزد فروش
                        </h3>
                        <p className="mt-1 text-xs text-[#9E978B]">
                          محاسبه دقیق مبلغ پایه، مالیات (۶٪)، عوارض (۳٪)، کارمزد سامانه و خالص تسویه برگزارکنندگان
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1">
                          <button
                            type="button"
                            onClick={() => setRevSourceMode('combined')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              revSourceMode === 'combined'
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            کل فروش
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevSourceMode('online')}
                            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              revSourceMode === 'online'
                                ? 'bg-[#D4A34C] text-[#0E0E11]'
                                : 'text-[#B8B2A6] hover:text-[#F5F2EB]'
                            }`}
                          >
                            آنلاین
                          </button>
                        </div>

                        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E0E11] p-1 text-xs">
                          <span className="px-2 text-[#9E978B]">کارمزد:</span>
                          {[3, 5, 7, 10].map((rate) => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => setCommissionRatePct(rate)}
                              className={`tabular-nums shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                                commissionRatePct === rate
                                  ? 'bg-white/15 text-[#D4A34C]'
                                  : 'text-[#9E978B] hover:text-[#F5F2EB]'
                              }`}
                            >
                              ٪{toPersianDigits(rate)}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={handleExportRevenueCsv}
                          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1D1D24] px-3 py-1.5 text-xs font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>خروجی CSV</span>
                        </button>
                      </div>
                    </div>

                    {/* Tax & Commission Summary Strip */}
                    <div className="grid grid-cols-2 gap-3 border-b border-white/10 bg-[#111116] px-5 py-4 sm:px-6 lg:grid-cols-4">
                      <div className="rounded-lg border border-white/10 bg-[#17171E] px-3.5 py-3">
                        <div className="text-[11px] text-[#9E978B]">فروش پایه (قبل از مالیات)</div>
                        <div className="tabular-nums mt-1.5 text-sm font-bold text-[#F5F2EB]">
                          {formatToman(revenueTableData.totals.base)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-[#17171E] px-3.5 py-3">
                        <div className="text-[11px] text-[#9E978B]">
                          مالیات و عوارض (٪{toPersianDigits(revenueTableData.vatRatePct)})
                        </div>
                        <div className="tabular-nums mt-1.5 text-sm font-bold text-amber-300">
                          {formatToman(revenueTableData.totals.tax)}
                        </div>
                        <div className="tabular-nums mt-0.5 text-[10px] text-[#9E978B]">
                          ۶٪: {formatToman(revenueTableData.totals.vat6)} · ۳٪:{' '}
                          {formatToman(revenueTableData.totals.duties3)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-[#17171E] px-3.5 py-3">
                        <div className="text-[11px] text-[#9E978B]">
                          کارمزد سامانه (٪{toPersianDigits(commissionRatePct)})
                        </div>
                        <div className="tabular-nums mt-1.5 text-sm font-bold text-sky-300">
                          {formatToman(revenueTableData.totals.commission)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-3">
                        <div className="text-[11px] text-emerald-200/80">
                          خالص تسویه برگزارکنندگان
                        </div>
                        <div className="tabular-nums mt-1.5 text-sm font-bold text-emerald-300">
                          {formatToman(revenueTableData.totals.net)}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[920px] text-right text-xs">
                        <thead className="border-b border-white/10 bg-[#191920] text-[#9E978B]">
                          <tr>
                            <th className="px-4 py-3 font-medium">اجرا و سبک</th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('seats')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>صندلی</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('base')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>فروش پایه</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="px-4 py-3 font-medium">مالیات (۶٪)</th>
                            <th className="px-4 py-3 font-medium">عوارض (۳٪)</th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('tax')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>جمع مالیات</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('commission')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>کارمزد (٪{toPersianDigits(commissionRatePct)})</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('net')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>خالص برگزارکننده</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="px-4 py-3 font-medium">
                              <button
                                type="button"
                                onClick={() => toggleRevSort('gross')}
                                className="inline-flex items-center gap-1 hover:text-[#F5F2EB]"
                              >
                                <span>جمع کل دریافتی</span>
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {revenueTableData.rows.map((row) => (
                            <tr key={row.performanceId} className="hover:bg-white/[0.03]">
                              <td className="px-4 py-3">
                                <div className="max-w-[220px] truncate font-medium text-[#F5F2EB]">
                                  {row.shortTitle}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#9E978B]">
                                  {row.category} · {row.venue}
                                </div>
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#D0C9BC]">
                                {toPersianDigits(row.seats)}
                                {revSourceMode === 'combined' && (
                                  <span className="text-[#7A756B]">
                                    {' '}
                                    / {toPersianDigits(row.totalSeats)}
                                  </span>
                                )}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#E5DFD3]">
                                {formatToman(row.base)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#B8B2A6]">
                                {formatToman(row.vat6)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#B8B2A6]">
                                {formatToman(row.duties3)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-medium text-amber-300">
                                {formatToman(row.tax)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-medium text-sky-300">
                                {formatToman(row.commission)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-emerald-300">
                                {formatToman(row.net)}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-4 py-3 font-bold text-[#F5F2EB]">
                                {formatToman(row.gross)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 border-[#D4A34C]/40 bg-[#1A1A22] font-bold">
                          <tr>
                            <td className="px-4 py-3.5 text-[#D4A34C]">جمع کل</td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#F5F2EB]">
                              {toPersianDigits(revenueTableData.totals.seats)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#F5F2EB]">
                              {formatToman(revenueTableData.totals.base)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#D0C9BC]">
                              {formatToman(revenueTableData.totals.vat6)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#D0C9BC]">
                              {formatToman(revenueTableData.totals.duties3)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-amber-300">
                              {formatToman(revenueTableData.totals.tax)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-sky-300">
                              {formatToman(revenueTableData.totals.commission)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-emerald-300">
                              {formatToman(revenueTableData.totals.net)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#D4A34C]">
                              {formatToman(revenueTableData.totals.gross)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {revSourceMode === 'online' && revenueTableData.totals.gross === 0 && (
                      <p className="border-t border-white/10 px-5 py-3 text-center text-xs text-[#9E978B]">
                        هنوز سفارش آنلاین جدیدی ثبت نشده است؛ با تکمیل هر خرید اینترنتی، مبالغ پایه، مالیات و کارمزد به‌صورت لحظه‌ای محاسبه می‌شوند.
                      </p>
                    )}
                  </div>
                )}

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

            <PerformanceEditorModal
              isOpen={perfEditorOpen}
              mode={perfEditorMode}
              role="admin"
              authToken={adminToken}
              venues={managedVenues}
              initialPerformance={editingPerf}
              onClose={() => setPerfEditorOpen(false)}
              onSaved={(payload) => {
                applyMgmtPayload(payload);
                setMgmtNotice({
                  type: 'ok',
                  text:
                    perfEditorMode === 'edit'
                      ? 'مشخصات، سانس‌ها و چیدمان صندلی اجرا با موفقیت ویرایش شد.'
                      : 'اجرای جدید با موفقیت ثبت شد و بلیط‌فروشی آن در سایت فعال گردید.',
                });
                onPerformancesChanged?.();
                void fetchAnalytics(adminToken, daysWindow);
              }}
            />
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
