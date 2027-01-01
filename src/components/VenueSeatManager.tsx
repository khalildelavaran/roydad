import { useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Grid3x3,
  LayoutGrid,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_SEAT_LAYOUT,
  getSeatLayoutMetrics,
  normalizeSeatLayout,
  toPersianDigits,
} from '../data/performances.ts';
import type { ManagedVenue, SeatLayoutConfig } from '../types/ticket.ts';
import { SeatLayoutConfigurator } from './SeatLayoutConfigurator.tsx';

interface VenueSeatManagerProps {
  venues: ManagedVenue[];
  authToken: string;
  mode: 'admin' | 'organizer';
  onUpdated: (payload: {
    venues?: ManagedVenue[];
    performances?: unknown[];
    organizers?: unknown[];
    overview?: unknown;
    hasSeededDemosActive?: boolean;
  }) => void;
}

const CITY_PRESETS: Record<string, { region: string; lat: number; lng: number }> = {
  تهران: { region: 'تهران', lat: 35.6989, lng: 51.4094 },
  اصفهان: { region: 'اصفهان', lat: 32.6546, lng: 51.668 },
  شیراز: { region: 'فارس', lat: 29.5918, lng: 52.5837 },
  مشهد: { region: 'خراسان رضوی', lat: 36.2972, lng: 59.6067 },
  تبریز: { region: 'آذربایجان شرقی', lat: 38.0962, lng: 46.2738 },
  کرج: { region: 'البرز', lat: 35.84, lng: 50.9391 },
};

interface VenueFormState {
  name: string;
  city: string;
  region: string;
  district: string;
  address: string;
  hallsText: string;
  summary: string;
  accessibility: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  seatLayout: SeatLayoutConfig;
  applyLayoutToShows: boolean;
}

function createInitialForm(venue?: ManagedVenue | null): VenueFormState {
  if (venue) {
    return {
      name: venue.name,
      city: venue.city,
      region: venue.region,
      district: venue.district,
      address: venue.address,
      hallsText: venue.halls.join('، '),
      summary: venue.summary,
      accessibility: venue.accessibility,
      postalCode: venue.postalCode || '1133913111',
      latitude: venue.latitude,
      longitude: venue.longitude,
      seatLayout: normalizeSeatLayout(venue.seatLayout),
      applyLayoutToShows: true,
    };
  }
  return {
    name: '',
    city: 'تهران',
    region: 'تهران',
    district: '',
    address: '',
    hallsText: 'سالن اصلی، سالن VIP',
    summary: '',
    accessibility: 'دسترسی آسانسور، مسیر ویلچر و پارکینگ عمومی',
    postalCode: '1133913111',
    latitude: 35.6989,
    longitude: 51.4094,
    seatLayout: normalizeSeatLayout(DEFAULT_SEAT_LAYOUT),
    applyLayoutToShows: false,
  };
}

