import { useState } from 'react';
import { VENUE_HALL_IMAGE, toPersianDigits } from '../data/performances.ts';

export function VenueShowcase() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section id="venue" className="no-print border-b border-white/10 bg-[#0E0E11] py-16">
      <div className="mx-auto max-w-[1280px] px-6">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#16161B] lg:col-span-6">
            {!imgFailed ? (
              <img
                src={VENUE_HALL_IMAGE}
                alt="نمای داخلی سالن اصلی تالار هنر پارس"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-72 w-full object-cover lg:h-full"
              />
            ) : (
              <div className="flex h-72 w-full items-center justify-center bg-[#18181E] text-sm text-[#9E978B] lg:h-full">
                تالار اصلی هنر پارس
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#141418] p-7 sm:p-9 lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-[#D4A34C]">معماری و استاندارد آکوستیک</p>
              <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
                تجربه شنیداری و بصری بدون نقص در تمام ردیف‌ها
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#B8B2A6]">
                چیدمان نیم‌دایره‌ای صندلی‌ها در سه تراز جایگاه ویژه، همکف استاندارد و بالکن به گونه‌ای طراحی شده که دید مستقیم به صحنه و کیفیت صدای یکنواخت در هر صندلی تضمین شود.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <div className="tabular-nums text-xl font-bold text-[#D4A34C]">
                  {toPersianDigits(140)}
                </div>
                <div className="mt-1 text-xs text-[#9E978B]">صندلی در هر سانس</div>
              </div>
              <div>
                <div className="tabular-nums text-xl font-bold text-[#F5F2EB]">
                  {toPersianDigits(3)} تراز
                </div>
                <div className="mt-1 text-xs text-[#9E978B]">جایگاه مجزا</div>
              </div>
              <div>
                <div className="text-xl font-bold text-[#F5F2EB]">آنی + 2FA</div>
                <div className="mt-1 text-xs text-[#9E978B]">صدور شماره بلیط</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
