import { useState } from 'react';
import {
  Calendar,
  Clock,
  Heart,
  MapPin,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Star,
  User,
  XCircle,
} from 'lucide-react';
import { formatDatePl, formatDuration, hasStarted, plural } from '../api';
import type { Booking, SalonSummary, Service } from '../types';
import type { ClientTab } from './Navbar';
import { SALON_CATEGORIES } from '../brand';

const CATEGORIES = ['Wszystkie', ...SALON_CATEGORIES];

interface ClientViewProps {
  tab: ClientTab;
  salons: SalonSummary[];
  cities: string[];
  bookings: Booking[];
  loadingSalons: boolean;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  selectedCategory: string;
  onCategoryChange: (c: string) => void;
  selectedCity: string;
  onCityChange: (c: string) => void;
  sortBy: string;
  onSortChange: (s: string) => void;
  onOpenSalon: (salonId: number) => void;
  onQuickBook: (salonId: number, service: Service) => void;
  onToggleFavorite: (salonId: number) => void;
  onCancelBooking: (bookingId: number) => void;
  onRescheduleBooking: (booking: Booking) => void;
}

export function ClientView({
  tab,
  salons,
  cities,
  bookings,
  loadingSalons,
  searchQuery,
  onSearchQueryChange,
  selectedCategory,
  onCategoryChange,
  selectedCity,
  onCityChange,
  sortBy,
  onSortChange,
  onOpenSalon,
  onQuickBook,
  onToggleFavorite,
  onCancelBooking,
  onRescheduleBooking,
}: ClientViewProps) {
  const CITIES = ['Wszystkie miasta', ...cities];
  const [bookingFilter, setBookingFilter] = useState<'upcoming' | 'history'>('upcoming');

  const visibleSalons = tab === 'favorites' ? salons.filter((s) => s.is_favorite) : salons;

  const isUpcoming = (b: Booking) => b.status === 'confirmed' && !hasStarted(b);
  const upcomingBookings = bookings.filter(isUpcoming);
  const historyBookings = bookings.filter((b) => !isUpcoming(b)).reverse();
  const shownBookings = bookingFilter === 'upcoming' ? upcomingBookings : historyBookings;

  if (tab === 'bookings') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Moje wizyty</h1>
            <p className="text-sm text-slate-500">Zarządzaj swoimi rezerwacjami w salonach</p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            <button
              onClick={() => setBookingFilter('upcoming')}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                bookingFilter === 'upcoming'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nadchodzące ({upcomingBookings.length})
            </button>
            <button
              onClick={() => setBookingFilter('history')}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                bookingFilter === 'history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Historia ({historyBookings.length})
            </button>
          </div>
        </div>

        {shownBookings.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Calendar className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-800">
              {bookingFilter === 'upcoming' ? 'Brak nadchodzących wizyt' : 'Brak historii wizyt'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Wybierz salon w zakładce Odkrywaj i zarezerwuj termin w kilka sekund.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {shownBookings.map((b) => (
              <div
                key={b.id}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="flex flex-col sm:flex-row">
                  <img
                    src={b.salon_image}
                    alt={b.salon_name}
                    onClick={() => onOpenSalon(b.salon_id)}
                    className="h-36 sm:h-auto sm:w-44 object-cover cursor-pointer"
                  />
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            isUpcoming(b)
                              ? 'bg-emerald-50 text-emerald-700'
                              : b.status === 'cancelled'
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isUpcoming(b) ? 'Potwierdzona' : b.status === 'cancelled' ? 'Odwołana' : 'Zakończona'}
                        </span>
                        <span className="text-lg font-extrabold text-slate-900">{b.total_price} zł</span>
                      </div>

                      <h3
                        onClick={() => onOpenSalon(b.salon_id)}
                        className="mt-2 text-lg font-bold text-slate-900 hover:text-[#6C47FF] cursor-pointer"
                      >
                        {b.salon_name}
                      </h3>
                      <p className="text-sm font-semibold text-[#6C47FF]">{b.service_name}</p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          <Calendar className="h-3.5 w-3.5 text-[#6C47FF]" />
                          {formatDatePl(b.date)}
                        </span>
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          <Clock className="h-3.5 w-3.5 text-[#6C47FF]" />
                          {b.start_time} - {b.end_time}
                        </span>
                        <span className="flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {b.staff_name}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {b.salon_address}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      {isUpcoming(b) ? (
                        <>
                          <button
                            onClick={() => onRescheduleBooking(b)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Zmień termin
                          </button>
                          <button
                            onClick={() => onCancelBooking(b.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Odwołaj wizytę
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => onOpenSalon(b.salon_id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6C47FF] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#5634E0] cursor-pointer"
                        >
                          Umów ponownie
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Hero Banner only on Discover */}
      {tab === 'discover' && (
        <section className="relative overflow-hidden bg-slate-900 text-white">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-25"
            style={{
              backgroundImage:
                'url(https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1600&q=80)',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/75 to-[#2A1A80]/70" />

          <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#C9BBFF] backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Rezerwuj 24/7 bez dzwonienia
              </span>
              <h1 className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Znajdź najlepszy salon <span className="text-[#A894FF]">w Twoim mieście</span>
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-300">
                Barber, fryzjer, manicure, SPA i kosmetologia - sprawdzaj wolne terminy na żywo i umawiaj wizyty w 30 sekund.
              </p>
            </div>

            {/* Search bar */}
            <div className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-3xl rounded-2xl bg-white p-2 shadow-xl shadow-slate-950/25">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Szukaj usługi lub salonu (np. barber, hybryda, Kobido)..."
                  className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <div className="h-px sm:h-auto sm:w-px bg-slate-200" />
              <div className="relative sm:w-48">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C47FF]" />
                <select
                  value={selectedCity}
                  onChange={(e) => onCityChange(e.target.value)}
                  className="w-full appearance-none rounded-xl bg-transparent py-2.5 pl-9 pr-6 text-sm font-semibold text-slate-800 focus:outline-none cursor-pointer"
                >
                  {CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category pills */}
            <div className="mt-6 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => onCategoryChange(cat)}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#6C47FF] text-white shadow-sm'
                        : 'bg-white/10 text-white/90 hover:bg-white/20 backdrop-blur-xs'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main list section */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {tab === 'favorites'
                ? 'Twoje ulubione salony'
                : selectedCategory === 'Wszystkie'
                ? 'Polecane salony'
                : `Salony: ${selectedCategory}`}
            </h2>
            <p className="text-sm text-slate-500">
              Znaleziono {plural(visibleSalons.length, 'miejsce', 'miejsca', 'miejsc')}
              {selectedCity !== 'Wszystkie miasta' && tab === 'discover' ? ` w: ${selectedCity}` : ''}
            </p>
          </div>

          {tab === 'discover' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Sortuj:</span>
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#6C47FF] focus:outline-none cursor-pointer"
              >
                <option value="recommended">Polecane</option>
                <option value="rating">Najwyżej oceniane</option>
                <option value="reviews">Najwięcej opinii</option>
              </select>
            </div>
          )}
        </div>

        {loadingSalons ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-96 animate-pulse rounded-3xl bg-white border border-slate-200/70" />
            ))}
          </div>
        ) : visibleSalons.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Scissors className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-800">
              {tab === 'favorites' ? 'Nie masz jeszcze ulubionych salonów' : 'Brak wyników dla tych filtrów'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {tab === 'favorites'
                ? 'Kliknij serduszko na karcie salonu, aby zapisać go na później.'
                : 'Spróbuj zmienić frazę wyszukiwania, kategorię lub miasto.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleSalons.map((salon) => (
              <article
                key={salon.id}
                className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              >
                {/* Cover image */}
                <div
                  onClick={() => onOpenSalon(salon.id)}
                  className="relative h-48 w-full overflow-hidden bg-slate-200 cursor-pointer"
                >
                  <img
                    src={salon.image_url}
                    alt={salon.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

                  <div className="absolute top-3 left-3 flex gap-1.5">
                    <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-xs">
                      {salon.category}
                    </span>
                    {salon.is_promoted && (
                      <span className="rounded-full bg-[#6C47FF] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        TOP
                      </span>
                    )}
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(salon.id);
                    }}
                    aria-label={salon.is_favorite ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}
                    className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-xs transition-transform hover:scale-110 cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${salon.is_favorite ? 'fill-rose-500 text-rose-500' : ''}`}
                    />
                  </button>

                  <div className="absolute bottom-3 right-3 rounded-xl bg-slate-950/75 px-2.5 py-1 text-right text-white backdrop-blur-xs">
                    <div className="flex items-center justify-end gap-1 text-sm font-extrabold">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {salon.review_count > 0 ? salon.rating.toFixed(1) : 'Nowy'}
                    </div>
                    <div className="text-[10px] text-white/75">{plural(salon.review_count, 'opinia', 'opinie', 'opinii')}</div>
                  </div>
                </div>

                {/* Info */}
                <div className="flex flex-1 flex-col p-5">
                  <div onClick={() => onOpenSalon(salon.id)} className="cursor-pointer">
                    <h3 className="text-lg font-extrabold text-slate-900 transition-colors group-hover:text-[#6C47FF]">
                      {salon.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {salon.city}, {salon.district} • {salon.address.split(',')[0]}
                      </span>
                    </p>
                  </div>

                  {/* Services preview */}
                  <div className="mt-4 flex-1 divide-y divide-slate-100 border-t border-slate-100 pt-2">
                    {salon.services_preview.map((srv) => (
                      <div key={srv.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-800">{srv.name}</div>
                          <div className="text-[11px] text-slate-400">{formatDuration(srv.duration_min)}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="text-xs font-extrabold text-slate-900">{srv.price_pln} zł</span>
                          <button
                            onClick={() => onQuickBook(salon.id, srv)}
                            className="rounded-lg bg-[#F0ECFF] px-2.5 py-1 text-[11px] font-bold text-[#4B2BC9] transition-colors hover:bg-[#6C47FF] hover:text-white cursor-pointer"
                          >
                            Umów
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={() => onOpenSalon(salon.id)}
                    className="mt-3 w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-[#6C47FF] hover:text-[#6C47FF] cursor-pointer"
                  >
                    Zobacz wszystkie usługi i opinie
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
