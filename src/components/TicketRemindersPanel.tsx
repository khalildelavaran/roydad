import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatSeatPersian,
  resolveTicketSchedule,
  toPersianDigits,
} from '../data/performances.ts';
import {
  clearGoogleAccessToken,
  connectGoogleCalendar,
  getCachedGoogleAccessToken,
} from '../firebase.ts';
import type {
  Performance,
  ReminderRecord,
  SmsPreviewMessage,
  TicketRecord,
} from '../types/ticket.ts';
import {
  CalendarApiError,
  createCalendarReminderEvent,
  deleteCalendarReminderEvent,
  updateCalendarReminderEvent,
} from '../utils/googleCalendar.ts';

const LEAD_TIME_OPTIONS = [
  { value: 2, label: '۲ ساعت قبل' },
  { value: 3, label: '۳ ساعت قبل' },
  { value: 6, label: '۶ ساعت قبل' },
  { value: 24, label: '۲۴ ساعت قبل' },
];

export interface LocalCalendarLink {
  eventId: string;
  htmlLink: string;
  hoursBefore: number;
}

interface TicketRemindersPanelProps {
  ticket: TicketRecord;
  performances: Performance[];
  sessionToken: string;
  reminder?: ReminderRecord;
  localCalendarLink?: LocalCalendarLink;
  onReminderSaved: (reminder: ReminderRecord) => void;
  onReminderRemoved: (reminderId: string, ticketNumber: string) => void;
  onLocalCalendarChange: (ticketNumber: string, link: LocalCalendarLink | null) => void;
  onSmsPreview: (msg: SmsPreviewMessage) => void;
  onOpenPhoneVerify: () => void;
}

type ConfirmAction =
  | { kind: 'calendar-create' }
  | { kind: 'calendar-update'; eventId: string }
  | { kind: 'calendar-delete'; eventId: string }
  | { kind: 'sms-cancel'; reminderId: string };

