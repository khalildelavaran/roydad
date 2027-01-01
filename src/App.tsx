import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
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
import { SeoFaqVenueHub } from './components/SeoFaqVenueHub.tsx';
import { DashboardLayout, type DashboardRole } from './components/DashboardLayout.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { useDynamicSeoHead } from './utils/seoHead.ts';
import {
  INITIAL_PERFORMANCES,
  VIP_LOUNGE_PRICE_PER_SEAT,
  buildSeatMap,
  evaluatePromoCode,
  isValidSeatIdForLayout,
} from './data/performances.ts';
import { DEFAULT_SEEDED_VENUES } from './utils/seoSchema.ts';
import { auth, clearGoogleAccessToken } from './firebase.ts';
import type {
  BuyerRegistration,
  ManagedVenue,
  Performance,
  SmsPreviewMessage,
  TicketRecord,
} from './types/ticket.ts';

type BookingStep = 'seats' | 'register' | 'payment' | 'confirmed';

function parseDashboardRoleFromPath(pathname: string): DashboardRole | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/dashboard/buyer' || clean === '/buyer') return 'buyer';
  if (clean === '/dashboard/organizer' || clean === '/organizer') return 'organizer';
  if (clean === '/dashboard/admin' || clean === '/admin') return 'admin';
  return null;
}

interface PerformanceApiItem extends Performance {
  sessionBookings?: Record<string, string[]>;
}

const STEP_LABELS: { key: BookingStep; title: string }[] = [
  { key: 'seats', title: '۱. انتخاب صندلی' },
  { key: 'register', title: '۲. ثبت‌نام' },
  { key: 'payment', title: '۳. پرداخت آنلاین' },
  { key: 'confirmed', title: '۴. دریافت شماره بلیط' },
];

