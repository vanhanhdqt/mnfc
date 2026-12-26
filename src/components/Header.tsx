import React from 'react';

export type StudioTab = 'analyzer' | 'local' | 'history' | 'guide';

interface HeaderProps {
  activeTab: StudioTab;
  historyCount: number;
  onSelectTab: (tab: StudioTab) => void;
  onQuickNewLink: () => void;
}

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: 'analyzer', label: 'Phòng phân tích' },
  { id: 'local', label: 'Xử lý tệp cục bộ' },
  { id: 'history', label: 'Lịch sử thiết bị' },
  { id: 'guide', label: 'Hướng dẫn & Pháp lý' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  historyCount,
  onSelectTab,
  onQuickNewLink,
}) => {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 md:gap-8 px-4 py-3.5 sm:px-6 sm:py-4">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('analyzer')}
          className="text-left text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          Suno Downloader Studio
        </button>

        {/* Zone 2: Single-line navigation links */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const label =
              item.id === 'history' && historyCount > 0
                ? `${item.label} (${historyCount})`
                : item.label;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                  isActive
                    ? 'border-amber-600 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onQuickNewLink}
            className="min-h-[40px] rounded-lg bg-amber-600 px-3 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-white transition-colors duration-150 hover:bg-amber-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
          >
            Dán liên kết mới
          </button>
        </div>
      </div>

      {/* Mobile navigation strip (scrollable single-line buttons, >=44px touch target) */}
      <nav
        aria-label="Điều hướng di động"
        className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const label =
            item.id === 'history' && historyCount > 0
              ? `${item.label} (${historyCount})`
              : item.label;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[44px] rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