function sanitizeCalendarHref(href?: string): string | null {
  if (!href) return null;
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function TicketRemindersPanel({
  ticket,
  performances,
  sessionToken,
  reminder,
  localCalendarLink,
  onReminderSaved,
  onReminderRemoved,
  onLocalCalendarChange,
  onSmsPreview,
  onOpenPhoneVerify,
}: TicketRemindersPanelProps) {
  const [hoursBefore, setHoursBefore] = useState<number>(
    reminder?.hoursBefore ?? localCalendarLink?.hoursBefore ?? 3,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [needsCalendarAuth, setNeedsCalendarAuth] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  useEffect(() => {
    if (reminder?.hoursBefore) {
      setHoursBefore(reminder.hoursBefore);
    } else if (localCalendarLink?.hoursBefore) {
      setHoursBefore(localCalendarLink.hoursBefore);
    }
  }, [reminder?.hoursBefore, localCalendarLink?.hoursBefore]);

  const schedule = resolveTicketSchedule(ticket, performances);
  const calendarEventId = reminder?.googleCalendarEventId ?? localCalendarLink?.eventId;
  const calendarHtmlLink = sanitizeCalendarHref(
    reminder?.googleCalendarHtmlLink ?? localCalendarLink?.htmlLink,
  );
  const smsActive = Boolean(reminder?.smsEnabled && reminder.smsStatus !== 'cancelled');

  const showStartLabel = schedule
    ? new Date(schedule.startIso).toLocaleString('fa-IR', {
        timeZone: 'Asia/Tehran',
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : `${ticket.dateLabel} ساعت ${toPersianDigits(ticket.timeLabel)}`;

  const reminderFireLabel = schedule
    ? new Date(new Date(schedule.startIso).getTime() - hoursBefore * 60 * 60_000).toLocaleString(
        'fa-IR',
        {
          timeZone: 'Asia/Tehran',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        },
      )
    : `${toPersianDigits(hoursBefore)} ساعت قبل از اجرا`;

  const saveSmsReminder = async () => {
    if (!sessionToken) {
      onOpenPhoneVerify();
      return;
    }
    setFeedback(null);
    setBusy('sms-save');
    try {
      const res = await fetch('/api/profile/reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          ticketNumber: ticket.ticketNumber,
          hoursBefore,
          smsEnabled: true,
        }),
      });
      const data = (await res.json()) as { reminder?: ReminderRecord; error?: string };
      if (!res.ok || !data.reminder) {
        setFeedback({ type: 'err', text: data.error ?? 'ثبت یادآوری اجرا ناموفق بود.' });
        return;
      }
      onReminderSaved(data.reminder);
      setFeedback({
        type: 'ok',
        text: `یادآوری اجرا برای ${toPersianDigits(hoursBefore)} ساعت قبل از شروع اجرا ثبت شد.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'ارتباط با سرور یادآوری برقرار نشد.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSendTestSms = async () => {
    if (!reminder) return;
    setFeedback(null);
    setBusy('sms-test');
    try {
      const res = await fetch(`/api/profile/reminders/${encodeURIComponent(reminder.id)}/send-test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = (await res.json()) as {
        reminder?: ReminderRecord;
        previewSms?: SmsPreviewMessage;
        deliveryMode?: string;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'ارسال اعلان آزمایشی ناموفق بود.' });
        return;
      }
      if (data.reminder) {
        onReminderSaved(data.reminder);
      }
      if (data.previewSms) {
        onSmsPreview(data.previewSms);
      }
      setFeedback({
        type: 'ok',
        text:
          data.deliveryMode === 'sms_gateway'
            ? 'اعلان آزمایشی یادآوری به شماره ثبت‌نام‌شده شما ارسال شد.'
            : 'پیش‌نمایش اعلان یادآوری نمایش داده شد.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'خطا در ارسال اعلان آزمایشی.' });
    } finally {
      setBusy(null);
    }
  };

  const executeCancelSms = async (reminderId: string) => {
    setConfirmAction(null);
    setFeedback(null);
    setBusy('sms-cancel');
    try {
      const res = await fetch(`/api/profile/reminders/${encodeURIComponent(reminderId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = (await res.json()) as {
        reminder?: ReminderRecord;
        deleted?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'لغو یادآوری اجرا ناموفق بود.' });
        return;
      }
      if (data.reminder && !data.deleted) {
        onReminderSaved(data.reminder);
      } else {
        onReminderRemoved(reminderId, ticket.ticketNumber);
      }
      setFeedback({ type: 'ok', text: 'یادآوری این اجرا لغو شد.' });
    } catch {
      setFeedback({ type: 'err', text: 'خطا در لغو یادآوری اجرا.' });
    } finally {
      setBusy(null);
    }
  };

  const persistCalendarMetadataToServer = async (
    eventId: string | null,
    htmlLink: string | null,
  ) => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/profile/reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(
          eventId
            ? {
                ticketNumber: ticket.ticketNumber,
                hoursBefore,
                smsEnabled: smsActive,
                googleCalendarEventId: eventId,
                googleCalendarHtmlLink: htmlLink ?? '',
              }
            : {
                ticketNumber: ticket.ticketNumber,
                hoursBefore,
                smsEnabled: smsActive,
                clearCalendar: true,
              },
        ),
      });
      if (res.ok) {
        const data = (await res.json()) as { reminder?: ReminderRecord };
        if (data.reminder) {
          onReminderSaved(data.reminder);
        }
      }
    } catch {
      // Calendar operation already succeeded on Google Calendar
    }
  };

  const acquireAccessToken = async (): Promise<string | null> => {
    const existing = getCachedGoogleAccessToken();
    if (existing) return existing;
    const { accessToken } = await connectGoogleCalendar();
    setNeedsCalendarAuth(false);
    return accessToken;
  };

  const handleReconnectCalendar = async () => {
    setFeedback(null);
    setBusy('cal-connect');
    try {
      await connectGoogleCalendar();
      setNeedsCalendarAuth(false);
      setFeedback({ type: 'ok', text: 'اتصال به تقویم گوگل برقرار شد. اکنون می‌توانید یادآوری را ثبت کنید.' });
    } catch {
      setFeedback({ type: 'err', text: 'اتصال به تقویم گوگل لغو شد یا با خطا مواجه شد.' });
    } finally {
      setBusy(null);
    }
  };

  const executeCalendarAction = async (action: ConfirmAction) => {
    setConfirmAction(null);
    if (!schedule) {
      setFeedback({ type: 'err', text: 'زمان دقیق این سانس در دسترس نیست.' });
      return;
    }

    setFeedback(null);
    setBusy(action.kind);

    try {
      const accessToken = await acquireAccessToken();
      if (!accessToken) {
        setNeedsCalendarAuth(true);
        setFeedback({ type: 'err', text: 'برای ادامه، اتصال به تقویم گوگل را تایید کنید.' });
        return;
      }

      if (action.kind === 'calendar-create') {
        const created = await createCalendarReminderEvent(accessToken, {
          ticket,
          startIso: schedule.startIso,
          endIso: schedule.endIso,
          hoursBefore,
        });
        onLocalCalendarChange(ticket.ticketNumber, {
          eventId: created.eventId,
          htmlLink: created.htmlLink,
          hoursBefore,
        });
        await persistCalendarMetadataToServer(created.eventId, created.htmlLink);
        setFeedback({
          type: 'ok',
          text: `رویداد اجرا با هشدار ${toPersianDigits(hoursBefore)} ساعت قبل در تقویم گوگل ثبت شد.`,
        });
      } else if (action.kind === 'calendar-update') {
        const updated = await updateCalendarReminderEvent(accessToken, action.eventId, {
          ticket,
          startIso: schedule.startIso,
          endIso: schedule.endIso,
          hoursBefore,
        });
        onLocalCalendarChange(ticket.ticketNumber, {
          eventId: updated.eventId,
          htmlLink: updated.htmlLink,
          hoursBefore,
        });
        await persistCalendarMetadataToServer(updated.eventId, updated.htmlLink);
        setFeedback({
          type: 'ok',
          text: `زمان هشدار در تقویم گوگل به ${toPersianDigits(hoursBefore)} ساعت قبل تغییر یافت.`,
        });
      } else if (action.kind === 'calendar-delete') {
        await deleteCalendarReminderEvent(accessToken, action.eventId);
        onLocalCalendarChange(ticket.ticketNumber, null);
        await persistCalendarMetadataToServer(null, null);
        setFeedback({
          type: 'ok',
          text: 'رویداد یادآوری از تقویم گوگل حذف شد.',
        });
      }
    } catch (err) {
      if (err instanceof CalendarApiError) {
        if (err.status === 401 || err.status === 403) {
          clearGoogleAccessToken();
          setNeedsCalendarAuth(true);
        }
        setFeedback({ type: 'err', text: err.message });
      } else {
        setFeedback({
          type: 'err',
          text: 'دسترسی به تقویم گوگل دریافت نشد یا درخواست لغو شد.',
        });
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E5DFD3]">
          <Bell className="h-3.5 w-3.5 text-[#D4A34C]" />
          <span>یادآوری پیش از شروع اجرا</span>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-[#9E978B]">
          <span>زمان هشدار:</span>
          <select
            value={hoursBefore}
            onChange={(e) => setHoursBefore(Number(e.target.value))}
            aria-label="زمان یادآوری قبل از شروع اجرا"
            className="rounded-md border border-white/15 bg-[#0E0E11] px-2.5 py-1 text-[11px] font-medium text-[#F5F2EB] focus:border-[#D4A34C] focus:outline-none"
          >
            {LEAD_TIME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Status lines */}
      <div className="grid grid-cols-1 gap-1.5 text-[11px] text-[#9E978B]">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#B8B2A6]" />
          <span>
            اعلان یادآوری:{' '}
            {smsActive && reminder ? (
              <span className="font-medium text-emerald-400">
                فعال · {toPersianDigits(reminder.hoursBefore)} ساعت قبل از اجرا
              </span>
            ) : (
              <span>غیرفعال</span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#B8B2A6]" />
          <span>
            تقویم گوگل:{' '}
            {calendarEventId ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                <span>ثبت شده</span>
                {calendarHtmlLink && (
                  <a
                    href={calendarHtmlLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-normal text-[#D4A34C] hover:underline"
                  >
                    <span>مشاهده</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </span>
            ) : (
              <span>ثبت نشده</span>
            )}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {sessionToken ? (
          <>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void saveSmsReminder()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-1.5 text-[11px] font-medium text-[#D4A34C] transition-colors hover:bg-[#D4A34C]/20 disabled:opacity-60"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>
                {busy === 'sms-save'
                  ? 'در حال ثبت...'
                  : smsActive
                    ? 'بروزرسانی یادآوری'
                    : 'تنظیم یادآوری اجرا'}
              </span>
            </button>

            {smsActive && reminder && (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleSendTestSms()}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-3 py-1.5 text-[11px] font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{busy === 'sms-test' ? 'ارسال...' : 'اعلان آزمایشی'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmAction({ kind: 'sms-cancel', reminderId: reminder.id })}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-[#9E978B] transition-colors hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-60"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>لغو یادآوری</span>
                </button>
              </>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onOpenPhoneVerify}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A34C]/40 bg-[#D4A34C]/10 px-3 py-1.5 text-[11px] font-medium text-[#D4A34C] transition-colors hover:bg-[#D4A34C]/20"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>ثبت‌نام برای یادآوری اجرا</span>
          </button>
        )}

        {needsCalendarAuth ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleReconnectCalendar()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/20 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{busy === 'cal-connect' ? 'در حال اتصال...' : 'اتصال مجدد به تقویم گوگل'}</span>
          </button>
        ) : calendarEventId ? (
          <>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmAction({ kind: 'calendar-update', eventId: calendarEventId })}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-3 py-1.5 text-[11px] font-medium text-[#E5DFD3] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>بروزرسانی تقویم</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmAction({ kind: 'calendar-delete', eventId: calendarEventId })}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-[#9E978B] transition-colors hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-60"
            >
              <Trash2 className="h-3 w-3" />
              <span>حذف از تقویم</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => setConfirmAction({ kind: 'calendar-create' })}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C1C23] px-3 py-1.5 text-[11px] font-medium text-[#F5F2EB] transition-colors hover:border-[#D4A34C] hover:text-[#D4A34C] disabled:opacity-60"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>
              {busy === 'calendar-create' ? 'در حال ثبت...' : 'افزودن به تقویم گوگل'}
            </span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2 text-[11px] ${
            feedback.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Explicit Confirmation Dialog */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تایید تغییر یادآوری"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-sm font-bold text-[#F5F2EB]">
                {confirmAction.kind === 'calendar-create' && 'تایید ثبت رویداد در تقویم گوگل'}
                {confirmAction.kind === 'calendar-update' && 'تایید بروزرسانی رویداد تقویم گوگل'}
                {confirmAction.kind === 'calendar-delete' && 'تایید حذف رویداد از تقویم گوگل'}
                {confirmAction.kind === 'sms-cancel' && 'تایید لغو یادآوری اجرا'}
              </h4>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                aria-label="بستن"
                className="rounded-lg p-1 text-[#9E978B] hover:bg-white/10 hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#0E0E11] p-4 text-xs leading-relaxed text-[#D0C9BC]">
              <p className="font-semibold text-[#F5F2EB]">{ticket.performanceTitle}</p>
              <p>مکان: {ticket.venue} ({ticket.hallName})</p>
              <p>زمان شروع: {showStartLabel}</p>
              <p>صندلی‌ها: {ticket.seats.map((s) => formatSeatPersian(s)).join(' ، ')}</p>
              {confirmAction.kind === 'calendar-delete' ? (
                <p className="pt-1 text-rose-300">
                  این رویداد و هشدار مربوط به آن از تقویم گوگل شما حذف خواهد شد.
                </p>
              ) : confirmAction.kind === 'sms-cancel' ? (
                <p className="pt-1 text-rose-300">
                  ارسال اعلان یادآوری برای شماره {toPersianDigits(ticket.buyerPhone)} لغو می‌شود.
                </p>
              ) : (
                <p className="pt-1 text-[#D4A34C]">
                  هشدار اعلان تقویم: {toPersianDigits(hoursBefore)} ساعت قبل از اجرا (حدود {reminderFireLabel})
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-white/15 bg-[#1C1C23] px-4 py-2 text-xs font-medium text-[#E5DFD3] hover:bg-[#25252E]"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.kind === 'sms-cancel') {
                    void executeCancelSms(confirmAction.reminderId);
                  } else {
                    void executeCalendarAction(confirmAction);
                  }
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  confirmAction.kind === 'calendar-delete' || confirmAction.kind === 'sms-cancel'
                    ? 'bg-rose-600 text-white hover:bg-rose-500'
                    : 'bg-[#D4A34C] text-[#0E0E11] hover:bg-[#E0B15A]'
                }`}
              >
                {confirmAction.kind === 'calendar-create' && 'ثبت در تقویم گوگل'}
                {confirmAction.kind === 'calendar-update' && 'ذخیره تغییر در تقویم'}
                {confirmAction.kind === 'calendar-delete' && 'حذف رویداد'}
                {confirmAction.kind === 'sms-cancel' && 'لغو یادآوری اجرا'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
