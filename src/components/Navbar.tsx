import { CalendarCheck, Compass, Heart, Store } from 'lucide-react';
import { APP_NAME } from '../brand';

export type AppMode = 'client' | 'business';
export type ClientTab = 'discover' | 'bookings' | 'favorites';

interface NavbarProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  clientTab: ClientTab;
  onClientTabChange: (tab: ClientTab) => void;
  upcomingCount: number;
  favoritesCount: number;
  onGoHome: () => void;
}

export function Navbar({
  mode,
  onModeChange,
  clientTab,
  onClientTabChange,
  upcomingCount,
  favoritesCount,
  onGoHome,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <button
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85 cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6C47FF] text-white shadow-sm shadow-[#6C47FF]/25">
            <CalendarCheck className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <div>
            <span className="font-display text-xl font-extrabold tracking-tight text-slate-900">
              {APP_NAME.toLowerCase()}
            </span>
            {mode === 'business' && (
              <span className="ml-1.5 rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Biz
              </span>
            )}
          </div>
        </button>

        {/* Center nav for client mode */}
        {mode === 'client' && (
          <nav className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
            <button
              onClick={() => onClientTabChange('discover')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer ${
                clientTab === 'discover'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Compass className="h-4 w-4 text-[#6C47FF]" />
              Odkrywaj
            </button>
            <button
              onClick={() => onClientTabChange('bookings')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer ${
                clientTab === 'bookings'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarCheck className="h-4 w-4 text-[#6C47FF]" />
              Moje wizyty
              {upcomingCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6C47FF] px-1.5 text-[11px] font-bold text-white">
                  {upcomingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => onClientTabChange('favorites')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer ${
                clientTab === 'favorites'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Heart className="h-4 w-4 text-rose-500" />
              Ulubione
              {favoritesCount > 0 && (
                <span className="text-xs font-semibold text-slate-400">({favoritesCount})</span>
              )}
            </button>
          </nav>
        )}

        {/* Right mode toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onModeChange(mode === 'client' ? 'business' : 'client')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all cursor-pointer ${
              mode === 'business'
                ? 'bg-[#6C47FF] text-white shadow-sm hover:bg-[#5634E0]'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Store className="h-4 w-4" />
            <span className="hidden sm:inline">
              {mode === 'business' ? 'Wróć do strefy klienta' : 'Dla salonów'}
            </span>
            <span className="sm:hidden">{mode === 'business' ? 'Klient' : 'Biz'}</span>
          </button>
        </div>
      </div>

      {/* Mobile bottom-style subnav for client mode */}
      {mode === 'client' && (
        <div className="flex md:hidden border-t border-slate-100 bg-white px-2 py-1.5 justify-around">
          <button
            onClick={() => onClientTabChange('discover')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              clientTab === 'discover' ? 'bg-[#F0ECFF] text-[#5634E0]' : 'text-slate-600'
            }`}
          >
            <Compass className="h-4 w-4" />
            Odkrywaj
          </button>
          <button
            onClick={() => onClientTabChange('bookings')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              clientTab === 'bookings' ? 'bg-[#F0ECFF] text-[#5634E0]' : 'text-slate-600'
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            Wizyty {upcomingCount > 0 ? `(${upcomingCount})` : ''}
          </button>
          <button
            onClick={() => onClientTabChange('favorites')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              clientTab === 'favorites' ? 'bg-[#F0ECFF] text-[#5634E0]' : 'text-slate-600'
            }`}
          >
            <Heart className="h-4 w-4" />
            Ulubione
          </button>
        </div>
      )}
    </header>
  );
}
