import { useState } from 'react';
import { Check, Copy, MessageSquare, X } from 'lucide-react';
import { toPersianDigits } from '../data/performances.ts';
import type { SmsPreviewMessage } from '../types/ticket.ts';

interface SmsPreviewToastProps {
  messages: SmsPreviewMessage[];
  onDismiss: (id: string) => void;
  onQuickFillCode?: (code: string, msg: SmsPreviewMessage) => void;
}

export function SmsPreviewToast({
  messages,
  onDismiss,
  onQuickFillCode,
}: SmsPreviewToastProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (messages.length === 0) return null;

  const handleCopy = async (msg: SmsPreviewMessage) => {
    try {
      await navigator.clipboard.writeText(msg.code);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback handled by quick-fill button
    }
    if (onQuickFillCode) {
      onQuickFillCode(msg.code, msg);
    }
  };

  return (
    <div
      className="no-print fixed bottom-4 left-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3"
      aria-live="polite"
    >
      {messages.map((msg) => {
        const isInvite = msg.id.startsWith('sms-invite-');
        const isReminder = msg.id.startsWith('sms-reminder-') || isInvite || !msg.code;
        return (
          <div
            key={msg.id}
            className="animate-slide-up rounded-xl border border-[#D4A34C]/40 bg-[#18181E] p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4A34C]">
                <MessageSquare className="h-4 w-4 shrink-0" />
                <span>
                  {isInvite
                    ? 'دعوت‌نامه دوستان'
                    : isReminder
                      ? 'اعلان یادآوری اجرا'
                      : 'کد تایید ثبت‌نام'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(msg.id)}
                aria-label="بستن اعلان"
                className="rounded p-1 text-[#9E978B] transition-colors hover:bg-white/10 hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2 flex items-center gap-2 text-[11px] text-[#9E978B]">
              <span>فرستنده: {msg.sender}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">گیرنده: {toPersianDigits(msg.recipient)}</span>
              <span aria-hidden="true">·</span>
              <span>{msg.receivedAt}</span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#F5F2EB]">{msg.body}</p>

            {!isReminder && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="font-mono-tabular text-sm font-bold tracking-widest text-[#D4A34C]" dir="ltr">
                  {msg.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(msg)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4A34C]/15 px-3 py-1.5 text-xs font-medium text-[#D4A34C] transition-colors hover:bg-[#D4A34C]/25"
                >
                  {copiedId === msg.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>درج شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>کپی و درج خودکار</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
