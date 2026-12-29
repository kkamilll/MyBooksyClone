import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  LogOut,
  Pencil,
  Plus,
  Scissors,
  Settings,
  Star,
  Trash2,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { api, formatDatePl, formatDuration, getNextDays, getTodayIso, hasStarted, plural } from '../api';
import { SALON_CATEGORIES } from '../brand';
import type { Booking, OwnerUser, SalonDetail, SalonProfileInput, SalonStats, Service } from '../types';

interface BusinessPanelProps {
  user: OwnerUser;
  onLogout: () => void;
  onDataChanged: () => void;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

type BizTab = 'overview' | 'calendar' | 'services' | 'staff' | 'profile';

export function BusinessPanel({ user, onLogout, onDataChanged, onError, onNotify }: BusinessPanelProps) {
  const selectedSalonId = user.salon_id;
  const [profile, setProfile] = useState<SalonProfileInput | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [bizTab, setBizTab] = useState<BizTab>('overview');
  const [salon, setSalon] = useState<SalonDetail | null>(null);
  const [stats, setStats] = useState<SalonStats | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [calendarDate, setCalendarDate] = useState<string>(getTodayIso());
  const [loading, setLoading] = useState(true);

  // Add/Edit Service form
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [srvCategory, setSrvCategory] = useState('Usługi');
  const [srvName, setSrvName] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvDuration, setSrvDuration] = useState(45);
  const [srvPrice, setSrvPrice] = useState(120);

  // Add Staff form
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [stName, setStName] = useState('');
  const [stRole, setStRole] = useState('');
  const [stBio, setStBio] = useState('');

  // Manual booking form (walk-in / phone)
  const [showManualBooking, setShowManualBooking] = useState(false);
  const [mbServiceId, setMbServiceId] = useState<number>(0);
  const [mbStaffId, setMbStaffId] = useState<number>(0);
  const [mbTime, setMbTime] = useState('12:00');
  const [mbClientName, setMbClientName] = useState('');
  const [mbClientPhone, setMbClientPhone] = useState('');
  const [mbError, setMbError] = useState('');

  const days = getNextDays(14);

  const loadSalonData = useCallback(async () => {
    try {
      const [detail, st, bks] = await Promise.all([
        api.getSalon(selectedSalonId),
        api.getSalonStats(selectedSalonId),
        api.getBookings(selectedSalonId),
      ]);
      setSalon(detail);
      setStats(st);
      setBookings(bks);
      setProfile({
        name: detail.name,
        category: detail.category,
        city: detail.city,
        district: detail.district,
        address: detail.address,
        phone: detail.phone,
        description: detail.description,
        image_url: detail.image_url,
        open_hours: detail.open_hours,
      });
      setMbServiceId((prev) => (detail.services.some((s) => s.id === prev) ? prev : detail.services[0]?.id || 0));
      setMbStaffId((prev) => (detail.staff.some((s) => s.id === prev) ? prev : detail.staff[0]?.id || 0));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Nie udało się wczytać danych salonu.');
    } finally {
      setLoading(false);
    }
  }, [selectedSalonId]);

  useEffect(() => {
    loadSalonData();
  }, [loadSalonData]);

  /** Runs a mutation, refreshes data, and reports errors instead of failing silently. */
  async function mutate(action: () => Promise<unknown>, successMsg?: string) {
    try {
      await action();
      await loadSalonData();
      onDataChanged();
      if (successMsg) onNotify(successMsg);
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Operacja nie powiodła się.');
      return false;
    }
  }

  function handleStatusChange(bookingId: number, status: 'completed' | 'cancelled') {
    if (status === 'cancelled' && !window.confirm('Odwołać tę wizytę?')) return;
    return mutate(
      () => api.updateBooking(bookingId, { status }),
      status === 'completed' ? 'Wizyta oznaczona jako zakończona.' : 'Wizyta odwołana.'
    );
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    await mutate(() => api.updateSalon(selectedSalonId, profile), 'Profil salonu zapisany.');
    setSavingProfile(false);
  }

