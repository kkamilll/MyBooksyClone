import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, hasStarted, ownerSession } from './api';
import { APP_NAME, APP_TAGLINE } from './brand';
import { BookingModal } from './components/BookingModal';
import { BusinessAuth } from './components/BusinessAuth';
import { BusinessPanel } from './components/BusinessPanel';
import { ClientView } from './components/ClientView';
import { Navbar, type AppMode, type ClientTab } from './components/Navbar';
import { SalonDetailView } from './components/SalonDetailView';
import type { Booking, OwnerUser, SalonDetail, SalonSummary, Service } from './types';

export default function App() {
  const [mode, setMode] = useState<AppMode>('client');
  const [clientTab, setClientTab] = useState<ClientTab>('discover');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Wszystkie');
  const [selectedCity, setSelectedCity] = useState('Wszystkie miasta');
  const [sortBy, setSortBy] = useState('recommended');

  // Data
  const [salons, setSalons] = useState<SalonSummary[]>([]);
  const [allSalons, setAllSalons] = useState<SalonSummary[]>([]);
  const [loadingSalons, setLoadingSalons] = useState(true);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeSalon, setActiveSalon] = useState<SalonDetail | null>(null);
  const [cities, setCities] = useState<string[]>([]);

  // Salon owner session
  const [owner, setOwner] = useState<OwnerUser | null>(null);
  const [checkingOwner, setCheckingOwner] = useState(Boolean(ownerSession.get()));

  // Booking modal state
  const [bookingModalState, setBookingModalState] = useState<{
    salon: SalonDetail;
    service?: Service | null;
    staffId?: number | 'any';
    rescheduleBooking?: Booking | null;
  } | null>(null);

  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  function showToast(msg: string, error = false) {
    setToast({ msg, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  function errorMessage(err: unknown) {
    return err instanceof Error ? err.message : 'Wystąpił nieoczekiwany błąd.';
  }

  /** Runs an async UI action and reports failures as a toast instead of crashing silently. */
  async function safely(action: () => Promise<void>) {
    try {
      await action();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  }

  const lastFetch = useRef(0);
  const fetchSalons = useCallback(async () => {
    const id = ++lastFetch.current; // odpowiedź na starsze zapytanie nie nadpisze nowszej
    try {
      const [filtered, all] = await Promise.all([
        api.getSalons({
          q: searchQuery,
          category: selectedCategory,
          city: selectedCity,
          sort: sortBy,
        }),
        api.getSalons(),
      ]);
      if (id !== lastFetch.current) return;
      setSalons(filtered);
      setAllSalons(all);
      setLoadError(null);
      api.getCities().then(setCities).catch(() => {});
    } catch (err) {
      if (id !== lastFetch.current) return;
      setLoadError(
        err instanceof TypeError
          ? 'Brak połączenia z serwerem. Upewnij się, że API działa (npm run dev).'
          : errorMessage(err)
      );
    } finally {
      setLoadingSalons(false);
    }
  }, [searchQuery, selectedCategory, selectedCity, sortBy]);

  const fetchBookings = useCallback(async () => {
    try {
      setBookings(await api.getBookings());
    } catch {
      /* surfaced via loadError banner */
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(fetchSalons, 200); // bez zapytania przy każdej literze
    return () => window.clearTimeout(timer);
  }, [fetchSalons]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Restore owner session on load
  useEffect(() => {
    if (!ownerSession.get()) return;
    api
      .me()
      .then(setOwner)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) ownerSession.set(null);
      })
      .finally(() => setCheckingOwner(false));
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => {});
    setOwner(null);
    showToast('Wylogowano z panelu salonu.');
  }

  const handleOpenSalon = (salonId: number) =>
    safely(async () => {
      const detail = await api.getSalon(salonId);
      setActiveSalon(detail);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

  const handleQuickBook = (salonId: number, service: Service) =>
    safely(async () => {
      const detail = await api.getSalon(salonId);
      setBookingModalState({ salon: detail, service, staffId: 'any' });
    });

  const handleToggleFavorite = (salonId: number) =>
    safely(async () => {
      const res = await api.toggleFavorite(salonId);
      setSalons((prev) => prev.map((s) => (s.id === salonId ? { ...s, is_favorite: res.is_favorite } : s)));
      setAllSalons((prev) => prev.map((s) => (s.id === salonId ? { ...s, is_favorite: res.is_favorite } : s)));
      if (activeSalon && activeSalon.id === salonId) {
        setActiveSalon({ ...activeSalon, is_favorite: res.is_favorite });
      }
      showToast(res.is_favorite ? 'Dodano do ulubionych' : 'Usunięto z ulubionych');
    });

  const handleCancelBooking = (bookingId: number) => {
    if (!window.confirm('Odwołać tę wizytę?')) return;
    return safely(async () => {
      await api.updateBooking(bookingId, { status: 'cancelled' });
      await fetchBookings();
      showToast('Wizyta została odwołana.');
    });
  };

  const handleRescheduleBooking = (booking: Booking) =>
    safely(async () => {
      const detail = await api.getSalon(booking.salon_id);
      setBookingModalState({ salon: detail, rescheduleBooking: booking });
    });

  const upcomingCount = bookings.filter((b) => b.status === 'confirmed' && !hasStarted(b)).length;
  const favoritesCount = allSalons.filter((s) => s.is_favorite).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      <Navbar
        mode={mode}
        onModeChange={(m) => {
          setMode(m);
          setActiveSalon(null);
        }}
        clientTab={clientTab}
        onClientTabChange={(tab) => {
          setClientTab(tab);
          setActiveSalon(null);
        }}
        upcomingCount={upcomingCount}
        favoritesCount={favoritesCount}
        onGoHome={() => {
          setMode('client');
          setClientTab('discover');
          setActiveSalon(null);
        }}
      />

      <main className="flex-1">
        {loadError && (
          <div className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <span>{loadError}</span>
              <button
                onClick={() => {
                  fetchSalons();
                  fetchBookings();
                }}
                className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Spróbuj ponownie
              </button>
            </div>
          </div>
        )}
        {mode === 'business' ? (
          checkingOwner ? (
            <div className="mx-auto mt-16 h-40 max-w-xl animate-pulse rounded-3xl bg-white" />
          ) : owner ? (
            <BusinessPanel
              user={owner}
              onLogout={handleLogout}
              onError={(msg) => showToast(msg, true)}
              onNotify={(msg) => showToast(msg)}
              onDataChanged={() => {
                fetchSalons();
                fetchBookings();
              }}
            />
          ) : (
            <BusinessAuth
              onAuthenticated={(user) => {
                setOwner(user);
                fetchSalons();
                showToast(`Zalogowano: ${user.salon_name}`);
              }}
            />
          )
        ) : activeSalon ? (
          <SalonDetailView
            salon={activeSalon}
            onBack={() => setActiveSalon(null)}
            onToggleFavorite={handleToggleFavorite}
            onBook={(service, staffId) =>
              setBookingModalState({ salon: activeSalon, service, staffId })
            }
            onError={(msg) => showToast(msg, true)}
            onReviewAdded={() =>
              safely(async () => {
                const updated = await api.getSalon(activeSalon.id);
                setActiveSalon(updated);
                fetchSalons();
              })
            }
          />
        ) : (
          <ClientView
            tab={clientTab}
            salons={clientTab === 'favorites' ? allSalons : salons}
            cities={cities}
            bookings={bookings}
            loadingSalons={loadingSalons}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            selectedCity={selectedCity}
            onCityChange={setSelectedCity}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onOpenSalon={handleOpenSalon}
            onQuickBook={handleQuickBook}
            onToggleFavorite={handleToggleFavorite}
            onCancelBooking={handleCancelBooking}
            onRescheduleBooking={handleRescheduleBooking}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {APP_NAME} - {APP_TAGLINE}
      </footer>

      {bookingModalState && (
        <BookingModal
          salon={bookingModalState.salon}
          initialService={bookingModalState.service}
          initialStaffId={bookingModalState.staffId}
          rescheduleBooking={bookingModalState.rescheduleBooking}
          onClose={() => setBookingModalState(null)}
          onSuccess={() => {
            fetchBookings();
            showToast('Rezerwacja zapisana!');
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${
            toast.error ? 'bg-rose-600' : 'bg-slate-900'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
