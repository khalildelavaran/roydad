import { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface HeaderProps {
  onNavigate: (sectionId: string) => void;
  onStartQuickBooking: () => void;
}

const NAV_ITEMS = [
  { id: 'performances', href: '#performances', label: 'اجراها' },
  { id: 'profile', href: '/dashboard/buyer', label: 'داشبورد خریدار' },
  { id: 'organizer', href: '/dashboard/organizer', label: 'داشبورد برگزارکننده' },
  { id: 'admin', href: '/dashboard/admin', label: 'داشبورد ادمین' },
  { id: 'lookup', href: '#lookup', label: 'پیگیری بلیط' },
] as const;

export function Header({ onNavigate, onStartQuickBooking }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (sectionId: string) => {
    setMobileMenuOpen(false);
    onNavigate(sectionId);
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[#0C0C10]/85 shadow-[0_12px_36px_-18px_rgba(0,0,0,0.92),inset_0_-1px_0_rgba(255,255,255,0.03)] backdrop-blur-xl">
      <div className="container-shell flex items-center justify-between gap-4 py-3.5 md:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('top');
          }}
          className="font-display shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--accent-gold-bright)]"
        >
          تالار هنر پارس
        </a>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="منوی اصلی"
          className="hidden items-center gap-6 text-sm font-medium text-[var(--text-secondary)] md:flex"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(item.id);
              }}
              className="nav-link-modern shrink-0 whitespace-nowrap py-1 transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu button */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onStartQuickBooking}
            className="btn-gold-modern inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg px-5 py-2 text-xs font-bold text-[#0E0E11]"
          >
            خرید بلیط
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'بستن منو' : 'باز کردن منو'}
            aria-expanded={mobileMenuOpen}
            className="btn-secondary-modern flex h-10 w-10 items-center justify-center rounded-lg md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="accordion-panel md:hidden" data-open={mobileMenuOpen}>
        <div className="accordion-panel-inner">
          <nav
            aria-label="منوی موبایل"
            className="border-t border-[var(--border-subtle)] bg-[#101016]/98 px-5 py-3 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.9)]"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.id);
                  }}
                  className="flex min-h-[44px] items-center rounded-lg px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.06] hover:text-[var(--accent-gold-bright)]"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
