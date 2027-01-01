import { formatSeatPersian, toPersianDigits } from '../data/performances.ts';
import type { TicketRecord } from '../types/ticket.ts';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export class CalendarApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CalendarApiError';
    this.status = status;
  }
}

export interface CalendarReminderPayload {
  ticket: TicketRecord;
  startIso: string;
  endIso: string;
  hoursBefore: number;
}

interface GoogleCalendarEventResponse {
  id: string;
  htmlLink?: string;
}

function buildEventBody(payload: CalendarReminderPayload) {
  const { ticket, startIso, endIso, hoursBefore } = payload;
  const seatSummary = ticket.seats.map((s) => formatSeatPersian(s)).join(' ، ');
  const descriptionLines = [
    `اجرا: ${ticket.performanceTitle}`,
    `محل برگزاری: ${ticket.venue} (${ticket.hallName})`,
    `شماره بلیط: ${ticket.ticketNumber}`,
    `کد پیگیری پرداخت: ${ticket.trackingCode}`,
    `صندلی‌ها: ${seatSummary}`,
    `خریدار: ${ticket.buyerName}`,
    `یادآوری تنظیم‌شده: ${toPersianDigits(hoursBefore)} ساعت قبل از شروع اجرا`,
  ];

  return {
    summary: `یادآوری اجرا: ${ticket.performanceTitle}`,
    location: `${ticket.venue} - ${ticket.hallName}`,
    description: descriptionLines.join('\n'),
    start: {
      dateTime: startIso,
      timeZone: 'Asia/Tehran',
    },
    end: {
      dateTime: endIso,
      timeZone: 'Asia/Tehran',
    },
    reminders: {
      useDefault: false,
      overrides: [
        {
          method: 'popup',
          minutes: Math.max(15, Math.round(hoursBefore * 60)),
        },
      ],
    },
  };
}

function mapCalendarErrorStatus(status: number): string {
  if (status === 401 || status === 403) {
    return 'دسترسی به تقویم گوگل منقضی شده یا مجوز لازم فعال نیست. لطفاً دوباره به گوگل متصل شوید.';
  }
  if (status === 404) {
    return 'رویداد مورد نظر در تقویم گوگل یافت نشد.';
  }
  return 'ارتباط با تقویم گوگل با خطا مواجه شد. لطفاً دوباره تلاش کنید.';
}

export async function createCalendarReminderEvent(
  accessToken: string,
  payload: CalendarReminderPayload,
): Promise<{ eventId: string; htmlLink: string }> {
  const res = await fetch(CALENDAR_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildEventBody(payload)),
  });

  if (!res.ok) {
    throw new CalendarApiError(mapCalendarErrorStatus(res.status), res.status);
  }

  const data = (await res.json()) as GoogleCalendarEventResponse;
  return {
    eventId: data.id,
    htmlLink: data.htmlLink ?? 'https://calendar.google.com',
  };
}

export async function updateCalendarReminderEvent(
  accessToken: string,
  eventId: string,
  payload: CalendarReminderPayload,
): Promise<{ eventId: string; htmlLink: string }> {
  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildEventBody(payload)),
  });

  if (!res.ok) {
    throw new CalendarApiError(mapCalendarErrorStatus(res.status), res.status);
  }

  const data = (await res.json()) as GoogleCalendarEventResponse;
  return {
    eventId: data.id,
    htmlLink: data.htmlLink ?? 'https://calendar.google.com',
  };
}

export async function deleteCalendarReminderEvent(
  accessToken: string,
  eventId: string,
): Promise<void> {
  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) return;
  if (!res.ok) {
    throw new CalendarApiError(mapCalendarErrorStatus(res.status), res.status);
  }
}
