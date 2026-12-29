import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Mic2, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Header } from './components/Header.tsx';
import { HeroBannerShowcase } from './components/HeroBannerShowcase.tsx';
import { PerformanceGrid } from './components/PerformanceGrid.tsx';
import { SeatMap } from './components/SeatMap.tsx';
import { Registration2FA } from './components/Registration2FA.tsx';
import { PaymentGateway } from './components/PaymentGateway.tsx';
import { TicketConfirmation } from './components/TicketConfirmation.tsx';
import { VenueShowcase } from './components/VenueShowcase.tsx';
import { BuyerProfile } from './components/BuyerProfile.tsx';
import { OrganizerDashboard } from './components/OrganizerDashboard.tsx';
import { AdminAnalytics } from './components/AdminAnalytics.tsx';
import { TicketLookup } from './components/TicketLookup.tsx';
import { SmsPreviewToast } from './components/SmsPreviewToast.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { INITIAL_PERFORMANCES, buildSeatMap } from './data/performances.ts';
import { auth, clearGoogleAccessToken } from './firebase.ts';
import type {
  BuyerRegistration,
  Performance,
  SmsPreviewMessage,
  TicketRecord,
} from './types/ticket.ts';

type BookingStep = 'seats' | 'register' | 'payment' | 'confirmed';
type DashboardRole = 'buyer' | 'organizer' | 'admin';

interface PerformanceApiItem extends Performance {
  sessionBookings?: Record<string, string[]>;
}

const STEP_LABELS: { key: BookingStep; title: string }[] = [
  { key: 'seats', title: '۱. انتخاب صندلی' },
  { key: 'register', title: '۲. ثبت‌نام و پیامک 2FA' },
  { key: 'payment', title: '۳. پرداخت آنلاین' },
  { key: 'confirmed', title: '۴. دریافت شماره بلیط' },
];

