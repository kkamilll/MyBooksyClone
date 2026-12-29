import { useMemo, useState } from 'react';
import { ArrowLeft, Clock, Heart, MapPin, Phone, Search, Sparkles, Star, Users } from 'lucide-react';
import { api, formatDuration, plural } from '../api';
import type { SalonDetail, Service } from '../types';

interface SalonDetailViewProps {
  salon: SalonDetail;
  onBack: () => void;
  onToggleFavorite: (salonId: number) => void;
  onBook: (service?: Service | null, staffId?: number | 'any') => void;
  onReviewAdded: () => void;
  onError: (message: string) => void;
}

export function SalonDetailView({
  salon,
  onBack,
  onToggleFavorite,
  onBook,
  onReviewAdded,
  onError,
}: SalonDetailViewProps) {
  const [activeTab, setActiveTab] = useState<'services' | 'staff' | 'reviews'>('services');
  const [serviceSearch, setServiceSearch] = useState('');

  // Review form state
  const [authorName, setAuthorName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewService, setReviewService] = useState(salon.services[0]?.name || '');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const groupedServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    const filtered = salon.services.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.category_name.toLowerCase().includes(q)
    );
    const map = new Map<string, Service[]>();
    for (const srv of filtered) {
      const list = map.get(srv.category_name) || [];
      list.push(srv);
      map.set(srv.category_name, list);
    }
    return Array.from(map.entries());
  }, [salon.services, serviceSearch]);

  const ratingBreakdown = useMemo(() => {
    const counts = [5, 4, 3, 2, 1].map((stars) => {
      const count = salon.reviews.filter((r) => r.rating === stars).length;
      const pct = salon.reviews.length > 0 ? Math.round((count / salon.reviews.length) * 100) : 0;
      return { stars, count, pct };
    });
    return counts;
  }, [salon.reviews]);

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!authorName.trim() || !reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      await api.addReview(salon.id, {
        author_name: authorName,
        rating: reviewRating,
        comment: reviewComment,
        service_name: reviewService,
      });
      setAuthorName('');
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess(true);
      onReviewAdded();
      setTimeout(() => setReviewSuccess(false), 3000);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Nie udało się dodać opinii.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Back button */}
      <button
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-white hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Wróć do listy salonów
      </button>

      {/* Hero card */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
        <div className="relative h-64 sm:h-80 w-full bg-slate-900">
          <img
            src={salon.image_url}
            alt={salon.name}
            className="h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

          {/* Top badges */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-slate-800 backdrop-blur-xs">
                {salon.category}
              </span>
              {salon.is_promoted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#6C47FF] px-3 py-1 text-xs font-bold text-white">
                  <Sparkles className="h-3 w-3" />
                  Polecany
                </span>
              )}
            </div>
            <button
              onClick={() => onToggleFavorite(salon.id)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm transition-transform hover:scale-105 cursor-pointer"
              title={salon.is_favorite ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}
            >
              <Heart className={`h-5 w-5 ${salon.is_favorite ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          </div>

          {/* Bottom title */}
          <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{salon.name}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-white/90">
                <MapPin className="h-4 w-4 text-[#A894FF]" />
                {salon.address} • {salon.district}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/15 px-3.5 py-2 backdrop-blur-md text-center">
                <div className="flex items-center justify-center gap-1 text-lg font-extrabold">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {salon.review_count > 0 ? salon.rating.toFixed(1) : 'Nowy'}
                </div>
                <div className="text-[11px] text-white/80">{plural(salon.review_count, 'opinia', 'opinie', 'opinii')}</div>
              </div>
              <button
                onClick={() => onBook(salon.services[0], 'any')}
                disabled={salon.services.length === 0}
                className="disabled:cursor-not-allowed disabled:opacity-60 rounded-2xl bg-[#6C47FF] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-slate-950/30 transition-all hover:bg-[#5634E0] cursor-pointer"
              >
                Umów wizytę
              </button>
            </div>
          </div>
        </div>

        {/* Info strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/50 text-sm">
          <div className="flex items-center gap-3 px-6 py-3.5">
            <Clock className="h-4 w-4 text-[#6C47FF]" />
            <div>
              <div className="text-xs text-slate-400 font-medium">Godziny otwarcia</div>
              <div className="font-semibold text-slate-800">Codziennie: {salon.open_hours}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-6 py-3.5">
            <Phone className="h-4 w-4 text-[#6C47FF]" />
            <div>
              <div className="text-xs text-slate-400 font-medium">Telefon</div>
              <div className="font-semibold text-slate-800">{salon.phone}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-6 py-3.5">
            <Users className="h-4 w-4 text-[#6C47FF]" />
            <div>
              <div className="text-xs text-slate-400 font-medium">Zespół</div>
              <div className="font-semibold text-slate-800">{plural(salon.staff.length, 'osoba', 'osoby', 'osób')}</div>
            </div>
          </div>
        </div>

        {/* Description & Tabs */}
        <div className="p-6">
          <p className="text-sm leading-relaxed text-slate-600 max-w-3xl">{salon.description}</p>

          <div className="mt-6 flex gap-6 border-b border-slate-200">
            {[
              { id: 'services', label: `Usługi (${salon.services.length})` },
              { id: 'staff', label: `Specjaliści (${salon.staff.length})` },
              { id: 'reviews', label: `Opinie (${salon.reviews.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as 'services' | 'staff' | 'reviews')}
                className={`border-b-2 pb-3 text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-[#6C47FF] text-[#6C47FF]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* SERVICES TAB */}
          {activeTab === 'services' && (
            <div className="mt-6 space-y-6">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Szukaj usługi w tym salonie..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm focus:border-[#6C47FF] focus:bg-white focus:outline-none"
                />
              </div>

              {groupedServices.length === 0 && (
                <p className="text-sm text-slate-500">
                  {salon.services.length === 0 ? 'Salon nie dodał jeszcze usług.' : 'Brak usług pasujących do wyszukiwania.'}
                </p>
              )}

              {groupedServices.map(([category, list]) => (
                <div key={category}>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                    {category}
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                    {list.map((srv) => (
                      <div
                        key={srv.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50/70"
                      >
                        <div className="flex-1">
                          <div className="font-bold text-slate-900">{srv.name}</div>
                          {srv.description && (
                            <p className="mt-0.5 text-xs text-slate-500">{srv.description}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-4">
                          <div className="text-right">
                            <div className="font-extrabold text-slate-900">{srv.price_pln} zł</div>
                            <div className="text-xs text-slate-400">{formatDuration(srv.duration_min)}</div>
                          </div>
                          <button
                            onClick={() => onBook(srv, 'any')}
                            className="rounded-xl bg-[#6C47FF] px-4 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#5634E0] cursor-pointer"
                          >
                            Umów
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STAFF TAB */}
          {activeTab === 'staff' && (
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {salon.staff.map((st) => (
                <div
                  key={st.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 transition-shadow hover:shadow-md"
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={st.avatar_url}
                      alt={st.name}
                      className="h-14 w-14 rounded-2xl object-cover ring-2 ring-[#6C47FF]/15"
                    />
                    <div>
                      <div className="font-bold text-slate-900">{st.name}</div>
                      <div className="text-xs font-medium text-[#6C47FF]">{st.role}</div>
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {st.rating.toFixed(1)}
                      </div>
                    </div>
                  </div>
                  {st.bio && <p className="mt-3 text-xs leading-relaxed text-slate-500">{st.bio}</p>}
                  <button
                    onClick={() => onBook(salon.services[0], st.id)}
                    disabled={salon.services.length === 0}
                    className="disabled:cursor-not-allowed disabled:opacity-60 mt-4 w-full rounded-xl border border-[#6C47FF] py-2 text-xs font-bold text-[#6C47FF] transition-colors hover:bg-[#6C47FF] hover:text-white cursor-pointer"
                  >
                    Umów z: {st.name.split(' ')[0]}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* REVIEWS TAB */}
          {activeTab === 'reviews' && (
            <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left summary + add review form */}
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5">
                  <div className="flex items-center gap-4">
                    <div className="text-center">
                      <div className="text-4xl font-extrabold text-slate-900">{salon.review_count > 0 ? salon.rating.toFixed(1) : 'Nowy'}</div>
                      <div className="mt-1 flex justify-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < Math.round(salon.rating)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">{plural(salon.review_count, 'opinia', 'opinie', 'opinii')}</div>
                    </div>
                    <div className="flex-1 space-y-1.5">
                      {ratingBreakdown.map((row) => (
                        <div key={row.stars} className="flex items-center gap-2 text-xs">
                          <span className="w-3 font-semibold text-slate-600">{row.stars}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-amber-400"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="w-6 text-right text-slate-400">{row.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Add review form */}
                <form
                  onSubmit={handleReviewSubmit}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3"
                >
                  <h4 className="font-bold text-slate-900">Dodaj swoją opinię</h4>
                  {reviewSuccess && (
                    <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                      Dziękujemy! Twoja opinia została opublikowana.
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Twoja ocena</label>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          type="button"
                          key={star}
                          onClick={() => setReviewRating(star)}
                          aria-label={`Ocena ${star} z 5`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`h-6 w-6 transition-colors ${
                              star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Imię</label>
                    <input
                      type="text"
                      required
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="np. Anna K."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Usługa</label>
                    <select
                      value={reviewService}
                      onChange={(e) => setReviewService(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#6C47FF] focus:outline-none"
                    >
                      {salon.services.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Komentarz</label>
                    <textarea
                      rows={3}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Jak oceniasz wizytę?"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#6C47FF] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full rounded-xl bg-[#6C47FF] py-2.5 text-sm font-bold text-white hover:bg-[#5634E0] disabled:opacity-50 cursor-pointer"
                  >
                    {submittingReview ? 'Wysyłanie...' : 'Opublikuj opinię'}
                  </button>
                </form>
              </div>

              {/* Right reviews list */}
              <div className="lg:col-span-2 space-y-3">
                {salon.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F0ECFF] text-sm font-bold text-[#5634E0]">
                          {rev.author_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{rev.author_name}</div>
                          {rev.service_name && (
                            <div className="text-xs text-slate-400">{rev.service_name}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 rounded-lg bg-amber-50 px-2 py-1">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{rev.comment}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
