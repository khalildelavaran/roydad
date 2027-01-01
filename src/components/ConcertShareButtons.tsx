import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Link2, MessageCircle, Send, Share2, X } from 'lucide-react';
import { formatToman, toPersianDigits } from '../data/performances.ts';
import type { Performance } from '../types/ticket.ts';

interface ConcertShareButtonsProps {
  performance: Performance;
  variant?: 'popover' | 'bar' | 'compact';
  align?: 'start' | 'end';
  className?: string;
}

function buildShareUrl(performanceId: string): string {
  if (typeof window === 'undefined') {
    return `https://talar-honar-pars.example/events/${encodeURIComponent(performanceId)}`;
  }
  return `${window.location.origin}/events/${encodeURIComponent(performanceId)}`;
}

function buildShareText(performance: Performance): string {
  const minPrice = Math.min(
    performance.pricing.vip,
    performance.pricing.standard,
    performance.pricing.balcony,
  );
  return [
    `🎭 ${performance.title}`,
    `📍 ${performance.venue} — ${performance.hallName}`,
    `🗓 ${performance.dateLabel} · ساعت ${toPersianDigits(performance.timeLabel)}`,
    `🎟 شروع قیمت بلیط: ${formatToman(minPrice)}`,
    '',
    'رزرو آنلاین صندلی و دریافت بلیط از سامانه تالار هنر پارس:',
  ].join('\n');
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea copy inside restricted iframe contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ConcertShareButtons({
  performance,
  variant = 'popover',
  align = 'end',
  className = '',
}: ConcertShareButtonsProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const shareUrl = useMemo(() => buildShareUrl(performance.id), [performance.id]);
  const shareText = useMemo(() => buildShareText(performance), [performance]);

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);
  const encodedCombined = encodeURIComponent(`${shareText}\n${shareUrl}`);

  const channels = useMemo(
    () => [
      {
        key: 'telegram',
        label: 'تلگرام',
        href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
        accentClass: 'hover:border-sky-400/50 hover:text-sky-300',
        icon: <Send className="h-3.5 w-3.5" />,
      },
      {
        key: 'whatsapp',
        label: 'واتساپ',
        href: `https://wa.me/?text=${encodedCombined}`,
        accentClass: 'hover:border-emerald-400/50 hover:text-emerald-300',
        icon: <MessageCircle className="h-3.5 w-3.5" />,
      },
      {
        key: 'eitaa',
        label: 'ایتا',
        href: `https://eitaa.com/share/url?url=${encodedUrl}&text=${encodedText}`,
        accentClass: 'hover:border-orange-400/50 hover:text-orange-300',
        icon: <Send className="h-3.5 w-3.5 -rotate-12" />,
      },
      {
        key: 'x',
        label: 'ایکس (توییتر)',
        href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodeURIComponent(
          `${performance.title} | ${performance.dateLabel} - ${performance.venue}`,
        )}`,
        accentClass: 'hover:border-white/40 hover:text-[#F5F2EB]',
        icon: (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-3.5 w-3.5 fill-current"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        ),
      },
    ],
    [encodedCombined, encodedText, encodedUrl, performance.dateLabel, performance.title, performance.venue],
  );

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      setCopyFailed(false);
      window.setTimeout(() => setCopied(false), 2400);
    } else {
      setCopyFailed(true);
      window.setTimeout(() => setCopyFailed(false), 2600);
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: performance.title,
        text: shareText,
        url: shareUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  if (variant === 'compact') {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 ${className}`}>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
          <Share2 className="h-3 w-3 text-[var(--accent-gold)]" />
          <span>اشتراک</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {channels.map((ch) => (
            <a
              key={ch.key}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`اشتراک‌گذاری در ${ch.label}`}
              title={`اشتراک‌گذاری در ${ch.label}`}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-secondary)] transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 sm:h-7 sm:w-7 ${ch.accentClass}`}
            >
              {ch.icon}
            </a>
          ))}
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            aria-label={copied ? 'لینک کپی شد' : 'کپی لینک اجرا'}
            title={copied ? 'لینک کپی شد!' : copyFailed ? 'خطا در کپی لینک' : 'کپی لینک اجرا'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 sm:h-7 sm:w-7 ${
              copied
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : copyFailed
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold-bright)]'
            }`}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          {canNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              aria-label="سایر برنامه‌ها"
              title="اشتراک‌گذاری با سایر برنامه‌ها"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-secondary)] transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold-bright)] sm:h-7 sm:w-7"
            >
              <Share2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'bar') {
    return (
      <div className={`flex flex-wrap items-center gap-2 ${className}`}>
        <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Share2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
          <span>اشتراک‌گذاری:</span>
        </span>
        {channels.map((ch) => (
          <a
            key={ch.key}
            href={ch.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`اشتراک‌گذاری در ${ch.label}`}
            title={`اشتراک‌گذاری در ${ch.label}`}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#121218]/85 text-[#DDD6C8] backdrop-blur-sm transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 ${ch.accentClass}`}
          >
            {ch.icon}
          </a>
        ))}
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          aria-label="کپی لینک کنسرت"
          title="کپی لینک کنسرت"
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium backdrop-blur-sm transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 ${
            copied
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : copyFailed
                ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                : 'border-white/15 bg-[#121218]/85 text-[#DDD6C8] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold-bright)]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>کپی شد</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>{copyFailed ? 'خطا' : 'کپی لینک'}</span>
            </>
          )}
        </button>
        {canNativeShare && (
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            aria-label="اشتراک‌گذاری با سایر برنامه‌ها"
            title="سایر برنامه‌ها"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#121218]/85 text-[#DDD6C8] backdrop-blur-sm transition-[transform,border-color,color,background-color] duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold-bright)]"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`اشتراک‌گذاری ${performance.title}`}
        title="اشتراک‌گذاری سریع اجرا"
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
          open
            ? 'border-[#D4A34C] bg-[#D4A34C]/15 text-[#D4A34C]'
            : 'border-white/15 bg-[#1F1F26] text-[#D0C9BC] hover:border-[#D4A34C]/70 hover:text-[#F5F2EB]'
        }`}
      >
        <Share2 className="h-3.5 w-3.5" />
        <span>اشتراک</span>
      </button>

      {open && (
        <div
          dir="rtl"
          role="dialog"
          aria-label="اشتراک‌گذاری کنسرت"
          className={`absolute bottom-full z-40 mb-2 w-64 rounded-xl border border-white/15 bg-[#17171E] p-3.5 text-right shadow-2xl ${
            align === 'end' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="truncate text-xs font-semibold text-[#F5F2EB]">
              اشتراک‌گذاری اجرا
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="بستن پنجره اشتراک‌گذاری"
              className="rounded p-0.5 text-[#8F897D] transition-colors hover:bg-white/10 hover:text-[#F5F2EB]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {channels.map((ch) => (
              <a
                key={ch.key}
                href={ch.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 rounded-lg border border-white/10 bg-[#101014] px-2.5 py-2 text-xs font-medium text-[#D0C9BC] transition-colors ${ch.accentClass}`}
              >
                {ch.icon}
                <span className="truncate">{ch.label}</span>
              </a>
            ))}
          </div>

          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                copied
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : copyFailed
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                    : 'border-white/15 bg-[#202028] text-[#F5F2EB] hover:border-[#D4A34C] hover:text-[#D4A34C]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>لینک کنسرت کپی شد</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{copyFailed ? 'امکان کپی خودکار نیست' : 'کپی لینک مستقیم اجرا'}</span>
                </>
              )}
            </button>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void handleNativeShare();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#101014] px-3 py-2 text-xs font-medium text-[#B8B2A6] transition-colors hover:border-white/25 hover:text-[#F5F2EB]"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>سایر پیام‌رسان‌ها و برنامه‌ها</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
