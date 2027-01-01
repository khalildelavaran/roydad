import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CalendarPlus,
  Drama,
  Film,
  Music2,
  Plus,
  Sparkles,
  Theater,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  BANNER_CATALOG,
  DEFAULT_SEAT_LAYOUT,
  buildPerformanceImageAlt,
  getSeatLayoutMetrics,
  normalizeSeatLayout,
  resolveSubjectBanner,
  toPersianDigits,
} from '../data/performances.ts';
import type { ManagedVenue, Performance, SeatLayoutConfig } from '../types/ticket.ts';
import { SeatLayoutConfigurator } from './SeatLayoutConfigurator.tsx';

interface PerformanceEditorModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  role: 'admin' | 'organizer';
  authToken: string;
  venues: ManagedVenue[];
  initialPerformance?: Performance | null;
  onClose: () => void;
  onSaved: (payload: {
    performance?: Performance;
    performances?: unknown[];
    organizers?: unknown[];
    venues?: ManagedVenue[];
    overview?: unknown;
    hasSeededDemosActive?: boolean;
  }) => void;
}

interface SessionDraft {
  id: string;
  dateLabel: string;
  timeLabel: string;
}

interface EventTypePreset {
  id: 'concert' | 'theater' | 'show' | 'film' | 'festival' | 'competition';
  label: string;
  category: string;
  maestroLabel: string;
  maestroPlaceholder: string;
  titlePlaceholder: string;
}

const EVENT_TYPE_PRESETS: EventTypePreset[] = [
  {
    id: 'concert',
    label: 'کنسرت',
    category: 'کنسرت موسیقی',
    maestroLabel: 'خواننده / سرپرست گروه',
    maestroPlaceholder: 'مثلاً علیرضا قربانی یا ارکستر فیلارمونیک',
    titlePlaceholder: 'مثلاً کنسرت بزرگ شب‌های تهران',
  },
  {
    id: 'theater',
    label: 'تئاتر',
    category: 'تئاتر صحنه‌ای',
    maestroLabel: 'کارگردان و نویسنده',
    maestroPlaceholder: 'مثلاً نام کارگردان نمایش',
    titlePlaceholder: 'مثلاً تئاتر صحنه‌ای شهرزاد و آینه',
  },
  {
    id: 'show',
    label: 'نمایش',
    category: 'نمایش و پرفورمنس',
    maestroLabel: 'کارگردان / مجری صحنه',
    maestroPlaceholder: 'نام گروه نمایشی یا مجری',
    titlePlaceholder: 'مثلاً نمایش کمدی و پرفورمنس شب زنده',
  },
  {
    id: 'film',
    label: 'فیلم',
    category: 'اکران فیلم و سینما',
    maestroLabel: 'کارگردان و تهیه‌کننده',
    maestroPlaceholder: 'نام کارگردان فیلم',
    titlePlaceholder: 'مثلاً اکران ویژه فیلم مستند یا سینمایی',
  },
  {
    id: 'festival',
    label: 'جشنواره',
    category: 'جشنواره هنری',
    maestroLabel: 'دبیر جشنواره / مجری',
    maestroPlaceholder: 'نام دبیر یا موسسه برگزارکننده',
    titlePlaceholder: 'مثلاً جشنواره موسیقی و هنرهای صحنه‌ای پارس',
  },
  {
    id: 'competition',
    label: 'مسابقه',
    category: 'مسابقه و رقابت',
    maestroLabel: 'برگزارکننده / تیم‌های حاضر',
    maestroPlaceholder: 'مثلاً فدراسیون یا نام تیم‌ها',
    titlePlaceholder: 'مثلاً فینال مسابقه یا رقابت بزرگ سالن',
  },
];

function parseDurationMinutes(durationStr?: string, fallback = 95): string {
  if (!durationStr) return String(fallback);
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const normalized = durationStr.replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)));
  const m = /\d+/.exec(normalized);
  if (!m) return String(fallback);
  const n = Number(m[0]);
  return n >= 30 && n <= 300 ? String(n) : String(fallback);
}

function detectEventTypeId(category?: string): EventTypePreset['id'] {
  if (!category) return 'concert';
  if (/فیلم|سینما|اکران|مستند/.test(category)) return 'film';
  if (/مسابقه|رقابت|تورنمنت|ورزش|جام/.test(category)) return 'competition';
  if (/جشنواره|فستیوال|همایش/.test(category)) return 'festival';
  if (/تئاتر/.test(category)) return 'theater';
  if (/نمایش|پرفورمنس|کمدی|استندآپ/.test(category)) return 'show';
  return 'concert';
}

