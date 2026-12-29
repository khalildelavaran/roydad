interface HeaderProps {
  onNavigate: (sectionId: string) => void;
  onStartQuickBooking: () => void;
}

export function Header({ onNavigate, onStartQuickBooking }: HeaderProps) {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-[#0E0E11]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('top');
          }}
          className="font-display shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-[#F5F2EB] transition-colors hover:text-[#D4A34C]"
        >
          تالار هنر پارس
        </a>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-[#B8B2A6] md:flex">
          <a
            href="#performances"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('performances');
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F2EB] hover:underline hover:underline-offset-8"
          >
            اجراها
          </a>
          <a
            href="#profile"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('profile');
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F2EB] hover:underline hover:underline-offset-8"
          >
            داشبورد خریدار
          </a>
          <a
            href="#organizer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('organizer');
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F2EB] hover:underline hover:underline-offset-8"
          >
            داشبورد برگزارکننده
          </a>
          <a
            href="#admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('admin');
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F2EB] hover:underline hover:underline-offset-8"
          >
            داشبورد ادمین
          </a>
          <a
            href="#lookup"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('lookup');
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F2EB] hover:underline hover:underline-offset-8"
          >
            پیگیری بلیط
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onStartQuickBooking}
            className="shrink-0 whitespace-nowrap rounded-lg bg-[#D4A34C] px-4 py-2 text-xs font-semibold text-[#0E0E11] transition-colors hover:bg-[#E0B15A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A34C]"
          >
            خرید بلیط
          </button>
        </div>
      </div>
    </header>
  );
}