  function updateProfile<K extends keyof SalonProfileInput>(key: K, value: SalonProfileInput[K]) {
    setProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function openNewServiceForm() {
    setEditingService(null);
    setSrvCategory('Usługi');
    setSrvName('');
    setSrvDesc('');
    setSrvDuration(45);
    setSrvPrice(120);
    setShowServiceForm(true);
  }

  function openEditServiceForm(srv: Service) {
    setEditingService(srv);
    setSrvCategory(srv.category_name);
    setSrvName(srv.name);
    setSrvDesc(srv.description);
    setSrvDuration(srv.duration_min);
    setSrvPrice(srv.price_pln);
    setShowServiceForm(true);
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    if (!salon) return;
    const payload = {
      category_name: srvCategory,
      name: srvName,
      description: srvDesc,
      duration_min: Number(srvDuration),
      price_pln: Number(srvPrice),
    };
    const ok = await mutate(
      () => (editingService ? api.updateService(editingService.id, payload) : api.addService(salon.id, payload)),
      editingService ? 'Usługa zaktualizowana.' : 'Usługa dodana.'
    );
    if (ok) setShowServiceForm(false);
  }

  function handleDeleteService(srv: Service) {
    if (!window.confirm(`Usunąć usługę „${srv.name}” z cennika?`)) return;
    mutate(() => api.deleteService(srv.id), 'Usługa usunięta.');
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!salon || !stName.trim() || !stRole.trim()) return;
    const ok = await mutate(() => api.addStaff(salon.id, { name: stName, role: stRole, bio: stBio }), 'Pracownik dodany.');
    if (ok) {
      setStName('');
      setStRole('');
      setStBio('');
      setShowStaffForm(false);
    }
  }

  function handleDeleteStaff(id: number, name: string) {
    if (!window.confirm(`Usunąć ${name} z zespołu?`)) return;
    mutate(() => api.deleteStaff(id), 'Pracownik usunięty.');
  }