export function PerformanceEditorModal({
  isOpen,
  mode,
  role,
  authToken,
  venues,
  initialPerformance,
  onClose,
  onSaved,
}: PerformanceEditorModalProps) {
  const defaultVenue = venues[0];

  const [eventTypeId, setEventTypeId] = useState<EventTypePreset['id']>('concert');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState(EVENT_TYPE_PRESETS[0].category);
  const [selectedVenueId, setSelectedVenueId] = useState<string>(defaultVenue?.id ?? '__custom__');
  const [venueName, setVenueName] = useState(defaultVenue?.name ?? 'تالار وحدت');
  const [hallName, setHallName] = useState(defaultVenue?.halls?.[0] ?? 'سالن اصلی');
  const [directorOrMaestro, setDirectorOrMaestro] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('95');
  const [description, setDescription] = useState('');
  const [vipPrice, setVipPrice] = useState('1600000');
  const [standardPrice, setStandardPrice] = useState('1100000');
  const [balconyPrice, setBalconyPrice] = useState('720000');
  const [sessions, setSessions] = useState<SessionDraft[]>([
    { id: 's1', dateLabel: 'جمعه ۲ بهمن ۱۴۰۵', timeLabel: '21:00' },
  ]);
  const [bannerUrl, setBannerUrl] = useState(resolveSubjectBanner('کنسرت پاپ').url);
  const [bannerAlt, setBannerAlt] = useState('');
  const [bannerTouched, setBannerTouched] = useState(false);
  const [altTouched, setAltTouched] = useState(false);
  const [seatLayout, setSeatLayout] = useState<SeatLayoutConfig>(
    normalizeSeatLayout(defaultVenue?.seatLayout ?? DEFAULT_SEAT_LAYOUT),
  );
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setUploadNotice(null);

    if (mode === 'edit' && initialPerformance) {
      const matchedVenue = venues.find((v) => v.name === initialPerformance.venue);
      setEventTypeId(detectEventTypeId(initialPerformance.category));
      setTitle(initialPerformance.title);
      setSubtitle(initialPerformance.subtitle || '');
      setCategory(initialPerformance.category);
      setSelectedVenueId(matchedVenue ? matchedVenue.id : '__custom__');
      setVenueName(initialPerformance.venue);
      setHallName(initialPerformance.hallName || matchedVenue?.halls?.[0] || 'سالن اصلی');
      setDirectorOrMaestro(initialPerformance.directorOrMaestro || '');
      setDurationMinutes(
        parseDurationMinutes(
          initialPerformance.duration,
          initialPerformance.sessions[0]?.durationMinutes ?? 95,
        ),
      );
      setDescription(initialPerformance.description || '');
      setVipPrice(String(initialPerformance.pricing.vip));
      setStandardPrice(String(initialPerformance.pricing.standard));
      setBalconyPrice(String(initialPerformance.pricing.balcony));
      setSessions(
        initialPerformance.sessions.length > 0
          ? initialPerformance.sessions.map((s) => ({
              id: s.id,
              dateLabel: s.dateLabel,
              timeLabel: s.timeLabel,
            }))
          : [{ id: 's1', dateLabel: initialPerformance.dateLabel, timeLabel: initialPerformance.timeLabel }],
      );
      setBannerUrl(initialPerformance.bannerUrl);
      setBannerAlt(initialPerformance.bannerAlt || '');
      setBannerTouched(true);
      setAltTouched(Boolean(initialPerformance.bannerAlt));
      setSeatLayout(normalizeSeatLayout(initialPerformance.seatLayout ?? matchedVenue?.seatLayout));
      setIsActive(initialPerformance.isActive);
      return;
    }

    const firstVenue = venues[0];
    setEventTypeId('concert');
    setTitle('');
    setSubtitle('');
    setCategory(EVENT_TYPE_PRESETS[0].category);
    setSelectedVenueId(firstVenue ? firstVenue.id : '__custom__');
    setVenueName(firstVenue?.name ?? 'تالار وحدت');
    setHallName(firstVenue?.halls?.[0] ?? 'سالن اصلی');
    setDirectorOrMaestro('');
    setDurationMinutes('95');
    setDescription('');
    setVipPrice('1600000');
    setStandardPrice('1100000');
    setBalconyPrice('720000');
    setSessions([{ id: 's1', dateLabel: 'جمعه ۲ بهمن ۱۴۰۵', timeLabel: '21:00' }]);
    setBannerUrl(resolveSubjectBanner('پاپ و تلفیقی').url);
    setBannerAlt('');
    setBannerTouched(false);
    setAltTouched(false);
    setSeatLayout(normalizeSeatLayout(firstVenue?.seatLayout ?? DEFAULT_SEAT_LAYOUT));
    setIsActive(true);
  }, [isOpen, mode, initialPerformance, venues]);

  const activePreset = useMemo(
    () => EVENT_TYPE_PRESETS.find((p) => p.id === eventTypeId) ?? EVENT_TYPE_PRESETS[0],
    [eventTypeId],
  );

  const selectedVenue = useMemo(
    () => (selectedVenueId !== '__custom__' ? venues.find((v) => v.id === selectedVenueId) : undefined),
    [selectedVenueId, venues],
  );

  const layoutMetrics = useMemo(() => getSeatLayoutMetrics(seatLayout), [seatLayout]);

  if (!isOpen) return null;

  const handleSelectEventPreset = (preset: EventTypePreset) => {
    setEventTypeId(preset.id);
    setCategory(preset.category);
    if (!bannerTouched) {
      setBannerUrl(resolveSubjectBanner(title, preset.category).url);
    }
  };

  const handleSelectVenue = (nextVenueId: string) => {
    setSelectedVenueId(nextVenueId);
    if (nextVenueId === '__custom__') return;
    const v = venues.find((item) => item.id === nextVenueId);
    if (!v) return;
    setVenueName(v.name);
    setHallName(v.halls?.[0] ?? `سالن اصلی ${v.name}`);
    setSeatLayout(normalizeSeatLayout(v.seatLayout));
  };

  const handleAddSession = () => {
    if (sessions.length >= 8) return;
    const nextIdx = sessions.length + 1;
    const last = sessions[sessions.length - 1];
    setSessions((prev) => [
      ...prev,
      {
        id: `s${nextIdx}`,
        dateLabel: last?.dateLabel || 'شنبه ۳ بهمن ۱۴۰۵',
        timeLabel: last?.timeLabel === '21:00' ? '18:30' : '21:00',
      },
    ]);
  };

  const handleUpdateSession = (idx: number, patch: Partial<SessionDraft>) => {
    setSessions((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleRemoveSession = (idx: number) => {
    if (sessions.length <= 1) return;
    setSessions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadBannerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('فقط تصاویر با فرمت JPG، PNG یا WebP مجاز هستند.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('حداکثر حجم مجاز برای پوستر رویداد ۵ مگابایت است.');
      return;
    }

    setUploadingBanner(true);
    setErrorMsg(null);
    setUploadNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/uploads/banner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          dataUrl,
          filename: file.name,
          title,
          category,
          venue: venueName,
          hallName,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        url?: string;
        suggestedAlt?: string;
      };
      if (!res.ok || !data.url) {
        setErrorMsg(data.error ?? 'آپلود تصویر با خطا مواجه شد.');
        return;
      }

      setBannerUrl(data.url);
      setBannerTouched(true);
      if (!altTouched && data.suggestedAlt) {
        setBannerAlt(data.suggestedAlt);
      }
      setUploadNotice('تصویر اختصاصی با نام سئویی و متن جایگزین هوشمند ثبت شد.');
    } catch {
      setErrorMsg('خطا در ارسال تصویر به سرور.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const cleanSessions = sessions
        .map((s, idx) => ({
          id: s.id || `s${idx + 1}`,
          dateLabel: s.dateLabel.trim(),
          timeLabel: s.timeLabel.trim() || '21:00',
        }))
        .filter((s) => s.dateLabel.length > 0);

      if (cleanSessions.length === 0) {
        setErrorMsg('حداقل یک سانس با تاریخ معتبر وارد کنید.');
        setSubmitting(false);
        return;
      }

      const computedAlt =
        bannerAlt.trim() ||
        buildPerformanceImageAlt({
          title,
          category,
          venue: venueName,
          hallName,
          bannerUrl,
        });

      const baseEndpoint =
        role === 'admin' ? '/api/admin/performances' : '/api/organizer/performances';
      const endpoint =
        mode === 'edit' && initialPerformance
          ? `${baseEndpoint}/${encodeURIComponent(initialPerformance.id)}`
          : baseEndpoint;

      const res = await fetch(endpoint, {
        method: mode === 'edit' ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title,
          subtitle,
          category,
          venueId: selectedVenue?.id ?? '',
          venue: venueName,
          hallName,
          directorOrMaestro,
          description,
          durationMinutes: Number(durationMinutes) || 95,
          dateLabel: cleanSessions[0].dateLabel,
          timeLabel: cleanSessions[0].timeLabel,
          sessions: cleanSessions,
          vipPrice: Number(vipPrice),
          standardPrice: Number(standardPrice),
          balconyPrice: Number(balconyPrice),
          bannerUrl,
          bannerAlt: computedAlt,
          seatLayout,
          isActive,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        performance?: Performance;
        performances?: unknown[];
        organizers?: unknown[];
        venues?: ManagedVenue[];
        overview?: unknown;
        hasSeededDemosActive?: boolean;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'ذخیره اطلاعات اجرا ناموفق بود.');
        return;
      }

      onSaved(data);
      onClose();
    } catch {
      setErrorMsg('ارتباط با سرور برقرار نشد.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'edit' ? 'ویرایش اجرا' : 'تعریف کنسرت، نمایش یا اجرای جدید'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h4 className="text-base font-bold text-[#F5F2EB]">
              {mode === 'edit' && initialPerformance
                ? `ویرایش رویداد: ${initialPerformance.title}`
                : 'تعریف رویداد جدید (کنسرت، تئاتر، نمایش، فیلم، جشنواره، مسابقه)'}
            </h4>
            <p className="mt-0.5 text-xs text-[#9E978B]">
              پس از ثبت، رویداد و تصویر آن به‌صورت خودکار در صفحه اصلی، نقشه سایت تصویری، فیدها و اسکیماهای SEO/AIO/GEO منتشر می‌شوند.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10 hover:text-[#F5F2EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {/* Event Type Quick Switcher */}
        <div className="mb-5">
          <div className="mb-2 text-xs font-medium text-[#D0C9BC]">نوع رویداد</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {EVENT_TYPE_PRESETS.map((preset) => {
              const active = eventTypeId === preset.id;
              const Icon =
                preset.id === 'theater'
                  ? Theater
                  : preset.id === 'show'
                    ? Drama
                    : preset.id === 'film'
                      ? Film
                      : preset.id === 'festival'
                        ? Award
                        : preset.id === 'competition'
                          ? Trophy
                          : Music2;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectEventPreset(preset)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#D4A34C] bg-[#D4A34C]/15 text-[#F2CF88]'
                      : 'border-white/10 bg-[#0E0E11] text-[#B8B2A6] hover:border-white/25 hover:text-[#F5F2EB]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#D0C9BC]">عنوان اجرا</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => {
                const nextTitle = e.target.value;
                setTitle(nextTitle);
                if (!bannerTouched) {
                  setBannerUrl(resolveSubjectBanner(nextTitle, category).url);
                }
              }}
              placeholder={activePreset.titlePlaceholder}
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#D0C9BC]">زیرعنوان کوتاه</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="مثلاً تور زمستانه تهران یا اجرای ویژه"
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#D0C9BC]">سبک / دسته‌بندی</label>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value;
                setCategory(nextCat);
                if (!bannerTouched) {
                  setBannerUrl(resolveSubjectBanner(title, nextCat).url);
                }
              }}
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#D0C9BC]">{activePreset.maestroLabel}</label>
            <input
              type="text"
              value={directorOrMaestro}
              onChange={(e) => setDirectorOrMaestro(e.target.value)}
              placeholder={activePreset.maestroPlaceholder}
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#D0C9BC]">مدت زمان اجرا (دقیقه)</label>
            <input
              type="number"
              min={30}
              max={300}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          {/* Managed Venue Selection + Auto Seat Layout Load */}
          <div>
            <label className="mb-1 block text-xs text-[#D0C9BC]">انتخاب سالن از فهرست سالن‌ها</label>
            <select
              value={selectedVenueId}
              onChange={(e) => handleSelectVenue(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            >
              {venues.map((v) => {
                const m = getSeatLayoutMetrics(v.seatLayout);
                return (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.city} · {toPersianDigits(m.totalSeats)} صندلی)
                  </option>
                );
              })}
              <option value="__custom__">وارد کردن نام سالن دلخواه...</option>
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-[#D0C9BC]">تالار / صحنه داخلی</label>
              {selectedVenue && (
                <button
                  type="button"
                  onClick={() => setSeatLayout(normalizeSeatLayout(selectedVenue.seatLayout))}
                  className="text-[10px] font-medium text-[#E5BA68] hover:underline"
                >
                  بارگذاری چیدمان صندلی سالن
                </button>
              )}
            </div>
            {selectedVenue && selectedVenue.halls.length > 0 ? (
              <select
                value={selectedVenue.halls.includes(hallName) ? hallName : '__other__'}
                onChange={(e) => {
                  if (e.target.value !== '__other__') setHallName(e.target.value);
                }}
                className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              >
                {selectedVenue.halls.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
                {!selectedVenue.halls.includes(hallName) && (
                  <option value="__other__">{hallName}</option>
                )}
              </select>
            ) : (
              <input
                type="text"
                required
                value={hallName}
                onChange={(e) => setHallName(e.target.value)}
                placeholder="سالن اصلی"
                className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            )}
          </div>

          {selectedVenueId === '__custom__' && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[#D0C9BC]">نام سالن دلخواه</label>
              <input
                type="text"
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="نام مکان یا تالار برگزاری"
                className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>
          )}

          {/* Multi-Session Builder */}
          <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0E0E11]/70 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F2EB]">
                <CalendarPlus className="h-3.5 w-3.5 text-[#D4A34C]" />
                <span>سانس‌ها و زمان‌های اجرا ({toPersianDigits(sessions.length)} سانس)</span>
              </div>
              <button
                type="button"
                disabled={sessions.length >= 8}
                onClick={handleAddSession}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#D4A34C]/40 bg-[#D4A34C]/15 px-2.5 py-1 text-[11px] font-semibold text-[#F2CF88] hover:bg-[#D4A34C]/25 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
                <span>افزودن سانس جدید</span>
              </button>
            </div>

            <div className="space-y-2">
              {sessions.map((ses, idx) => (
                <div
                  key={`${ses.id}-${idx}`}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-[#141418] p-2.5 sm:grid-cols-[1fr_140px_auto]"
                >
                  <input
                    type="text"
                    required
                    value={ses.dateLabel}
                    onChange={(e) => handleUpdateSession(idx, { dateLabel: e.target.value })}
                    placeholder="تاریخ سانس (مثلاً جمعه ۲ بهمن ۱۴۰۵)"
                    aria-label={`تاریخ سانس ${toPersianDigits(idx + 1)}`}
                    className="w-full rounded-md border border-white/15 bg-[#0E0E11] px-3 py-1.5 text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={ses.timeLabel}
                    onChange={(e) => handleUpdateSession(idx, { timeLabel: e.target.value })}
                    placeholder="21:00"
                    aria-label={`ساعت سانس ${toPersianDigits(idx + 1)}`}
                    className="font-mono-tabular w-full rounded-md border border-white/15 bg-[#0E0E11] px-3 py-1.5 text-left text-xs text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={sessions.length <= 1}
                    onClick={() => handleRemoveSession(idx)}
                    aria-label="حذف سانس"
                    className="inline-flex items-center justify-center rounded-md border border-white/10 px-2.5 py-1.5 text-[#9E978B] hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Pricing Grid */}
          <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت جایگاه VIP (تومان)</label>
              <input
                type="number"
                required
                min={50000}
                value={vipPrice}
                onChange={(e) => setVipPrice(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت همکف استاندارد (تومان)</label>
              <input
                type="number"
                required
                min={50000}
                value={standardPrice}
                onChange={(e) => setStandardPrice(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D0C9BC]">قیمت بالکن (تومان)</label>
              <input
                type="number"
                required
                min={50000}
                value={balconyPrice}
                onChange={(e) => setBalconyPrice(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
              />
            </div>
          </div>

          {/* Subject-Matched Banner + SEO Alt */}
          <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0E0E11]/70 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#D0C9BC]">
                تصویر بنر هماهنگ با موضوع و متن جایگزین سئو (Alt)
              </label>
              <button
                type="button"
                onClick={() => {
                  const matched = resolveSubjectBanner(title, category);
                  setBannerTouched(false);
                  setAltTouched(false);
                  setUploadNotice(null);
                  setBannerUrl(matched.url);
                  setBannerAlt(
                    buildPerformanceImageAlt({
                      title: title || matched.label,
                      category,
                      venue: venueName,
                      hallName,
                      bannerUrl: matched.url,
                    }),
                  );
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-2.5 py-1 text-[11px] font-medium text-[#F2CF88] hover:bg-[#D4A34C]/20"
              >
                <Sparkles className="h-3 w-3" />
                <span>تطبیق خودکار با موضوع</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr] sm:items-center">
              <img
                src={bannerUrl}
                alt={
                  bannerAlt.trim() ||
                  buildPerformanceImageAlt({
                    title: title || 'پیش‌نمایش بنر اجرا',
                    category,
                    venue: venueName,
                    hallName,
                    bannerUrl,
                  })
                }
                width={160}
                height={90}
                referrerPolicy="no-referrer"
                className="aspect-video w-full rounded-lg border border-white/15 object-cover"
              />

              <div className="space-y-2.5">
                <select
                  aria-label="انتخاب بنر موضوعی اجرا"
                  value={BANNER_CATALOG.some((b) => b.url === bannerUrl) ? bannerUrl : '__uploaded__'}
                  onChange={(e) => {
                    if (e.target.value === '__uploaded__') return;
                    setBannerTouched(true);
                    setUploadNotice(null);
                    setBannerUrl(e.target.value);
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#141418] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
                >
                  {!BANNER_CATALOG.some((b) => b.url === bannerUrl) && (
                    <option value="__uploaded__">پوستر اختصاصی آپلودشده</option>
                  )}
                  {BANNER_CATALOG.map((opt) => (
                    <option key={opt.url} value={opt.url}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadBannerFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingBanner}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/12 px-3 py-1.5 text-xs font-medium text-[#F2CF88] transition-colors hover:bg-[#D4A34C]/20 disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingBanner ? 'در حال آپلود...' : 'آپلود عکس اختصاصی (JPG / PNG / WebP)'}</span>
                  </button>
                  {uploadNotice && (
                    <span className="text-[11px] text-emerald-300">{uploadNotice}</span>
                  )}
                </div>

                <input
                  type="text"
                  aria-label="متن جایگزین سئو تصویر (Alt)"
                  value={
                    altTouched
                      ? bannerAlt
                      : buildPerformanceImageAlt({
                          title: title || 'رویداد جدید',
                          category,
                          venue: venueName,
                          hallName,
                          bannerUrl,
                        })
                  }
                  onChange={(e) => {
                    setAltTouched(true);
                    setBannerAlt(e.target.value);
                  }}
                  placeholder="توضیح سئویی تصویر متناسب با موضوع رویداد..."
                  className="w-full rounded-lg border border-white/10 bg-[#141418] px-3 py-1.5 text-xs text-[#D0C9BC] focus:border-[#D4A34C] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#D0C9BC]">معرفی و توضیحات اجرا</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="معرفی هنرمندان، نوازندگان یا خلاصه داستان نمایش..."
              className="w-full rounded-lg border border-white/15 bg-[#0E0E11] px-3.5 py-2 text-sm text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
            />
          </div>

          {/* Seat Layout Configurator (inherited from selected venue or overridden per show) */}
          <div className="sm:col-span-2">
            <SeatLayoutConfigurator
              title={`چیدمان صندلی این اجرا (${toPersianDigits(layoutMetrics.totalSeats)} صندلی در هر سانس)`}
              subtitle="به‌طور خودکار از سالن انتخاب‌شده بارگذاری می‌شود و می‌توانید ردیف، ستون یا بلوک‌های اختصاصی این اجرا را تغییر دهید."
              value={seatLayout}
              onChange={setSeatLayout}
              onReset={
                selectedVenue
                  ? () => setSeatLayout(normalizeSeatLayout(selectedVenue.seatLayout))
                  : undefined
              }
              resetLabel={selectedVenue ? `بازگشت به چیدمان ${selectedVenue.name}` : undefined}
              compact
            />
          </div>

          {mode === 'edit' && (
            <label className="sm:col-span-2 flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/10 bg-[#0E0E11] px-3.5 py-2.5 text-xs text-[#D0C9BC]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#D4A34C]"
              />
              <span>فروش بلیط این اجرا در سایت فعال باشد</span>
            </label>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-[#1C1C23] px-4 py-2 text-xs font-medium text-[#E5DFD3]"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#D4A34C] px-5 py-2 text-xs font-semibold text-[#0E0E11] hover:bg-[#E0B15A] disabled:opacity-60"
          >
            {submitting
              ? 'در حال ذخیره...'
              : mode === 'edit'
                ? 'ذخیره تغییرات اجرا'
                : 'ثبت و انتشار اجرا در سامانه'}
          </button>
        </div>
      </form>
    </div>
  );
}
