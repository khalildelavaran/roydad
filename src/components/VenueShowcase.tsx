import { useState } from 'react';
import { VENUE_HALL_IMAGE, toPersianDigits } from '../data/performances.ts';

export function VenueShowcase() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section id="venue" className="no-print section-band">
      <div className="container-shell">
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="group relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--surface-1)] shadow-[var(--shadow-elevated)] lg:col-span-6">
            {!imgFailed ? (
              <>
                <img
                  src={VENUE_HALL_IMAGE}
                  alt="نمای داخلی معماری تالار اصلی و چیدمان آکوستیک صندلی‌های تالار هنر پارس"
                  title="معماری و استاندارد آکوستیک تالار هنر پارس"
                  width={1280}
                  height={720}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-72 w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 lg:h-full"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0D]/75 via-[#0A0A0D]/15 to-transparent" />
              </>
            ) : (
              <div className="flex h-72 w-full items-center justify-center bg-[var(--surface-2)] text-sm text-[var(--text-muted)] lg:h-full">
                تالار اصلی هنر پارس
              </div>
            )}
          </div>

          <div className="hall-surface flex flex-col justify-between rounded-2xl border border-[var(--border-default)] p-7 transition-colors duration-250 hover:border-[var(--border-accent)] sm:p-10 lg:col-span-6">
            <div>
              <p className="section-kicker">معماری و استاندارد آکوستیک</p>
              <h2 className="section-heading mt-2.5">
                تجربه شنیداری و بصری بدون نقص در تمام ردیف‌ها
              </h2>
              <p className="mt-4 max-w-[58ch] text-[15px] leading-7 text-[var(--text-secondary)]">
                چیدمان نیم‌دایره‌ای صندلی‌ها در سه تراز جایگاه ویژه، همکف استاندارد و بالکن به گونه‌ای طراحی شده که دید مستقیم به صحنه و کیفیت صدای یکنواخت در هر صندلی تضمین شود.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-7 sm:gap-6">
              <div>
                <div className="tabular-nums text-xl font-bold text-[var(--accent-gold-bright)] sm:text-2xl">
                  {toPersianDigits(140)}
                </div>
                <div className="mt-1.5 text-xs text-[var(--text-muted)]">صندلی در هر سانس</div>
              </div>
              <div>
                <div className="tabular-nums text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                  {toPersianDigits(3)} تراز
                </div>
                <div className="mt-1.5 text-xs text-[var(--text-muted)]">جایگاه مجزا</div>
              </div>
              <div>
                <div className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl">آنی + ثبت‌نام</div>
                <div className="mt-1.5 text-xs text-[var(--text-muted)]">صدور شماره بلیط</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