  async function handleManualBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!salon || !mbServiceId || !mbStaffId || !mbClientName.trim()) return;
    setMbError('');
    try {
      await api.createBooking({
        salon_id: salon.id,
        service_id: mbServiceId,
        staff_id: mbStaffId,
        client_name: mbClientName,
        client_phone: mbClientPhone,
        date: calendarDate,
        start_time: mbTime,
        notes: 'Dodano ręcznie w panelu salonu',
        manual: true,
      });
      setMbClientName('');
      setMbClientPhone('');
      onNotify('Wizyta dodana do kalendarza.');
      setShowManualBooking(false);
      await loadSalonData();
      onDataChanged();
    } catch (err) {
      setMbError(err instanceof Error ? err.message : 'Błąd dodawania wizyty');
    }
  }

  const dayBookings = bookings.filter((b) => b.date === calendarDate && b.status !== 'cancelled');
  const openBookings = bookings.filter((b) => b.status === 'confirmed');

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#6C47FF]">
            Panel salonu • {user.email}
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold text-slate-900">{salon?.name || user.salon_name}</h1>
            {salon && (
              <span className="rounded-full bg-[#F0ECFF] px-3 py-1 text-xs font-bold text-[#4B2BC9]">
                {salon.category}
              </span>
            )}
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
          {[
            { id: 'overview', label: 'Przegląd', icon: BarChart3 },
            { id: 'calendar', label: 'Kalendarz', icon: Calendar },
            { id: 'services', label: 'Usługi', icon: Scissors },
            { id: 'staff', label: 'Zespół', icon: Users },
            { id: 'profile', label: 'Profil', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = bizTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setBizTab(t.id as BizTab)}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#6C47FF]' : ''}`} />
                {t.label}
              </button>
            );
          })}
          <button
            onClick={onLogout}
            title="Wyloguj"
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-slate-500 transition-all hover:bg-white hover:text-rose-600 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Wyloguj
          </button>
        </div>
      </div>

      {loading || !salon || !stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white border border-slate-200/80" />
          ))}
        </div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {bizTab === 'overview' && (
            <div className="space-y-6">
              {/* KPI cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    Dzisiejsze wizyty
                    <Calendar className="h-4 w-4 text-[#6C47FF]" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats.today_bookings}</div>
                  <div className="mt-1 text-xs text-slate-400">Aktywne na dziś</div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    Nadchodzące
                    <Clock className="h-4 w-4 text-indigo-500" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats.upcoming_bookings}</div>
                  <div className="mt-1 text-xs text-slate-400">Potwierdzone rezerwacje</div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    Przychód
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats.total_revenue} zł</div>
                  <div className="mt-1 text-xs text-slate-400">Zakończone wizyty: {stats.total_bookings}</div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    Średnia ocena
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats.review_count > 0 ? stats.rating.toFixed(1) : '-'}</div>
                  <div className="mt-1 text-xs text-slate-400">{plural(stats.review_count, 'opinia', 'opinie', 'opinii')}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Upcoming bookings management */}
                <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-slate-900">
                      Wizyty do obsługi ({openBookings.length})
                    </h3>
                    <button
                      onClick={() => setBizTab('calendar')}
                      className="text-xs font-bold text-[#6C47FF] hover:underline cursor-pointer"
                    >
                      Otwórz kalendarz →
                    </button>
                  </div>

                  {openBookings.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">
                      Brak wizyt do obsługi.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {openBookings.map((b) => (
                        <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{b.client_name}</span>
                              <span className="text-xs text-slate-400">{b.client_phone}</span>
                              {hasStarted(b) && (
                                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                  Do zakończenia
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-[#6C47FF]">{b.service_name}</div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {formatDatePl(b.date)} • {b.start_time}–{b.end_time} • {b.staff_name}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="mr-2 text-sm font-extrabold text-slate-900">{b.total_price} zł</span>
                            <button
                              onClick={() => handleStatusChange(b.id, 'completed')}
                              title="Oznacz jako zakończoną"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Zakończ
                            </button>
                            <button
                              onClick={() => handleStatusChange(b.id, 'cancelled')}
                              title="Odwołaj wizytę"
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Odwołaj
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top services */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <h3 className="mb-4 text-base font-extrabold text-slate-900">Najpopularniejsze usługi</h3>
                  {stats.top_services.length === 0 ? (
                    <p className="text-sm text-slate-500">Brak danych sprzedażowych.</p>
                  ) : (
                    <div className="space-y-3">
                      {stats.top_services.map((item, idx) => (
                        <div key={item.name} className="rounded-xl bg-slate-50 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              {idx + 1}. {item.name}
                            </span>
                            <span className="text-xs font-extrabold text-[#6C47FF]">{item.revenue} zł</span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500">
                            {plural(item.bookings_count, 'rezerwacja', 'rezerwacje', 'rezerwacji')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CALENDAR TAB */}
          {bizTab === 'calendar' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {days.map((d) => {
                    const active = calendarDate === d.iso;
                    return (
                      <button
                        key={d.iso}
                        onClick={() => setCalendarDate(d.iso)}
                        className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 transition-all cursor-pointer ${
                          active
                            ? 'border-[#6C47FF] bg-[#6C47FF] text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#6C47FF]'
                        }`}
                      >
                        <span className={`text-[10px] font-semibold uppercase ${active ? 'text-white/80' : 'text-slate-400'}`}>
                          {d.isToday ? 'Dziś' : d.dayShort}
                        </span>
                        <span className="text-base font-bold">{d.dayNum}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => setShowManualBooking((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#6C47FF] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#5634E0] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Dodaj wizytę ręcznie
                </button>
              </div>

              {showManualBooking && (
                <form
                  onSubmit={handleManualBooking}
                  className="rounded-2xl border border-[#6C47FF]/30 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">
                      Nowa wizyta ręczna - {formatDatePl(calendarDate)}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowManualBooking(false)}
                      className="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Zamknij
                    </button>
                  </div>
                  {mbError && (
                    <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {mbError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <select
                      value={mbServiceId}
                      onChange={(e) => setMbServiceId(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                    >
                      {salon.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.price_pln} zł)
                        </option>
                      ))}
                    </select>
                    <select
                      value={mbStaffId}
                      onChange={(e) => setMbStaffId(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                    >
                      {salon.staff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={mbTime}
                      onChange={(e) => setMbTime(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                    />
                    <input
                      type="text"
                      required
                      value={mbClientName}
                      onChange={(e) => setMbClientName(e.target.value)}
                      placeholder="Imię klienta"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="tel"
                      required
                      value={mbClientPhone}
                      onChange={(e) => setMbClientPhone(e.target.value)}
                      placeholder="Telefon klienta"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Zapisz w kalendarzu
                    </button>
                  </div>
                </form>
              )}

              {/* Staff columns schedule */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {salon.staff.map((st) => {
                  const stBookings = dayBookings.filter((b) => b.staff_id === st.id);
                  return (
                    <div key={st.id} className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-xs">
                      <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 p-4">
                        <img src={st.avatar_url} alt={st.name} className="h-10 w-10 rounded-full object-cover" />
                        <div>
                          <div className="text-sm font-bold text-slate-900">{st.name}</div>
                          <div className="text-xs text-slate-500">
                            {plural(stBookings.length, 'wizyta', 'wizyty', 'wizyt')}
                          </div>
                        </div>
                      </div>
                      <div className="p-4 space-y-2.5 min-h-[200px]">
                        {stBookings.length === 0 ? (
                          <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                            Wolny dzień - brak rezerwacji
                          </div>
                        ) : (
                          stBookings.map((b) => (
                            <div
                              key={b.id}
                              className={`rounded-xl border-l-4 p-3 text-xs ${
                                b.status === 'completed'
                                  ? 'border-l-slate-400 bg-slate-50'
                                  : 'border-l-[#6C47FF] bg-[#F0ECFF]/50'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold text-slate-900">
                                <span>
                                  {b.start_time} - {b.end_time}
                                </span>
                                <span>{b.total_price} zł</span>
                              </div>
                              <div className="mt-1 font-semibold text-slate-800">{b.client_name}</div>
                              <div className="text-slate-600">{b.service_name}</div>
                              {b.status === 'confirmed' && (
                                <div className="mt-2 flex gap-2">
                                  <button
                                    onClick={() => handleStatusChange(b.id, 'completed')}
                                    className="font-bold text-emerald-700 hover:underline cursor-pointer"
                                  >
                                    Zakończ
                                  </button>
                                  <button
                                    onClick={() => handleStatusChange(b.id, 'cancelled')}
                                    className="font-bold text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Odwołaj
                                  </button>
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SERVICES CRUD TAB */}
          {bizTab === 'services' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-slate-900">
                  Cennik usług ({salon.services.length})
                </h3>
                <button
                  onClick={openNewServiceForm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6C47FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5634E0] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Dodaj usługę
                </button>
              </div>

              {showServiceForm && (
                <form
                  onSubmit={handleSaveService}
                  className="rounded-2xl border border-[#6C47FF]/30 bg-white p-5 shadow-xs space-y-3"
                >
                  <h4 className="font-bold text-slate-900">
                    {editingService ? 'Edytuj usługę' : 'Nowa usługa'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      type="text"
                      required
                      value={srvCategory}
                      onChange={(e) => setSrvCategory(e.target.value)}
                      placeholder="Kategoria (np. Strzyżenie)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={srvName}
                      onChange={(e) => setSrvName(e.target.value)}
                      placeholder="Nazwa usługi"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={5}
                      step={5}
                      required
                      value={srvDuration}
                      onChange={(e) => setSrvDuration(Number(e.target.value))}
                      placeholder="Czas (min)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      value={srvPrice}
                      onChange={(e) => setSrvPrice(Number(e.target.value))}
                      placeholder="Cena (zł)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={srvDesc}
                    onChange={(e) => setSrvDesc(e.target.value)}
                    placeholder="Krótki opis usługi (opcjonalnie)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowServiceForm(false)}
                      className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#6C47FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#5634E0] cursor-pointer"
                    >
                      Zapisz usługę
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                {salon.services.map((srv) => (
                  <div key={srv.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                    <div>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-500">
                        {srv.category_name}
                      </span>
                      <div className="mt-1 font-bold text-slate-900">{srv.name}</div>
                      {srv.description && <p className="text-xs text-slate-500">{srv.description}</p>}
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="font-extrabold text-slate-900">{srv.price_pln} zł</div>
                        <div className="text-xs text-slate-400">{formatDuration(srv.duration_min)}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditServiceForm(srv)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          title="Edytuj"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteService(srv)}
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Usuń"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAFF TAB */}
          {bizTab === 'staff' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-slate-900">
                  Zespół ({salon.staff.length})
                </h3>
                <button
                  onClick={() => setShowStaffForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6C47FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5634E0] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Dodaj pracownika
                </button>
              </div>

              {showStaffForm && (
                <form
                  onSubmit={handleAddStaff}
                  className="rounded-2xl border border-[#6C47FF]/30 bg-white p-5 shadow-xs space-y-3"
                >
                  <h4 className="font-bold text-slate-900">Nowy specjalista</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={stName}
                      onChange={(e) => setStName(e.target.value)}
                      placeholder="Imię i nazwisko"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={stRole}
                      onChange={(e) => setStRole(e.target.value)}
                      placeholder="Stanowisko (np. Senior Barber)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={stBio}
                      onChange={(e) => setStBio(e.target.value)}
                      placeholder="Krótki opis specjalizacji"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowStaffForm(false)}
                      className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#6C47FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#5634E0] cursor-pointer"
                    >
                      Dodaj do zespołu
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {salon.staff.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-center gap-3.5">
                      <img src={st.avatar_url} alt={st.name} className="h-14 w-14 rounded-2xl object-cover" />
                      <div>
                        <div className="font-bold text-slate-900">{st.name}</div>
                        <div className="text-xs font-semibold text-[#6C47FF]">{st.role}</div>
                        {st.bio && <p className="mt-1 text-xs text-slate-500">{st.bio}</p>}
                      </div>
                    </div>
                    {salon.staff.length > 1 && (
                      <button
                        onClick={() => handleDeleteStaff(st.id, st.name)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Usuń pracownika"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PROFILE TAB */}
          {bizTab === 'profile' && profile && (
            <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-lg font-extrabold text-slate-900">Profil salonu</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['name', 'Nazwa salonu'],
                    ['city', 'Miasto'],
                    ['district', 'Dzielnica'],
                    ['address', 'Adres'],
                    ['phone', 'Telefon'],
                    ['open_hours', 'Godziny otwarcia (HH:MM - HH:MM)'],
                  ] as [keyof SalonProfileInput, string][]
                ).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
                    <input
                      required={key !== 'district'}
                      value={profile[key]}
                      onChange={(e) => updateProfile(key, e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                ))}
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Kategoria</span>
                  <select
                    value={profile.category}
                    onChange={(e) => updateProfile('category', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {SALON_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Zdjęcie (URL)</span>
                  <input
                    type="url"
                    value={profile.image_url}
                    onChange={(e) => updateProfile('image_url', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Opis</span>
                <textarea
                  rows={4}
                  value={profile.description}
                  onChange={(e) => updateProfile('description', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-xl bg-[#6C47FF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#5634E0] disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Zapisywanie…' : 'Zapisz profil'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
