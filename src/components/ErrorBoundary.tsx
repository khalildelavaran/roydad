import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'خطای غیرمنتظره‌ای رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-screen items-center justify-center bg-[#0E0E11] p-6 text-[#F5F2EB]"
        >
          <div className="max-w-md rounded-xl border border-rose-500/40 bg-[#16161B] p-6 text-center">
            <h2 className="text-lg font-bold">بروز خطا در سامانه</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#B8B2A6]">
              مشکلی در بارگذاری بخش فعلی پیش آمد. لطفاً صفحه را مجدداً بارگذاری کنید.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#D4A34C] px-5 py-2 text-xs font-semibold text-[#0E0E11]"
            >
              بارگذاری مجدد صفحه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