function MainApp() {
  const [performances, setPerformances] = useState<PerformanceApiItem[]>(INITIAL_PERFORMANCES);
  const [selectedPerformanceId, setSelectedPerformanceId] = useState<string>(
    INITIAL_PERFORMANCES[0].id,
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    INITIAL_PERFORMANCES[0].sessions[0].id,
  );
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [step, setStep] = useState<BookingStep>('seats');

  const [buyer, setBuyer] = useState<BuyerRegistration>({
    fullName: '',
    phone: '',
    nationalId: '',
    email: '',
  });
  const [verificationToken, setVerificationToken] = useState<string>('');
  const [issuedTicket, setIssuedTicket] = useState<TicketRecord | null>(null);

  const [smsQueue, setSmsQueue] = useState<SmsPreviewMessage[]>([]);
  const [quickFillOtp, setQuickFillOtp] = useState<string | null>(null);
  const [quickFillProfileOtp, setQuickFillProfileOtp] = useState<string | null>(null);
  const [quickFillPin, setQuickFillPin] = useState<string | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeDashboardRole, setActiveDashboardRole] = useState<DashboardRole>('buyer');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        clearGoogleAccessToken();
      }
      setFirebaseUser(user);
    });
    return unsubscribe;
  }, []);

  const refreshPerformances = useCallback(async () => {
    try {
      const res = await fetch('/api/performances');
      if (!res.ok) return;
      const data = (await res.json()) as { performances?: PerformanceApiItem[] };
      if (Array.isArray(data.performances) && data.performances.length > 0) {
        setPerformances(data.performances);
      }
    } catch {
      // Keep initial catalog if network temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void refreshPerformances();
  }, [refreshPerformances]);

  const activePerformance = useMemo(
    () =>
      performances.find((p) => p.id === selectedPerformanceId) ?? performances[0],
    [performances, selectedPerformanceId],
  );

  const bookedSeats = useMemo(() => {
    const map = activePerformance.sessionBookings;
    if (map && map[selectedSessionId]) {
      return map[selectedSessionId];
    }
    return activePerformance.initialBookedSeats;
  }, [activePerformance, selectedSessionId]);

  const totalAmount = useMemo(() => {
    const seatMap = buildSeatMap(activePerformance);
    const selectedSet = new Set(selectedSeats);
    const subtotal = seatMap
      .filter((s) => selectedSet.has(s.id))
      .reduce((acc, s) => acc + s.price, 0);
    return subtotal + Math.round(subtotal * 0.09);
  }, [activePerformance, selectedSeats]);

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (sectionId === 'profile' || sectionId === 'organizer' || sectionId === 'admin') {
      const nextRole: DashboardRole =
        sectionId === 'profile' ? 'buyer' : sectionId === 'organizer' ? 'organizer' : 'admin';
      setActiveDashboardRole(nextRole);
      window.setTimeout(() => {
        const hub = document.getElementById('dashboards');
        if (hub) hub.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectPerformanceForBooking = (performanceId: string) => {
    const target = performances.find((p) => p.id === performanceId);
    if (!target) return;
    setSelectedPerformanceId(target.id);
    setSelectedSessionId(target.sessions[0]?.id ?? 's1');
    setSelectedSeats([]);
    setStep('seats');
    setIssuedTicket(null);
    window.setTimeout(() => scrollToSection('booking'), 50);
  };

  const handleChangeSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setSelectedSeats([]);
  };

  const handleToggleSeat = (seatId: string) => {
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId],
    );
  };

  const handleSmsPreview = (msg: SmsPreviewMessage) => {
    setSmsQueue((prev) => [msg, ...prev.slice(0, 1)]);
  };

  const handleQuickFillFromSms = (code: string, msg: SmsPreviewMessage) => {
    if (msg.id.startsWith('sms-reminder-') || !code) {
      return;
    }
    if (msg.id.startsWith('sms-profile-')) {
      setQuickFillProfileOtp(code);
    } else if (msg.id.startsWith('pin-')) {
      setQuickFillPin(code);
    } else if (step === 'register') {
      setQuickFillOtp(code);
    } else if (step === 'payment') {
      setQuickFillPin(code);
    } else {
      setQuickFillProfileOtp(code);
    }
  };

  const handlePaymentSuccess = (ticket: TicketRecord) => {
    setIssuedTicket(ticket);
    setSelectedSeats([]);
    setStep('confirmed');
    void refreshPerformances();
  };

  const handleBookAnother = () => {
    setIssuedTicket(null);
    setSelectedSeats([]);
    setStep('seats');
    scrollToSection('performances');
  };

  const stepIndex = STEP_LABELS.findIndex((s) => s.key === step);

  return (
    <div dir="rtl" className="min-h-screen bg-[#0E0E11] text-[#F5F2EB]">
      <Header
        onNavigate={scrollToSection}
        onStartQuickBooking={() => scrollToSection('booking')}
      />

      <main>
        <HeroBannerShowcase
          performances={performances}
          onSelectForBooking={handleSelectPerformanceForBooking}
        />

        <PerformanceGrid
          performances={performances}
          selectedPerformanceId={selectedPerformanceId}
          onSelectPerformance={handleSelectPerformanceForBooking}
        />

        {/* Interactive 4-Step Booking Section */}
        <section id="booking" className="border-b border-white/10 bg-[#0E0E11] py-16">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="no-print mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-medium text-[#D4A34C]">رزرو آنلاین بلیط</p>
                <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
                  مراحل انتخاب صندلی و صدور بلیط
                </h2>
              </div>

              {/* Stepper Bar */}
              <ol className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#141418] p-1.5">
                {STEP_LABELS.map((item, idx) => {
                  const isActive = item.key === step;
                  const isDone = idx < stepIndex;
                  return (
                    <li
                      key={item.key}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#D4A34C] font-semibold text-[#0E0E11]'
                          : isDone
                            ? 'bg-[#D4A34C]/15 text-[#D4A34C]'
                            : 'text-[#8F897D]'
                      }`}
                    >
                      {item.title}
                    </li>
                  );
                })}
              </ol>
            </div>

            {step === 'seats' && (
              <SeatMap
                performance={activePerformance}
                selectedSessionId={selectedSessionId}
                onChangeSession={handleChangeSession}
                bookedSeats={bookedSeats}
                selectedSeats={selectedSeats}
                onToggleSeat={handleToggleSeat}
                onClearSeats={() => setSelectedSeats([])}
                onProceedToRegistration={() => setStep('register')}
              />
            )}

            {step === 'register' && (
              <Registration2FA
                initialBuyer={buyer}
                selectedSeatsCount={selectedSeats.length}
                totalAmount={totalAmount}
                firebaseUser={firebaseUser}
                quickFillOtp={quickFillOtp}
                onConsumeQuickFillOtp={() => setQuickFillOtp(null)}
                onSmsPreview={handleSmsPreview}
                onBackToSeats={() => setStep('seats')}
                onVerified={(verifiedBuyer, token) => {
                  setBuyer(verifiedBuyer);
                  setVerificationToken(token);
                  setStep('payment');
                }}
              />
            )}

            {step === 'payment' && (
              <PaymentGateway
                performance={activePerformance}
                sessionId={selectedSessionId}
                selectedSeats={selectedSeats}
                totalAmount={totalAmount}
                buyer={buyer}
                verificationToken={verificationToken}
                firebaseUser={firebaseUser}
                quickFillPin={quickFillPin}
                onConsumeQuickFillPin={() => setQuickFillPin(null)}
                onSmsPreview={handleSmsPreview}
                onBackToRegistration={() => setStep('register')}
                onPaymentSuccess={handlePaymentSuccess}
              />
            )}

            {step === 'confirmed' && issuedTicket && (
              <TicketConfirmation
                ticket={issuedTicket}
                onBookAnother={handleBookAnother}
              />
            )}
          </div>
        </section>

        <VenueShowcase />

        {/* Unified 3-Role Dashboards Hub: Buyer / Organizer / Admin */}
        <section id="dashboards" className="no-print border-b border-white/10 bg-[#0E0E11] py-16">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-medium text-[#D4A34C]">پنل‌های اختصاصی سامانه</p>
                <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
                  داشبورد خریدار، برگزارکننده کنسرت و ادمین
                </h2>
              </div>
            </div>

            {/* 3 Role Switcher Cards */}
            <div className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-3">
              {(
                [
                  {
                    key: 'buyer' as const,
                    title: 'داشبورد خریدار',
                    subtitle: 'آمار خریدها، تراکنش‌های قبلی، چاپ فاکتور و یادآوری پیامکی / تقویم گوگل',
                    Icon: UserIcon,
                  },
                  {
                    key: 'organizer' as const,
                    title: 'داشبورد برگزارکننده کنسرت',
                    subtitle: 'ثبت کنسرت جدید، تغییر تعرفه، آمار فروش و پذیرش مهمانان (Check-in)',
                    Icon: Mic2,
                  },
                  {
                    key: 'admin' as const,
                    title: 'داشبورد ادمین',
                    subtitle: 'نمودار فروش روزانه، درصد اشغال کل سالن و نظارت بر برگزارکنندگان',
                    Icon: ShieldCheck,
                  },
                ]
              ).map(({ key, title, subtitle, Icon }) => {
                const isActive = activeDashboardRole === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveDashboardRole(key)}
                    className={`flex flex-col items-start rounded-xl border p-5 text-right transition-colors ${
                      isActive
                        ? 'border-[#D4A34C] bg-[#191922]'
                        : 'border-white/10 bg-[#141418] hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                          isActive
                            ? 'border-[#D4A34C]/50 bg-[#D4A34C]/15 text-[#D4A34C]'
                            : 'border-white/10 bg-[#1C1C23] text-[#B8B2A6]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isActive ? 'text-[#D4A34C]' : 'text-[#8F897D]'
                        }`}
                      >
                        {isActive ? 'فعال' : 'انتخاب پنل'}
                      </span>
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-[#F5F2EB]">{title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#9E978B]">{subtitle}</p>
                  </button>
                );
              })}
            </div>

            {activeDashboardRole === 'buyer' && (
              <BuyerProfile
                embedded
                firebaseUser={firebaseUser}
                performances={performances}
                sessionToken={verificationToken}
                sessionBuyer={buyer}
                lastIssuedTicket={issuedTicket}
                quickFillOtp={quickFillProfileOtp}
                onConsumeQuickFillOtp={() => setQuickFillProfileOtp(null)}
                onSmsPreview={handleSmsPreview}
                onSessionVerified={(verifiedBuyer, token) => {
                  setBuyer(verifiedBuyer);
                  setVerificationToken(token);
                }}
                onSignOutSession={() => {
                  setVerificationToken('');
                  setBuyer({ fullName: '', phone: '', nationalId: '', email: '' });
                }}
                onNavigateToPerformances={() => scrollToSection('performances')}
              />
            )}

            {activeDashboardRole === 'organizer' && (
              <OrganizerDashboard
                lastIssuedTicketId={issuedTicket?.id ?? null}
                onPerformancesChanged={() => void refreshPerformances()}
              />
            )}

            {activeDashboardRole === 'admin' && (
              <AdminAnalytics
                embedded
                lastIssuedTicketId={issuedTicket?.id ?? null}
                onPerformancesChanged={() => void refreshPerformances()}
              />
            )}
          </div>
        </section>

        <TicketLookup
          firebaseUser={firebaseUser}
          lastIssuedTicket={issuedTicket}
        />
      </main>

      <footer className="no-print bg-[#0B0B0D] py-10">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-6 text-xs text-[#8F897D] sm:flex-row">
          <div className="font-display text-sm font-semibold text-[#F5F2EB]">
            تالار هنر پارس
          </div>
          <p>
            تمامی حقوق فروش بلیط و پشتیبانی سالن محفوظ است · پشتیبانی تلفنی: ۰۲۱-۸۸۹۰۱۲۳۴
          </p>
        </div>
      </footer>

      <SmsPreviewToast
        messages={smsQueue}
        onDismiss={(id) =>
          setSmsQueue((prev) => prev.filter((item) => item.id !== id))
        }
        onQuickFillCode={handleQuickFillFromSms}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