function MainApp() {
  const [performances, setPerformances] = useState<PerformanceApiItem[]>(INITIAL_PERFORMANCES);
  const [venues, setVenues] = useState<ManagedVenue[]>(DEFAULT_SEEDED_VENUES);
  const [selectedPerformanceId, setSelectedPerformanceId] = useState<string>(
    INITIAL_PERFORMANCES[0]?.id ?? '',
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    INITIAL_PERFORMANCES[0]?.sessions[0]?.id ?? 's1',
  );
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [vipLoungeEnabled, setVipLoungeEnabled] = useState<boolean>(false);
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('q') ?? '';
    } catch {
      return '';
    }
  });
  const [activeVenueId, setActiveVenueId] = useState<string | null>(() => {
    try {
      const m = /^\/venues\/([^/?#]+)/.exec(window.location.pathname);
      if (!m) return null;
      const vid = decodeURIComponent(m[1]);
      return DEFAULT_SEEDED_VENUES.some((v) => v.id === vid) ? vid : null;
    } catch {
      return null;
    }
  });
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
  const [dashboardRoute, setDashboardRoute] = useState<DashboardRole | null>(() => {
    try {
      return parseDashboardRoleFromPath(window.location.pathname);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncRoute = () => {
      try {
        const parsed = parseDashboardRoleFromPath(window.location.pathname);
        setDashboardRoute(parsed);
        if (parsed && !window.location.pathname.startsWith('/dashboard/')) {
          window.history.replaceState({}, '', `/dashboard/${parsed}`);
        }
      } catch {
        // Ignore restricted history APIs
      }
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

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
      if (Array.isArray(data.performances)) {
        setPerformances(data.performances);
        if (data.performances.length > 0) {
          setSelectedPerformanceId((prevId) => {
            const exists = data.performances!.some((p) => p.id === prevId);
            return exists ? prevId : data.performances![0].id;
          });
        }
      }
    } catch {
      // Keep initial catalog if network temporarily unavailable
    }
  }, []);

  const refreshVenues = useCallback(async () => {
    try {
      const res = await fetch('/api/venues');
      if (!res.ok) return;
      const data = (await res.json()) as { venues?: ManagedVenue[] };
      if (Array.isArray(data.venues)) {
        setVenues(data.venues);
      }
    } catch {
      // Keep default seeded venues on transient network errors
    }
  }, []);

  useEffect(() => {
    void refreshPerformances();
    void refreshVenues();
  }, [refreshPerformances, refreshVenues]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get('q');
      if (qParam) {
        setSearchQuery(qParam);
        window.setTimeout(() => {
          const el = document.getElementById('performances');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }

      const venueMatch = /^\/venues\/([^/?#]+)/.exec(window.location.pathname);
      if (venueMatch) {
        const vid = decodeURIComponent(venueMatch[1]);
        const vMeta = venues.find((v) => v.id === vid);
        if (vMeta) {
          setActiveVenueId(vMeta.id);
          window.setTimeout(() => {
            const el = document.getElementById('iran-venues');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 150);
        }
      }

      const eventMatch = /^\/events\/([^/?#]+)/.exec(window.location.pathname);
      const sharedId = eventMatch ? decodeURIComponent(eventMatch[1]) : params.get('show');
      if (!sharedId) return;
      const target = performances.find((p) => p.id === sharedId);
      if (!target) return;
      const requestedSession = params.get('session');
      const resolvedSession =
        requestedSession && target.sessions.some((s) => s.id === requestedSession)
          ? requestedSession
          : (target.sessions[0]?.id ?? 's1');
      const bookedForSession = new Set(
        target.sessionBookings?.[resolvedSession] ?? target.initialBookedSeats,
      );
      const requestedSeatsRaw = params.get('seats') ?? '';
      const validInvitedSeats = Array.from(
        new Set(
          requestedSeatsRaw
            .split(',')
            .map((s) => s.trim())
            .filter(
              (s) =>
                isValidSeatIdForLayout(s, target.seatLayout) && !bookedForSession.has(s),
            ),
        ),
      ).slice(0, 6);

      setSelectedPerformanceId(target.id);
      setSelectedSessionId(resolvedSession);
      setSelectedSeats(validInvitedSeats);
      setStep('seats');
      window.setTimeout(() => {
        const el = document.getElementById('booking');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);

      if (params.has('show') || params.has('seats') || params.has('session')) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.pathname = `/events/${encodeURIComponent(target.id)}`;
        cleanUrl.searchParams.delete('show');
        cleanUrl.searchParams.delete('session');
        cleanUrl.searchParams.delete('seats');
        window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
      }
    } catch {
      // Ignore malformed URL
    }
  }, [performances]);

  const activePerformance = useMemo<PerformanceApiItem | undefined>(
    () =>
      performances.find((p) => p.id === selectedPerformanceId) ?? performances[0],
    [performances, selectedPerformanceId],
  );

  useDynamicSeoHead(performances, activePerformance, activeVenueId, venues, dashboardRoute);

  const bookedSeats = useMemo(() => {
    if (!activePerformance) return [];
    const map = activePerformance.sessionBookings;
    if (map && map[selectedSessionId]) {
      return map[selectedSessionId];
    }
    return activePerformance.initialBookedSeats;
  }, [activePerformance, selectedSessionId]);

  const totalAmount = useMemo(() => {
    if (!activePerformance) return 0;
    const seatMap = buildSeatMap(activePerformance);
    const selectedSet = new Set(selectedSeats);
    const seatsSubtotal = seatMap
      .filter((s) => selectedSet.has(s.id))
      .reduce((acc, s) => acc + s.price, 0);
    const loungeFee =
      vipLoungeEnabled && selectedSeats.length > 0
        ? selectedSeats.length * VIP_LOUNGE_PRICE_PER_SEAT
        : 0;
    const grossSubtotal = seatsSubtotal + loungeFee;
    const evalRes = appliedPromoCode
      ? evaluatePromoCode(appliedPromoCode, grossSubtotal, selectedSeats.length)
      : null;
    const discountAmount = evalRes && evalRes.valid ? evalRes.discountAmount : 0;
    const subtotal = Math.max(0, grossSubtotal - discountAmount);
    return subtotal + Math.round(subtotal * 0.09);
  }, [activePerformance, selectedSeats, vipLoungeEnabled, appliedPromoCode]);

  const navigateToDashboard = useCallback((role: DashboardRole) => {
    setDashboardRoute(role);
    try {
      const targetPath = `/dashboard/${role}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // Ignore restricted history APIs
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateHome = useCallback((sectionId?: string) => {
    setDashboardRoute(null);
    setActiveVenueId(null);
    try {
      const targetUrl = sectionId ? `/#${sectionId}` : '/';
      window.history.pushState({}, '', targetUrl);
    } catch {
      // Ignore restricted history APIs
    }
    if (!sectionId || sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (sectionId === 'profile' || sectionId === 'organizer' || sectionId === 'admin') {
      const nextRole: DashboardRole =
        sectionId === 'profile' ? 'buyer' : sectionId === 'organizer' ? 'organizer' : 'admin';
      navigateToDashboard(nextRole);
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
    setActiveVenueId(null);
    setSelectedSessionId(target.sessions[0]?.id ?? 's1');
    setSelectedSeats([]);
    setVipLoungeEnabled(false);
    setAppliedPromoCode('');
    setStep('seats');
    setIssuedTicket(null);
    try {
      window.history.replaceState({}, '', `/events/${encodeURIComponent(target.id)}`);
    } catch {
      // Ignore restricted history APIs
    }
    window.setTimeout(() => scrollToSection('booking'), 50);
  };

  const handleSelectVenue = (venueId: string | null) => {
    setActiveVenueId(venueId);
    try {
      window.history.replaceState(
        {},
        '',
        venueId ? `/venues/${encodeURIComponent(venueId)}` : '/',
      );
    } catch {
      // Ignore restricted history APIs
    }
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
    if (
      msg.id.startsWith('sms-reminder-') ||
      msg.id.startsWith('sms-invite-') ||
      !code
    ) {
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
    setVipLoungeEnabled(false);
    setAppliedPromoCode('');
    setStep('seats');
    scrollToSection('performances');
  };

  const stepIndex = STEP_LABELS.findIndex((s) => s.key === step);

  if (dashboardRoute) {
    return (
      <>
        <DashboardLayout
          activeRole={dashboardRoute}
          onSelectRole={navigateToDashboard}
          onNavigateHome={navigateHome}
        >
          {dashboardRoute === 'buyer' && (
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
              onNavigateToPerformances={() => navigateHome('performances')}
            />
          )}

          {dashboardRoute === 'organizer' && (
            <OrganizerDashboard
              lastIssuedTicketId={issuedTicket?.id ?? null}
              venues={venues}
              onPerformancesChanged={() => void refreshPerformances()}
              onVenuesChanged={() => void refreshVenues()}
            />
          )}

          {dashboardRoute === 'admin' && (
            <AdminAnalytics
              embedded
              lastIssuedTicketId={issuedTicket?.id ?? null}
              venues={venues}
              onPerformancesChanged={() => void refreshPerformances()}
              onVenuesChanged={() => void refreshVenues()}
            />
          )}
        </DashboardLayout>

        <SmsPreviewToast
          messages={smsQueue}
          onDismiss={(id) =>
            setSmsQueue((prev) => prev.filter((item) => item.id !== id))
          }
          onQuickFillCode={handleQuickFillFromSms}
        />
      </>
    );
  }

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
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
        />

        {/* Interactive 4-Step Booking Section */}
        <section id="booking" className="section-band-alt">
          <div className="container-shell">
            <div className="no-print mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="section-kicker">رزرو آنلاین بلیط</p>
                <h2 className="section-heading mt-2">
                  مراحل انتخاب صندلی و صدور بلیط
                </h2>
              </div>

              {/* Stepper Bar */}
              <ol className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-default)] bg-[#14141B]/95 p-1.5 shadow-[var(--shadow-soft)] backdrop-blur-sm">
                {STEP_LABELS.map((item, idx) => {
                  const isActive = item.key === step;
                  const isDone = idx < stepIndex;
                  return (
                    <li
                      key={item.key}
                      className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium transition-all duration-200 ${
                        isActive
                          ? 'bg-gradient-to-l from-[#E8BE6E] to-[#D4A34C] font-bold text-[#0E0E11] shadow-[0_6px_18px_-8px_rgba(212,163,76,0.75)]'
                          : isDone
                            ? 'bg-[#D4A34C]/16 text-[var(--accent-gold-bright)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {item.title}
                    </li>
                  );
                })}
              </ol>
            </div>

            <div key={step} className="step-panel-enter">
              {step === 'seats' && !activePerformance && (
                <div className="surface-card border-dashed p-10 text-center">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    در حال حاضر اجرایی برای انتخاب صندلی فعال نیست.
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    می‌توانید از داشبورد برگزارکننده یا داشبورد ادمین سالن، کنسرت یا نمایش جدیدی تعریف کنید.
                  </p>
                  <button
                    type="button"
                    onClick={() => scrollToSection('admin')}
                    className="btn-gold-modern mt-5 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-bold text-[#0E0E11]"
                  >
                    ورود به داشبورد تعریف اجرا
                  </button>
                </div>
              )}

              {step === 'seats' && activePerformance && (
                <SeatMap
                  performance={activePerformance}
                  selectedSessionId={selectedSessionId}
                  onChangeSession={handleChangeSession}
                  bookedSeats={bookedSeats}
                  selectedSeats={selectedSeats}
                  vipLoungeEnabled={vipLoungeEnabled}
                  onToggleVipLounge={() => setVipLoungeEnabled((prev) => !prev)}
                  appliedPromoCode={appliedPromoCode}
                  onChangePromoCode={setAppliedPromoCode}
                  onToggleSeat={handleToggleSeat}
                  onSetSeats={setSelectedSeats}
                  onClearSeats={() => setSelectedSeats([])}
                  onSmsPreview={handleSmsPreview}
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

              {step === 'payment' && activePerformance && (
                <PaymentGateway
                  performance={activePerformance}
                  sessionId={selectedSessionId}
                  selectedSeats={selectedSeats}
                  vipLoungeEnabled={vipLoungeEnabled}
                  promoCode={
                    appliedPromoCode &&
                    evaluatePromoCode(
                      appliedPromoCode,
                      buildSeatMap(activePerformance)
                        .filter((s) => selectedSeats.includes(s.id))
                        .reduce((acc, s) => acc + s.price, 0) +
                        (vipLoungeEnabled ? selectedSeats.length * VIP_LOUNGE_PRICE_PER_SEAT : 0),
                      selectedSeats.length,
                    ).valid
                      ? appliedPromoCode
                      : ''
                  }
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
          </div>
        </section>

        <VenueShowcase />

        <TicketLookup
          firebaseUser={firebaseUser}
          lastIssuedTicket={issuedTicket}
        />

        <SeoFaqVenueHub
          performances={performances}
          venues={venues}
          onSelectPerformance={handleSelectPerformanceForBooking}
          activeVenueId={activeVenueId}
          onSelectVenue={handleSelectVenue}
        />
      </main>

      <footer className="no-print bg-[var(--surface-canvas)] py-12">
        <div className="container-shell flex flex-col items-center justify-between gap-6 text-xs text-[var(--text-muted)] md:flex-row">
          <div className="text-center md:text-right">
            <div className="font-display text-base font-bold text-[var(--text-primary)]">
              تالار هنر پارس
            </div>
            <p className="mt-1.5 text-[var(--text-muted)]">
              تمامی حقوق فروش بلیط و پشتیبانی سالن محفوظ است · پشتیبانی تلفنی: ۰۲۱-۸۸۹۰۱۲۳۴
            </p>
          </div>

          <nav
            aria-label="پیوندهای اصلی فوتر"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-xs"
          >
            <button
              type="button"
              onClick={() => scrollToSection('performances')}
              className="transition-colors duration-150 hover:text-[var(--accent-gold-bright)]"
            >
              برنامه‌ها و کنسرت‌ها
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('booking')}
              className="transition-colors duration-150 hover:text-[var(--accent-gold-bright)]"
            >
              انتخاب صندلی
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('venue')}
              className="transition-colors duration-150 hover:text-[var(--accent-gold-bright)]"
            >
              سالن‌ها
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq-guide')}
              className="transition-colors duration-150 hover:text-[var(--accent-gold-bright)]"
            >
              راهنما و سوالات متداول
            </button>
          </nav>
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
