import type {
  AppMeta,
  AuthResponse,
  Booking,
  OwnerUser,
  Review,
  Salon,
  SalonDetail,
  SalonProfileInput,
  SalonStats,
  SalonSummary,
  Service,
  StaffMember,
  TimeSlot,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const CLIENT_TOKEN_KEY = 'app.clientToken';
const OWNER_TOKEN_KEY = 'app.ownerToken';

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

/** Anonymous per-browser identity used for "my bookings" and favorites. */
function getClientToken(): string {
  let token = storageGet(CLIENT_TOKEN_KEY);
  if (!token) {
    token = randomId();
    storageSet(CLIENT_TOKEN_KEY, token);
  }
  return token;
}

export const ownerSession = {
  get: () => storageGet(OWNER_TOKEN_KEY),
  set: (token: string | null) => storageSet(OWNER_TOKEN_KEY, token),
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Token': getClientToken(),
  };
  const ownerToken = ownerSession.get();
  if (ownerToken) headers.Authorization = `Bearer ${ownerToken}`;

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: { ...headers, ...((options?.headers as Record<string, string>) || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Błąd serwera (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  getMeta() {
    return request<AppMeta>('/api/meta');
  },

  getCities() {
    return request<string[]>('/api/cities');
  },

  // Auth (salon owners)
  async login(email: string, password: string) {
    const res = await request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    ownerSession.set(res.token);
    return res.user;
  },

  async register(payload: {
    owner_name: string;
    email: string;
    password: string;
    salon_name: string;
    category: string;
    city: string;
    district?: string;
    address: string;
    phone: string;
    open_hours: string;
    description?: string;
  }) {
    const res = await request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    ownerSession.set(res.token);
    return res.user;
  },

  async me() {
    return (await request<{ user: OwnerUser }>('/api/auth/me')).user;
  },

  async logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      ownerSession.set(null);
    }
  },

  updateSalon(salonId: number, payload: SalonProfileInput) {
    return request<Salon>(`/api/salons/${salonId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getSalons(params?: { q?: string; category?: string; city?: string; sort?: string }) {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.category && params.category !== 'Wszystkie') sp.set('category', params.category);
    if (params?.city && params.city !== 'Wszystkie miasta') sp.set('city', params.city);
    if (params?.sort) sp.set('sort', params.sort);
    const qs = sp.toString();
    return request<SalonSummary[]>(`/api/salons${qs ? `?${qs}` : ''}`);
  },

  getSalon(id: number) {
    return request<SalonDetail>(`/api/salons/${id}`);
  },

  toggleFavorite(salonId: number) {
    return request<{ is_favorite: boolean }>(`/api/salons/${salonId}/favorite`, { method: 'POST' });
  },

  getAvailability(salonId: number, date: string, staffId: number | 'any', duration: number, ignoreBooking?: number) {
    const sp = new URLSearchParams({
      date,
      staffId: String(staffId),
      duration: String(duration),
    });
    if (ignoreBooking) sp.set('ignoreBooking', String(ignoreBooking));
    return request<{ date: string; duration_min: number; slots: TimeSlot[] }>(
      `/api/salons/${salonId}/availability?${sp.toString()}`
    );
  },

  getBookings(salonId?: number) {
    return request<Booking[]>(`/api/bookings${salonId ? `?salonId=${salonId}` : ''}`);
  },

  createBooking(payload: {
    salon_id: number;
    service_id: number;
    staff_id: number | 'any';
    client_name: string;
    client_phone: string;
    client_email?: string;
    date: string;
    start_time: string;
    notes?: string;
    /** Visit added by the salon in its panel, not by a client. */
    manual?: boolean;
  }) {
    return request<Booking>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBooking(id: number, payload: { status?: 'confirmed' | 'completed' | 'cancelled'; date?: string; start_time?: string }) {
    return request<Booking>(`/api/bookings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  addReview(salonId: number, payload: { author_name: string; rating: number; comment: string; service_name?: string }) {
    return request<{ review: Review; salon_rating: number; review_count: number }>(`/api/salons/${salonId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Business endpoints
  getSalonStats(salonId: number) {
    return request<SalonStats>(`/api/salons/${salonId}/stats`);
  },

  addService(salonId: number, payload: Omit<Service, 'id' | 'salon_id'>) {
    return request<Service>(`/api/salons/${salonId}/services`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateService(serviceId: number, payload: Omit<Service, 'id' | 'salon_id'>) {
    return request<Service>(`/api/services/${serviceId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteService(serviceId: number) {
    return request<{ ok: boolean }>(`/api/services/${serviceId}`, { method: 'DELETE' });
  },

  addStaff(salonId: number, payload: { name: string; role: string; bio?: string; avatar_url?: string }) {
    return request<StaffMember>(`/api/salons/${salonId}/staff`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteStaff(staffId: number) {
    return request<{ ok: boolean }>(`/api/staff/${staffId}`, { method: 'DELETE' });
  },
};

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const rem = min % 60;
  return rem === 0 ? `${h} godz.` : `${h} godz. ${rem} min`;
}

export function formatDatePl(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'long' });
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const getTodayIso = () => toIso(new Date());

export function hasStarted(booking: { date: string; start_time: string }): boolean {
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return `${booking.date} ${booking.start_time}` <= `${toIso(now)} ${time}`;
}

/** Polish plural: plural(2, 'opinia', 'opinie', 'opinii') -> "2 opinie". */
export function plural(n: number, one: string, few: string, many: string): string {
  const isFew = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return `${n} ${n === 1 ? one : isFew ? few : many}`;
}

export function getNextDays(count = 14): { iso: string; dayShort: string; dayNum: number; monthShort: string; isToday: boolean }[] {
  const list = [];
  const today = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    list.push({
      iso: toIso(d),
      dayShort: d.toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', ''),
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString('pl-PL', { month: 'short' }).replace('.', ''),
      isToday: i === 0,
    });
  }
  return list;
}
