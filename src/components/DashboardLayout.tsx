import { useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Briefcase,
  Menu,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';

export type DashboardRole = 'buyer' | 'organizer' | 'admin';

interface DashboardLayoutProps {
  activeRole: DashboardRole;
  onSelectRole: (role: DashboardRole) => void;
  onNavigateHome: (sectionId?: string) => void;
  children: ReactNode;
}

const ROLE_ITEMS: {
  role: DashboardRole;
  href: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof User;
}[] = [
  {
    role: 'buyer',
    href: '/dashboard/buyer',
    label: 'داشبورد خریدار',
    shortLabel: 'خریدار',
    subtitle: 'مدیریت بلیط‌ها، فاکتورها و سوابق خرید',
    icon: User,
  },
  {
    role: 'organizer',
    href: '/dashboard/organizer',
    label: 'داشبورد برگزارکننده',
    shortLabel: 'برگزارکننده',
    subtitle: 'تعریف رویداد، تعرفه‌ها، آمار فروش و پذیرش مهمانان',
    icon: Briefcase,
  },
  {
    role: 'admin',
    href: '/dashboard/admin',
    label: 'داشبورد ادمین',
    shortLabel: 'ادمین',
    subtitle: 'تحلیل فروش ماهانه، مدیریت رویدادها، سالن‌ها و برگزارکنندگان',
    icon: ShieldCheck,
  },
];

export function DashboardLayout({
  activeRole,
  onSelectRole,
  onNavigateHome,
  children,
}: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const current = ROLE_ITEMS.find((item) => item.role === activeRole) ?? ROLE_ITEMS[0];

  const handleRoleClick = (role: DashboardRole) => {
    setSidebarOpen(false);
    onSelectRole(role);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setSidebarOpen(false);
            onNavigateHome();
          }}
          className="block transition-opacity hover:opacity-85"
        >
          <span className="font-display block text-lg font-bold text-[#F5F2EB]">
            تالار هنر پارس
          </span>
          <span className="mt-0.5 block text-[11px] text-[#9E978B]">
            فضای مجزای داشبوردها
          </span>
        </a>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="بستن منوی داشبورد"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-[#B8B2A6] hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="انتخاب داشبورد" className="flex-1 space-y-1.5 p-4">
        <p className="px-3 pb-1.5 text-[11px] font-medium text-[#8C867B]">
          پنل‌های اختصاصی
        </p>
        {ROLE_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.role === activeRole;
          return (
            <a
              key={item.role}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                handleRoleClick(item.role);
              }}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                active
                  ? 'border-[#D4A34C]/45 bg-[#D4A34C]/14 text-[#F5D68E] shadow-[0_8px_24px_-12px_rgba(212,163,76,0.55)]'
                  : 'border-transparent text-[#B8B2A6] hover:border-white/10 hover:bg-white/[0.04] hover:text-[#F5F2EB]'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[#E5BA68]' : 'text-[#8C867B]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </a>
          );
        })}
      </nav>

      <div className="space-y-1.5 border-t border-white/10 p-4">
        <a
          href="/#lookup"
          onClick={(e) => {
            e.preventDefault();
            setSidebarOpen(false);
            onNavigateHome('lookup');
          }}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#B8B2A6] transition-colors hover:bg-white/[0.05] hover:text-[#F5F2EB]"
        >
          <Ticket className="h-4 w-4 shrink-0 text-[#8C867B]" />
          <span>پیگیری بلیط</span>
        </a>
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setSidebarOpen(false);
            onNavigateHome();
          }}
          className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C]/40 hover:bg-[#D4A34C]/10 hover:text-[#F5D68E]"
        >
          <ArrowRight className="h-4 w-4 shrink-0" />
          <span>بازگشت به صفحه اصلی سایت</span>
        </a>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[#0B0B0F] text-[#F5F2EB] lg:flex">
      {/* Desktop persistent sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-l border-white/10 bg-[#101016] lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="منوی داشبوردها"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-l border-white/10 bg-[#101016] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main isolated dashboard workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#0D0D13]/90 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="باز کردن منوی داشبورد"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#D0C9BC] hover:bg-white/[0.08] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-[#F5F2EB] sm:text-lg">
                  {current.label}
                </h1>
                <p className="hidden truncate text-xs text-[#9E978B] sm:block">
                  {current.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-1 rounded-xl border border-white/10 bg-[#14141C] p-1 md:flex lg:hidden">
                {ROLE_ITEMS.map((item) => {
                  const active = item.role === activeRole;
                  return (
                    <a
                      key={item.role}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleRoleClick(item.role);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#D4A34C] text-[#0E0E11]'
                          : 'text-[#B8B2A6] hover:text-white'
                      }`}
                    >
                      {item.shortLabel}
                    </a>
                  );
                })}
              </div>

              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateHome();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-[#F5F2EB] transition-colors hover:border-[#D4A34C]/45 hover:bg-[#D4A34C]/12 hover:text-[#F5D68E]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>صفحه اصلی</span>
              </a>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