export function VenueSeatManager({
  venues,
  authToken,
  mode,
  onUpdated,
}: VenueSeatManagerProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<ManagedVenue | null>(null);
  const [form, setForm] = useState<VenueFormState>(() => createInitialForm());
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const basePath = mode === 'admin' ? '/api/admin/venues' : '/api/organizer/venues';

  const filteredVenues = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return venues;
    return venues.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.city.toLowerCase().includes(q) ||
        v.halls.some((h) => h.toLowerCase().includes(q)),
    );
  }, [venues, search]);

  const openCreateModal = () => {
    setEditingVenue(null);
    setForm(createInitialForm());
    setFeedback(null);
    setModalOpen(true);
  };

  const openEditModal = (venue: ManagedVenue) => {
    setEditingVenue(venue);
    setForm(createInitialForm(venue));
    setFeedback(null);
    setModalOpen(true);
  };

  const handleCitySelect = (cityName: string) => {
    const preset = CITY_PRESETS[cityName];
    setForm((prev) => ({
      ...prev,
      city: cityName,
      region: preset ? preset.region : prev.region || cityName,
      latitude: preset ? preset.lat : prev.latitude,
      longitude: preset ? preset.lng : prev.longitude,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const endpoint = editingVenue
        ? `${basePath}/${encodeURIComponent(editingVenue.id)}`
        : basePath;
      const method = editingVenue ? 'PUT' : 'POST';
      const halls = form.hallsText
        .split(/[،,\n]/)
        .map((h) => h.trim())
        .filter(Boolean);
      const metrics = getSeatLayoutMetrics(form.seatLayout);

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: form.name,
          city: form.city,
          region: form.region || form.city,
          district: form.district || form.city,
          address: form.address,
          halls,
          hallsText: form.hallsText,
          summary: form.summary,
          accessibility: form.accessibility,
          postalCode: form.postalCode,
          latitude: form.latitude,
          longitude: form.longitude,
          capacity: metrics.totalSeats,
          seatLayout: form.seatLayout,
          applyLayoutToShows: editingVenue ? form.applyLayoutToShows : false,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        venues?: ManagedVenue[];
        performances?: unknown[];
        organizers?: unknown[];
        overview?: unknown;
        hasSeededDemosActive?: boolean;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'ذخیره اطلاعات سالن ناموفق بود.' });
        return;
      }
      onUpdated(data);
      setModalOpen(false);
      setFeedback({
        type: 'ok',
        text: editingVenue
          ? `چیدمان صندلی و مشخصات «${form.name}» بروزرسانی شد.`
          : `سالن جدید «${form.name}» با ظرفیت ${toPersianDigits(metrics.totalSeats)} صندلی ثبت شد.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'ارتباط با سرور برای ذخیره سالن برقرار نشد.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVenue = async (venue: ManagedVenue) => {
    if (mode !== 'admin') return;
    setDeletingId(venue.id);
    setFeedback(null);
    try {
      const res = await fetch(`${basePath}/${encodeURIComponent(venue.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        error?: string;
        venues?: ManagedVenue[];
        performances?: unknown[];
        organizers?: unknown[];
        hasSeededDemosActive?: boolean;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'حذف سالن ناموفق بود.' });
        return;
      }
      setConfirmDeleteId(null);
      onUpdated(data);
      setFeedback({ type: 'ok', text: `سالن «${venue.name}» از فهرست سالن‌ها حذف شد.` });
    } catch {
      setFeedback({ type: 'err', text: 'خطا در ارتباط با سرور هنگام حذف سالن.' });
    } finally {
      setDeletingId(null);
    }
  };

  const liveMetrics = useMemo(() => getSeatLayoutMetrics(form.seatLayout), [form.seatLayout]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#141418] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-bold text-[#F5F2EB]">
            مدیریت سالن‌ها و تعریف چیدمان صندلی هر سالن
          </h4>
          <p className="mt-1 text-xs text-[#9E978B]">
            سالن جدید تعریف کنید یا تعداد ردیف، ستون و بلوک‌های صندلی هر سالن را تنظیم نمایید تا هنگام ثبت کنسرت و تئاتر به‌طور خودکار اعمال شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A756B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی نام سالن یا شهر..."
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] py-2 pl-3 pr-8 text-xs text-[#F5F2EB] placeholder:text-[#6B665D] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D4A34C] px-3.5 py-2 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>افزودن سالن جدید</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filteredVenues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#141418] p-8 text-center">
          <Building2 className="mx-auto h-8 w-8 text-[#D4A34C]" />
          <p className="mt-3 text-xs font-medium text-[#E5DFD3]">
            سالنی مطابق جستجو یافت نشد یا هنوز سالنی ثبت نشده است.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D4A34C] px-4 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>تعریف اولین سالن</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredVenues.map((venue) => {
            const metrics = getSeatLayoutMetrics(venue.seatLayout);
            const isConfirmingDelete = confirmDeleteId === venue.id;
            return (
              <article
                key={venue.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#16161B] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h5 className="truncate text-sm font-bold text-[#F5F2EB]">{venue.name}</h5>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9E978B]">
                        <span className="inline-flex items-center gap-1 text-[#D4A34C]">
                          <MapPin className="h-3 w-3" />
                          <span>{venue.city}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{venue.district || venue.address}</span>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-xs font-semibold text-[#E5BA68]">
                      {toPersianDigits(metrics.totalSeats)} صندلی
                    </span>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#B8B2A6]">
                    {venue.summary}
                  </p>

                  <div className="mt-3 space-y-1.5 border-y border-white/10 py-3 text-[11px] text-[#C8C1B4]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9E978B]">تالارهای زیرمجموعه:</span>
                      <span className="truncate font-medium text-[#F5F2EB]">
                        {venue.halls.join('، ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9E978B]">چیدمان صندلی پیش‌فرض:</span>
                      <span className="tabular-nums inline-flex items-center gap-1.5 font-medium text-[#F2CF88]">
                        {metrics.isBlockMode ? (
                          <>
                            <LayoutGrid className="h-3.5 w-3.5" />
                            <span>
                              بلوکی ({toPersianDigits(metrics.blockCount)} بلوک ·{' '}
                              {toPersianDigits(metrics.totalSeats)} صندلی)
                            </span>
                          </>
                        ) : (
                          <>
                            <Grid3x3 className="h-3.5 w-3.5" />
                            <span>
                              {toPersianDigits(metrics.layout.rows)} ردیف ×{' '}
                              {toPersianDigits(metrics.maxColumns)} ستون
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="tabular-nums flex items-center justify-between gap-2 text-[10px] text-[#9E978B]">
                      <span>تراز صندلی‌ها:</span>
                      <span>
                        ویژه {toPersianDigits(metrics.tierCounts.vip)} · همکف{' '}
                        {toPersianDigits(metrics.tierCounts.standard)} · بالکن{' '}
                        {toPersianDigits(metrics.tierCounts.balcony)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(venue)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1E1E26] px-3 py-1.5 text-xs font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>ویرایش سالن و تعریف صندلی</span>
                  </button>

                  {mode === 'admin' && (
                    isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === venue.id}
                          onClick={() => void handleDeleteVenue(venue)}
                          className="shrink-0 whitespace-nowrap rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                        >
                          {deletingId === venue.id ? 'حذف...' : 'تایید حذف'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-[#141418] px-2.5 py-1.5 text-[11px] text-[#B8B2A6]"
                        >
                          انصراف
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(venue.id)}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#141418] px-2.5 py-1.5 text-[11px] text-[#9E978B] transition-colors hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Venue + Seat Configurator Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingVenue ? 'ویرایش سالن و تعریف صندلی' : 'افزودن سالن جدید'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h4 className="text-base font-bold text-[#F5F2EB]">
                  {editingVenue
                    ? `ویرایش سالن و صندلی‌ها: ${editingVenue.name}`
                    : 'تعریف سالن جدید و چیدمان صندلی'}
                </h4>
                <p className="mt-0.5 text-xs text-[#9E978B]">
                  ظرفیت محاسبه‌شده از نقشه صندلی: {toPersianDigits(liveMetrics.totalSeats)} صندلی
                  {liveMetrics.isBlockMode
                    ? ` (${toPersianDigits(liveMetrics.blockCount)} بلوک)`
                    : ` (${toPersianDigits(liveMetrics.layout.rows)} ردیف)`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن"
                className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10 hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback?.type === 'err' && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
              >
                {feedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">نام تالار یا سالن</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="مثلاً تالار فرهنگ یا سالن ارکیده"
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-[#D0C9BC]">شهر</label>
                  <div className="flex flex-wrap gap-1">
                    {Object.keys(CITY_PRESETS).map((cityName) => (
                      <button
                        key={cityName}
                        type="button"
                        onClick={() => handleCitySelect(cityName)}
                        className={`rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                          form.city === cityName
                            ? 'bg-[#D4A34C] font-semibold text-[#0E0E11]'
                            : 'bg-[#1D1D24] text-[#9E978B] hover:text-[#F5F2EB]'
                        }`}
                      >
                        {cityName}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">
                  نام تالارهای داخلی (با ویرگول جدا کنید)
                </label>
                <input
                  type="text"
                  required
                  value={form.hallsText}
                  onChange={(e) => setForm((p) => ({ ...p, hallsText: e.target.value }))}
                  placeholder="سالن اصلی، تالار بلک‌باکس، تالار شماره ۲"
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D0C9BC]">محله / محدوده</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))}
                  placeholder="مثلاً خیابان حافظ یا سعادت‌آباد"
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[#D0C9BC]">نشانی کامل</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="نشانی دقیق برای نمایش در نقشه و اسکیما سئو"
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[#D0C9BC]">معرفی و امکانات سالن</label>
                <textarea
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="توضیح آکوستیک، نوع اجراهای مناسب و امکانات دسترسی..."
                  className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <SeatLayoutConfigurator
                  title="تعریف صندلی، ردیف، ستون و بلوک‌های این سالن"
                  subtitle="این چیدمان به‌عنوان نقشه صندلی پیش‌فرض برای کنسرت‌ها و نمایش‌های این سالن ذخیره می‌شود."
                  value={form.seatLayout}
                  onChange={(next) => setForm((p) => ({ ...p, seatLayout: next }))}
                  compact
                />
              </div>

              {editingVenue && (
                <label className="sm:col-span-2 flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/10 bg-[#0E0E11] px-3.5 py-2.5 text-xs text-[#D0C9BC]">
                  <input
                    type="checkbox"
                    checked={form.applyLayoutToShows}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, applyLayoutToShows: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#D4A34C]"
                  />
                  <span>
                    اعمال چیدمان جدید صندلی روی اجراهای فعلی ثبت‌شده در «{editingVenue.name}»
                  </span>
                </label>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-white/15 bg-[#1C1C23] px-4 py-2 text-xs font-medium text-[#E5DFD3]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#D4A34C] px-5 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A] disabled:opacity-60"
              >
                {saving
                  ? 'در حال ذخیره...'
                  : editingVenue
                    ? 'ذخیره تغییرات سالن'
                    : 'ثبت سالن و چیدمان صندلی'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
