import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, ChevronLeft, Clock, MapPin, Sparkles, User, X } from 'lucide-react';
import { api, formatDatePl, formatDuration, getNextDays } from '../api';
import type { Booking, SalonDetail, Service, TimeSlot } from '../types';

const CLIENT_STORAGE_KEY = 'app.clientProfile';

function loadSavedClient(): { name: string; phone: string; email: string } {
  try {
    const raw = localStorage.getItem(CLIENT_STORAGE_KEY);
    if (raw) return { name: '', phone: '', email: '', ...JSON.parse(raw) };
  } catch {
    /* ignore corrupted storage */
  }
  return { name: '', phone: '', email: '' };
}

function saveClient(data: { name: string; phone: string; email: string }) {
  try {
    localStorage.setItem(CLIENT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable (private mode) */
  }
}

interface BookingModalProps {
  salon: SalonDetail;
  initialService?: Service | null;
  initialStaffId?: number | 'any';
  rescheduleBooking?: Booking | null;
  onClose: () => void;
  onSuccess: (booking: Booking) => void;
}

export function BookingModal({
  salon,
  initialService,
  initialStaffId = 'any',
  rescheduleBooking,
  onClose,
  onSuccess,
}: BookingModalProps) {
  const days = getNextDays(14);
  const [step, setStep] = useState<'slot' | 'details' | 'done'>('slot');
  const [selectedServiceId, setSelectedServiceId] = useState<number>(
    rescheduleBooking?.service_id || initialService?.id || salon.services[0]?.id || 0
  );
  const [selectedStaffId, setSelectedStaffId] = useState<number | 'any'>(
    rescheduleBooking?.staff_id || initialStaffId
  );
  const [selectedDate, setSelectedDate] = useState<string>(
    days.find((d) => d.iso === rescheduleBooking?.date)?.iso || days[0].iso
  );
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const savedClient = loadSavedClient();
  const [clientName, setClientName] = useState(rescheduleBooking?.client_name || savedClient.name);
  const [clientPhone, setClientPhone] = useState(rescheduleBooking?.client_phone || savedClient.phone);
  const [clientEmail, setClientEmail] = useState(rescheduleBooking?.client_email || savedClient.email);
  const [notes, setNotes] = useState(rescheduleBooking?.notes || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const selectedService = salon.services.find((s) => s.id === selectedServiceId) || salon.services[0];
  // Usługa przekładanej wizyty mogła zniknąć z cennika, dlatego czas i cena pochodzą z rezerwacji.
  const durationMin = rescheduleBooking?.service_duration ?? selectedService?.duration_min;
  const price = rescheduleBooking?.total_price ?? selectedService?.price_pln;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!durationMin) return;
    let cancelled = false;
    setLoadingSlots(true);
    setSelectedTime('');
    setError('');
    api
      .getAvailability(salon.id, selectedDate, selectedStaffId, durationMin, rescheduleBooking?.id)
      .then((res) => {
        if (!cancelled) {
          setSlots(res.slots);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSlots([]);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [salon.id, selectedDate, selectedStaffId, durationMin, rescheduleBooking?.id]);

  const morningSlots = slots.filter((s) => Number(s.time.split(':')[0]) < 12);
  const afternoonSlots = slots.filter((s) => {
    const h = Number(s.time.split(':')[0]);
    return h >= 12 && h < 17;
  });
  const eveningSlots = slots.filter((s) => Number(s.time.split(':')[0]) >= 17);

  async function handleConfirm() {
    if (!selectedTime || (!rescheduleBooking && !selectedService)) return;
    setSubmitting(true);
    setError('');
    try {
      let result: Booking;
      if (rescheduleBooking) {
        const updated = await api.updateBooking(rescheduleBooking.id, {
          date: selectedDate,
          start_time: selectedTime,
        });
        result = { ...rescheduleBooking, ...updated };
      } else {
        result = await api.createBooking({
          salon_id: salon.id,
          service_id: selectedService.id,
          staff_id: selectedStaffId,
          client_name: clientName,
          client_phone: clientPhone,
          client_email: clientEmail,
          date: selectedDate,
          start_time: selectedTime,
          notes,
        });
        saveClient({ name: clientName, phone: clientPhone, email: clientEmail });
      }
      setConfirmedBooking(result);
      setStep('done');
      onSuccess(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zarezerwować terminu.');
    } finally {
      setSubmitting(false);
    }
  }

  function renderSlotGroup(label: string, group: TimeSlot[]) {
    if (group.length === 0) return null;
    return (
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</div>
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
          {group.map((slot) => {
            const isSelected = selectedTime === slot.time;
            return (
              <button
                key={slot.time}
                disabled={!slot.available}
                onClick={() => setSelectedTime(slot.time)}
                className={`rounded-xl py-2 text-sm font-semibold transition-all ${
                  !slot.available
                    ? 'cursor-not-allowed bg-slate-100 text-slate-300 line-through'
                    : isSelected
                    ? 'bg-[#6C47FF] text-white shadow-sm shadow-[#6C47FF]/30 cursor-pointer'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-[#6C47FF] hover:text-[#6C47FF] cursor-pointer'
                }`}
              >
                {slot.time}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" aria-label="Rezerwacja wizyty" className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            {step === 'details' && (
              <button
                onClick={() => setStep('slot')}
                aria-label="Wróć"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {step === 'done'
                  ? 'Rezerwacja potwierdzona!'
                  : rescheduleBooking
                  ? 'Zmień termin wizyty'
                  : 'Zarezerwuj wizytę'}
              </h2>
              <p className="text-xs text-slate-500">{salon.name} • {salon.city}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Zamknij"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {step === 'slot' && (
            <>
              {/* Service selector */}
              {!rescheduleBooking && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Usługa
                  </label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#6C47FF] focus:bg-white focus:outline-none"
                  >
                    {salon.services.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} - {srv.price_pln} zł ({formatDuration(srv.duration_min)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Staff selector */}
              {!rescheduleBooking && (
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Specjalista
                  </label>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                    <button
                      onClick={() => setSelectedStaffId('any')}
                      className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-all cursor-pointer ${
                        selectedStaffId === 'any'
                          ? 'border-[#6C47FF] bg-[#F0ECFF] text-[#4B2BC9]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#6C47FF]/15 text-[#6C47FF]">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <span>Dowolny</span>
                    </button>
                    {salon.staff.map((st) => (
                      <button
                        key={st.id}
                        onClick={() => setSelectedStaffId(st.id)}
                        className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                          selectedStaffId === st.id
                            ? 'border-[#6C47FF] bg-[#F0ECFF] text-[#4B2BC9]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={st.avatar_url}
                          alt={st.name}
                          className="h-8 w-8 rounded-full object-cover"
                        />
                        <div>
                          <div className="text-sm font-semibold leading-tight">{st.name.split(' ')[0]}</div>
                          <div className="text-[11px] text-slate-500">{st.role.split('/')[0].trim()}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Date strip */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Wybierz dzień
                </label>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {days.map((d) => {
                    const active = selectedDate === d.iso;
                    return (
                      <button
                        key={d.iso}
                        onClick={() => setSelectedDate(d.iso)}
                        className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2.5 transition-all cursor-pointer ${
                          active
                            ? 'border-[#6C47FF] bg-[#6C47FF] text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#6C47FF]/60'
                        }`}
                      >
                        <span className={`text-[11px] font-medium uppercase ${active ? 'text-white/85' : 'text-slate-400'}`}>
                          {d.isToday ? 'Dziś' : d.dayShort}
                        </span>
                        <span className="mt-0.5 text-lg font-bold leading-none">{d.dayNum}</span>
                        <span className={`mt-1 text-[10px] ${active ? 'text-white/80' : 'text-slate-400'}`}>
                          {d.monthShort}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time slots */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Dostępne godziny ({formatDatePl(selectedDate)})
                </label>
                {loadingSlots ? (
                  <div className="grid grid-cols-5 gap-2">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : slots.every((s) => !s.available) ? (
                  <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                    Brak wolnych terminów tego dnia. Wybierz inną datę lub innego specjalistę.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {renderSlotGroup('Rano', morningSlots)}
                    {renderSlotGroup('Popołudnie', afternoonSlots)}
                    {renderSlotGroup('Wieczór', eveningSlots)}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 'details' && selectedService && (
            <div className="space-y-4">
              {/* Summary card */}
              <div className="rounded-xl border border-[#6C47FF]/25 bg-[#F0ECFF]/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{selectedService.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#6C47FF]" />
                        {formatDatePl(selectedDate)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#6C47FF]" />
                        {selectedTime} ({formatDuration(selectedService.duration_min)})
                      </span>
                      <span className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-[#6C47FF]" />
                        {selectedStaffId === 'any'
                          ? 'Dowolny specjalista'
                          : salon.staff.find((s) => s.id === selectedStaffId)?.name}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-slate-900">{selectedService.price_pln} zł</div>
                    <div className="text-[11px] text-slate-500">Płatność w salonie</div>
                  </div>
                </div>
              </div>

              {!rescheduleBooking && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Imię i nazwisko *</label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Jan Kowalski"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Numer telefonu *</label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+48 500 000 000"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Adres e-mail (opcjonalnie)</label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="jan@example.pl"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Uwagi dla salonu (opcjonalnie)</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Np. preferencje stylizacji, prośba o konsultację..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'done' && confirmedBooking && (
            <div className="py-4 text-center space-y-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">Wizyta została zapisana!</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Numer rezerwacji: <span className="font-mono font-bold text-slate-800">#{confirmedBooking.id}</span>
                </p>
              </div>
              <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm space-y-2">
                <div className="font-bold text-slate-900">{confirmedBooking.salon_name}</div>
                <div className="flex items-center gap-2 text-slate-600">
                  <MapPin className="h-4 w-4 text-[#6C47FF]" />
                  {confirmedBooking.salon_address}
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Calendar className="h-4 w-4 text-[#6C47FF]" />
                  {formatDatePl(confirmedBooking.date)} o {confirmedBooking.start_time}
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 mt-2">
                  <span className="text-slate-600">{confirmedBooking.service_name}</span>
                  <span className="font-bold text-slate-900">{confirmedBooking.total_price} zł</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          {step === 'slot' && (
            <>
              <div className="text-sm">
                {durationMin && (
                  <>
                    <span className="font-extrabold text-slate-900">{price} zł</span>
                    <span className="ml-1.5 text-xs text-slate-500">• {formatDuration(durationMin)}</span>
                  </>
                )}
              </div>
              <button
                disabled={!selectedTime || submitting}
                onClick={() => (rescheduleBooking ? handleConfirm() : setStep('details'))}
                className="rounded-xl bg-[#6C47FF] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#5634E0] disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
              >
                {rescheduleBooking ? (submitting ? 'Zapisywanie...' : 'Potwierdź nowy termin') : 'Dalej'}
              </button>
            </>
          )}

          {step === 'details' && (
            <>
              <button
                onClick={() => setStep('slot')}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Wróć
              </button>
              <button
                disabled={submitting || !clientName.trim() || !clientPhone.trim()}
                onClick={handleConfirm}
                className="rounded-xl bg-[#6C47FF] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#5634E0] disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
              >
                {submitting ? 'Rezerwowanie...' : 'Potwierdź i umów wizytę'}
              </button>
            </>
          )}

          {step === 'done' && (
            <button
              onClick={onClose}
              className="ml-auto rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Gotowe
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
