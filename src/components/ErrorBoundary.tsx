import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F8F9] dark:bg-[#090F12] p-6 text-center">
          <div className="w-full max-w-md rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-8">
            <h1 className="font-display text-xl font-bold text-[#0E171C] dark:text-[#F1F5F7]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#52646F] dark:text-[#8EA3AF] break-words">
              {this.state.errorMessage.slice(0, 220)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[44px] rounded-xl bg-[#047857] dark:bg-[#10B981] px-6 text-sm font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] transition-colors cursor-pointer"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
