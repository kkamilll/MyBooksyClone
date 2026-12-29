import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import db, { DEMO_PASSWORD, demoEmailFor } from './db.js';
import { hashPassword, newToken, rateLimit, sha256, verifyPassword } from './security.js';

const app = express();

app.disable('x-powered-by');
// Adres klienta z X-Forwarded-For tylko od proxy w sieci prywatnej, inaczej dałoby się obejść limity prób.
app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal', '100.64.0.0/10']);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

if (config.corsOrigins.length > 0) {
  app.use('/api', cors({ origin: config.corsOrigins }));
} else if (!config.isProduction) {
  app.use('/api', cors());
}

app.use(express.json({ limit: '100kb' }));

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

const fail = (status, message) => {
  throw new HttpError(status, message);
};

function timeToMinutes(t) {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseOpenHours(openHours) {
  const parts = (openHours || '09:00 - 20:00').split('-').map((s) => s.trim());
  const start = parts[0] ? timeToMinutes(parts[0]) : 9 * 60;
  const end = parts[1] ? timeToMinutes(parts[1]) : 20 * 60;
  return { start, end };
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getNowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOURS_RE = /^([01]\d|2[0-3]):[0-5]\d\s*-\s*([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CLIENT_TOKEN_RE = /^[A-Za-z0-9-]{16,64}$/;

function isValidDate(value) {
  if (!DATE_RE.test(String(value))) return false;
  const [y, m, d] = String(value).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function hasStarted(booking) {
  const today = getTodayStr();
  return booking.date < today || (booking.date === today && timeToMinutes(booking.start_time) <= getNowMinutes());
}

/** Returns an error message when a visit is in the past or outside opening hours, else null. */
function validateSlot(salonOpenHours, date, startTime, durationMin) {
  if (!isValidDate(date)) return 'Nieprawidłowy format daty (YYYY-MM-DD).';
  if (!TIME_RE.test(String(startTime))) return 'Nieprawidłowy format godziny (HH:MM).';
  const today = getTodayStr();
  const startMin = timeToMinutes(startTime);
  if (date < today || (date === today && startMin <= getNowMinutes())) {
    return 'Nie można zarezerwować terminu w przeszłości.';
  }
  const { start, end } = parseOpenHours(salonOpenHours);
  if (startMin < start || startMin + durationMin > end) {
    return 'Wybrana godzina wykracza poza godziny otwarcia salonu.';
  }
  return null;
}

function validateOpenHours(value) {
  const v = String(value || '').trim();
  if (!HOURS_RE.test(v)) return null;
  const { start, end } = parseOpenHours(v);
  if (end - start < 60) return null;
  return v.replace(/\s*-\s*/, ' - ');
}

function cleanText(value, maxLen = 500) {
  return String(value ?? '').trim().slice(0, maxLen);
}

function isValidPhone(value) {
  return cleanText(value).replace(/\D/g, '').length >= 9;
}

function isHttpUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Lowercase without diacritics, so "lodz" matches "Łódź". SQLite LOWER() handles ASCII only. */
function fold(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l');
}

function slugify(text) {
  return fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Strip internal fields before sending a booking to the browser. */
function publicBooking(b) {
  if (!b) return b;
  const { client_token, ...rest } = b;
  return rest;
}

const DEFAULT_SALON_IMAGE =
  'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1000&q=80';

const SALON_CATEGORIES = ['Barber', 'Fryzjer', 'Paznokcie', 'Brwi i Rzęsy', 'Masaż i SPA', 'Kosmetyka'];

/* ------------------------------------------------------------------ */
/* Identity: anonymous client token + salon owner sessions             */
/* ------------------------------------------------------------------ */

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

app.use('/api', (req, _res, next) => {
  const token = String(req.get('x-client-token') || '');
  req.clientToken = CLIENT_TOKEN_RE.test(token) ? token : '';

  req.user = null;
  const auth = req.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const row = db
      .prepare(`
        SELECT u.id, u.salon_id, u.name, u.email, s.expires_at
        FROM sessions s JOIN salon_users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(sha256(auth.slice(7).trim()));
    if (row && row.expires_at > Date.now()) {
      req.user = { id: row.id, salon_id: row.salon_id, name: row.name, email: row.email };
    }
  }
  next();
});

function requireAuth(req, _res, next) {
  if (!req.user) fail(401, 'Zaloguj się do panelu salonu.');
  next();
}

function assertOwner(req, salonId) {
  if (!req.user) fail(401, 'Zaloguj się do panelu salonu.');
  if (req.user.salon_id !== Number(salonId)) fail(403, 'Brak dostępu do tego salonu.');
}

function createSession(userId) {
  const token = newToken();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    sha256(token),
    userId,
    Date.now() + SESSION_TTL_MS
  );
  return token;
}

function userPayload(userId) {
  const u = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.salon_id, s.name AS salon_name
      FROM salon_users u JOIN salons s ON s.id = u.salon_id
      WHERE u.id = ?
    `)
    .get(userId);
  return u;
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
const writeLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30 });

/* ------------------------------------------------------------------ */
/* Meta & auth                                                         */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/meta', (_req, res) => {
  let demo_login = null;
  if (config.seed) {
    const first = db.prepare('SELECT slug FROM salons ORDER BY id ASC LIMIT 1').get();
    const email = first && demoEmailFor(first.slug);
    if (email && db.prepare('SELECT 1 FROM salon_users WHERE email = ?').get(email)) {
      demo_login = { email, password: DEMO_PASSWORD };
    }
  }
  res.json({ demo_login });
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  const email = cleanText(req.body?.email, 150).toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT id, password_hash FROM salon_users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    fail(401, 'Nieprawidłowy e-mail lub hasło.');
  }
  res.json({ token: createSession(user.id), user: userPayload(user.id) });
});

app.post('/api/auth/register', authLimiter, (req, res) => {
  const b = req.body || {};
  const ownerName = cleanText(b.owner_name, 100);
  const email = cleanText(b.email, 150).toLowerCase();
  const password = String(b.password || '');
  const salonName = cleanText(b.salon_name, 100);
  const category = cleanText(b.category, 50);
  const city = cleanText(b.city, 60);
  const district = cleanText(b.district, 60);
  const address = cleanText(b.address, 150);
  const phone = cleanText(b.phone, 30);
  const description = cleanText(b.description, 1000);
  const openHours = validateOpenHours(b.open_hours || '09:00 - 18:00');

  if (ownerName.length < 2) fail(400, 'Podaj imię i nazwisko właściciela.');
  if (!EMAIL_RE.test(email)) fail(400, 'Podaj poprawny adres e-mail.');
  if (password.length < 8) fail(400, 'Hasło musi mieć co najmniej 8 znaków.');
  if (salonName.length < 2) fail(400, 'Podaj nazwę salonu.');
  if (!SALON_CATEGORIES.includes(category)) fail(400, 'Wybierz kategorię salonu.');
  if (city.length < 2 || address.length < 3) fail(400, 'Podaj miasto i adres salonu.');
  if (!isValidPhone(phone)) fail(400, 'Podaj poprawny numer telefonu salonu.');
  if (!openHours) fail(400, 'Godziny otwarcia w formacie HH:MM - HH:MM.');
  if (db.prepare('SELECT 1 FROM salon_users WHERE email = ?').get(email)) {
    fail(409, 'Konto z tym adresem e-mail już istnieje.');
  }

  const userId = transaction(() => {
    const slug = `${slugify(salonName) || 'salon'}-${newToken().slice(0, 6)}`;
    const salonId = Number(
      db
        .prepare(`
          INSERT INTO salons (slug, name, category, city, district, address, phone, description, image_url, rating, review_count, open_hours, is_promoted)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 5.0, 0, ?, 0)
        `)
        .run(
          slug,
          salonName,
          category,
          city,
          district || city,
          address,
          phone,
          description || `${salonName} - zapraszamy do rezerwacji online.`,
          DEFAULT_SALON_IMAGE,
          openHours
        ).lastInsertRowid
    );
    db.prepare('INSERT INTO staff (salon_id, name, role, avatar_url, bio, rating) VALUES (?, ?, ?, ?, ?, 5.0)').run(
      salonId,
      ownerName,
      'Właściciel',
      `https://ui-avatars.com/api/?name=${encodeURIComponent(ownerName)}&background=6C47FF&color=fff&size=256`,
      ''
    );
    return Number(
      db
        .prepare('INSERT INTO salon_users (salon_id, name, email, password_hash) VALUES (?, ?, ?, ?)')
        .run(salonId, ownerName, email, hashPassword(password)).lastInsertRowid
    );
  });

  res.status(201).json({ token: createSession(userId), user: userPayload(userId) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: userPayload(req.user.id) });
});

app.post('/api/auth/logout', (req, res) => {
  const auth = req.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(auth.slice(7).trim()));
  }
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Salons (public)                                                     */
/* ------------------------------------------------------------------ */

app.get('/api/salons', (req, res) => {
  const { q = '', category = '', city = '', sort = 'recommended', favorites = '' } = req.query;

  let sql = `
    SELECT s.*,
      CASE WHEN f.salon_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite
    FROM salons s
    LEFT JOIN client_favorites f ON f.salon_id = s.id AND f.client_token = ?
    WHERE 1=1
  `;
  const params = [req.clientToken];

  if (category && category !== 'Wszystkie') {
    sql += ' AND s.category = ?';
    params.push(String(category));
  }
  if (city && city !== 'Wszystkie miasta') {
    sql += ' AND s.city = ?';
    params.push(String(city));
  }
  if (favorites === 'true') {
    sql += ' AND f.salon_id IS NOT NULL';
  }
  // Salons without reviews have a default rating of 5.0, so they go last.
  if (sort === 'rating') {
    sql += ' ORDER BY s.review_count > 0 DESC, s.rating DESC, s.review_count DESC';
  } else if (sort === 'reviews') {
    sql += ' ORDER BY s.review_count DESC, s.rating DESC';
  } else {
    sql += ' ORDER BY s.is_promoted DESC, s.review_count > 0 DESC, s.rating DESC, s.review_count DESC';
  }

  const salons = db.prepare(sql).all(...params);
  const getServices = db.prepare('SELECT * FROM services WHERE salon_id = ? AND archived = 0 ORDER BY price_pln ASC');
  const words = fold(q).split(/\s+/).filter(Boolean);

  res.json(
    salons.flatMap((salon) => {
      const services = getServices.all(salon.id);
      if (words.length > 0) {
        const text = fold(
          [salon.name, salon.category, salon.city, salon.district, salon.description, ...services.map((s) => s.name)].join(' ')
        );
        if (!words.every((word) => text.includes(word))) return [];
      }
      return {
        ...salon,
        is_promoted: Boolean(salon.is_promoted),
        is_favorite: Boolean(salon.is_favorite),
        services_preview: services.slice(0, 3),
      };
    })
  );
});

app.get('/api/cities', (_req, res) => {
  res.json(db.prepare('SELECT DISTINCT city FROM salons ORDER BY city COLLATE NOCASE').all().map((r) => r.city));
});

app.get('/api/salons/:id', (req, res) => {
  const id = Number(req.params.id);
  const salon = db
    .prepare(`
      SELECT s.*,
        CASE WHEN f.salon_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite
      FROM salons s
      LEFT JOIN client_favorites f ON f.salon_id = s.id AND f.client_token = ?
      WHERE s.id = ?
    `)
    .get(req.clientToken, id);

  if (!salon) fail(404, 'Salon nie został znaleziony.');

  res.json({
    ...salon,
    is_promoted: Boolean(salon.is_promoted),
    is_favorite: Boolean(salon.is_favorite),
    staff: db.prepare('SELECT * FROM staff WHERE salon_id = ? AND archived = 0 ORDER BY id ASC').all(id),
    services: db
      .prepare('SELECT * FROM services WHERE salon_id = ? AND archived = 0 ORDER BY category_name ASC, price_pln ASC')
      .all(id),
    reviews: db.prepare('SELECT * FROM reviews WHERE salon_id = ? ORDER BY created_at DESC, id DESC').all(id),
  });
});

app.post('/api/salons/:id/favorite', (req, res) => {
  const salonId = Number(req.params.id);
  if (!req.clientToken) fail(400, 'Brak identyfikatora przeglądarki.');
  if (!db.prepare('SELECT 1 FROM salons WHERE id = ?').get(salonId)) fail(404, 'Salon nie istnieje.');

  const existing = db
    .prepare('SELECT 1 FROM client_favorites WHERE client_token = ? AND salon_id = ?')
    .get(req.clientToken, salonId);
  if (existing) {
    db.prepare('DELETE FROM client_favorites WHERE client_token = ? AND salon_id = ?').run(req.clientToken, salonId);
  } else {
    db.prepare('INSERT INTO client_favorites (client_token, salon_id) VALUES (?, ?)').run(req.clientToken, salonId);
  }
  res.json({ is_favorite: !existing });
});

app.get('/api/salons/:id/availability', (req, res) => {
  const salonId = Number(req.params.id);
  const { date, staffId = 'any', duration = '45', ignoreBooking } = req.query;

  if (!date || !isValidDate(date)) fail(400, 'Parametr date (YYYY-MM-DD) jest wymagany.');

  const salon = db.prepare('SELECT open_hours FROM salons WHERE id = ?').get(salonId);
  if (!salon) fail(404, 'Salon nie istnieje.');

  const durationMin = Math.min(600, Math.max(15, Number(duration) || 45));
  const today = getTodayStr();
  const isPastDay = String(date) < today;
  const nowMin = String(date) === today ? getNowMinutes() : -1;
  const { start: openMin, end: closeMin } = parseOpenHours(salon.open_hours);

  const salonStaffIds = db
    .prepare('SELECT id FROM staff WHERE salon_id = ? AND archived = 0')
    .all(salonId)
    .map((st) => st.id);
  const targetStaffIds =
    staffId && staffId !== 'any' ? salonStaffIds.filter((id) => id === Number(staffId)) : salonStaffIds;

  // When rescheduling, the client's own visit does not block the new slot.
  const existingBookings = db
    .prepare(`
      SELECT staff_id, start_time, end_time FROM bookings
      WHERE salon_id = ? AND date = ? AND status != 'cancelled' AND NOT (id = ? AND client_token = ? AND client_token != '')
    `)
    .all(salonId, String(date), Number(ignoreBooking) || 0, req.clientToken);

  const slots = [];
  for (let t = openMin; t + durationMin <= closeMin; t += 30) {
    const slotEnd = t + durationMin;
    const inPast = isPastDay || t <= nowMin;
    const freeStaffIds = inPast
      ? []
      : targetStaffIds.filter(
          (stId) =>
            !existingBookings.some(
              (b) =>
                b.staff_id === stId &&
                rangesOverlap(t, slotEnd, timeToMinutes(b.start_time), timeToMinutes(b.end_time))
            )
        );

    slots.push({
      time: minutesToTime(t),
      end_time: minutesToTime(slotEnd),
      available: freeStaffIds.length > 0,
      available_staff_ids: freeStaffIds,
    });
  }

  res.json({ date, duration_min: durationMin, slots });
});

app.post('/api/salons/:id/reviews', writeLimiter, (req, res) => {
  const salonId = Number(req.params.id);
  const { author_name, rating, comment, service_name = '' } = req.body || {};

  if (!cleanText(author_name) || !rating || !cleanText(comment)) fail(400, 'Podaj imię, ocenę i treść opinii.');
  if (!db.prepare('SELECT id FROM salons WHERE id = ?').get(salonId)) fail(404, 'Salon nie istnieje.');

  const safeRating = Math.min(5, Math.max(1, Math.round(Number(rating)) || 5));
  const result = db
    .prepare('INSERT INTO reviews (salon_id, author_name, rating, comment, service_name) VALUES (?, ?, ?, ?, ?)')
    .run(salonId, cleanText(author_name, 100), safeRating, cleanText(comment, 1000), cleanText(service_name, 150));

  const stats = db.prepare('SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt FROM reviews WHERE salon_id = ?').get(salonId);
  const rounded = Number((stats.avg_rating || 5).toFixed(1));
  db.prepare('UPDATE salons SET rating = ?, review_count = ? WHERE id = ?').run(rounded, stats.cnt, salonId);

  const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ review: created, salon_rating: rounded, review_count: stats.cnt });
});

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

const BOOKING_SELECT = `
  SELECT
    b.*,
    s.name AS salon_name,
    s.address AS salon_address,
    s.image_url AS salon_image,
    srv.name AS service_name,
    srv.duration_min AS service_duration,
    st.name AS staff_name
  FROM bookings b
  JOIN salons s ON s.id = b.salon_id
  JOIN services srv ON srv.id = b.service_id
  JOIN staff st ON st.id = b.staff_id
`;

const getBookingById = (id) => db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(id);

/**
 * GET /api/bookings
 *  - with salonId: salon owner view (requires login)
 *  - without: the current browser's own bookings (by client token)
 */
app.get('/api/bookings', (req, res) => {
  const { salonId, status, date } = req.query;
  let sql = `${BOOKING_SELECT} WHERE 1=1`;
  const params = [];

  if (salonId) {
    assertOwner(req, salonId);
    sql += ' AND b.salon_id = ?';
    params.push(Number(salonId));
  } else {
    if (!req.clientToken) return res.json([]);
    sql += ' AND b.client_token = ?';
    params.push(req.clientToken);
  }
  if (status) {
    sql += ' AND b.status = ?';
    params.push(String(status));
  }
  if (date) {
    sql += ' AND b.date = ?';
    params.push(String(date));
  }
  sql += ' ORDER BY b.date ASC, b.start_time ASC';

  res.json(db.prepare(sql).all(...params).map(publicBooking));
});

app.post('/api/bookings', writeLimiter, (req, res) => {
  const {
    salon_id,
    service_id,
    staff_id,
    client_name,
    client_phone,
    client_email = '',
    date,
    start_time,
    notes = '',
    manual = false,
  } = req.body || {};

  if (!salon_id || !service_id || !client_name || !client_phone || !date || !start_time) {
    fail(400, 'Wypełnij wszystkie wymagane pola rezerwacji.');
  }

  const salonId = Number(salon_id);
  // Only visits added in the salon panel are anonymous; an owner booking as a client keeps the visit in "my visits".
  const isManual = manual === true && req.user?.salon_id === salonId;
  if (!isManual && !req.clientToken) fail(400, 'Brak identyfikatora przeglądarki. Odśwież stronę.');

  const service = db
    .prepare('SELECT * FROM services WHERE id = ? AND salon_id = ? AND archived = 0')
    .get(Number(service_id), salonId);
  if (!service) fail(404, 'Wybrana usługa nie istnieje.');

  const salon = db.prepare('SELECT open_hours FROM salons WHERE id = ?').get(salonId);
  const slotError = validateSlot(salon?.open_hours, String(date), String(start_time), service.duration_min);
  if (slotError) fail(400, slotError);

  if (cleanText(client_name).length < 2 || !isValidPhone(client_phone)) {
    fail(400, 'Podaj poprawne imię i numer telefonu.');
  }
  if (cleanText(client_email) && !EMAIL_RE.test(cleanText(client_email))) {
    fail(400, 'Podaj poprawny adres e-mail.');
  }

  const startMin = timeToMinutes(start_time);
  const endMin = startMin + service.duration_min;

  const id = transaction(() => {
    const existingBookings = db
      .prepare(`SELECT staff_id, start_time, end_time FROM bookings WHERE salon_id = ? AND date = ? AND status != 'cancelled'`)
      .all(salonId, String(date));
    const isFree = (stId) =>
      !existingBookings.some(
        (b) => b.staff_id === stId && rangesOverlap(startMin, endMin, timeToMinutes(b.start_time), timeToMinutes(b.end_time))
      );

    let chosenStaffId;
    if (!staff_id || staff_id === 'any') {
      const freeStaff = db
        .prepare('SELECT id FROM staff WHERE salon_id = ? AND archived = 0 ORDER BY id')
        .all(salonId)
        .find((st) => isFree(st.id));
      if (!freeStaff) fail(409, 'Wybrany termin jest już zajęty. Wybierz inną godzinę.');
      chosenStaffId = freeStaff.id;
    } else {
      chosenStaffId = Number(staff_id);
      const staffMember = db
        .prepare('SELECT id FROM staff WHERE id = ? AND salon_id = ? AND archived = 0')
        .get(chosenStaffId, salonId);
      if (!staffMember) fail(404, 'Wybrany specjalista nie pracuje w tym salonie.');
      if (!isFree(chosenStaffId)) fail(409, 'Wybrany specjalista ma już wtedy inną wizytę.');
    }

    return Number(
      db
        .prepare(`
          INSERT INTO bookings (salon_id, service_id, staff_id, client_name, client_phone, client_email, date, start_time, end_time, total_price, status, notes, client_token)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)
        `)
        .run(
          salonId,
          service.id,
          chosenStaffId,
          cleanText(client_name, 100),
          cleanText(client_phone, 30),
          cleanText(client_email, 150),
          String(date),
          String(start_time),
          minutesToTime(endMin),
          service.price_pln,
          cleanText(notes, 500),
          isManual ? '' : req.clientToken
        ).lastInsertRowid
    );
  });

  res.status(201).json(publicBooking(getBookingById(id)));
});

/**
 * PATCH /api/bookings/:id - change status or reschedule.
 * Owners can do anything for their salon; clients can only cancel / reschedule their own confirmed visits.
 */
app.patch('/api/bookings/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);

  const isOwner = existing && req.user?.salon_id === existing.salon_id;
  const isClient = existing && req.clientToken && existing.client_token === req.clientToken;
  if (!existing || (!isOwner && !isClient)) fail(404, 'Rezerwacja nie została znaleziona.');

  const { status, date, start_time } = req.body || {};
  let newStatus = existing.status;
  let newDate = existing.date;
  let newStart = existing.start_time;
  let newEnd = existing.end_time;

  if (status) {
    if (!['confirmed', 'completed', 'cancelled'].includes(status)) fail(400, 'Nieprawidłowy status.');
    if (!isOwner && status !== 'cancelled') fail(403, 'Możesz jedynie odwołać swoją wizytę.');
    if (!isOwner && (existing.status !== 'confirmed' || hasStarted(existing))) fail(400, 'Tej wizyty nie można już odwołać.');
    // The slot may have been taken in the meantime.
    if (existing.status === 'cancelled' && status !== 'cancelled') fail(400, 'Odwołanej wizyty nie można przywrócić. Dodaj nową.');
    newStatus = status;
  }

  if (date || start_time) {
    if (!date || !start_time) fail(400, 'Podaj datę i godzinę nowego terminu.');
    if (newStatus !== 'confirmed' || existing.status !== 'confirmed') fail(400, 'Można przełożyć tylko potwierdzoną wizytę.');
    if (!isOwner && hasStarted(existing)) fail(400, 'Tej wizyty nie można już przełożyć.');
    const service = db.prepare('SELECT duration_min FROM services WHERE id = ?').get(existing.service_id);
    const duration = service ? service.duration_min : 45;
    const salon = db.prepare('SELECT open_hours FROM salons WHERE id = ?').get(existing.salon_id);
    const slotError = validateSlot(salon?.open_hours, String(date), String(start_time), duration);
    if (slotError) fail(400, slotError);

    const startMin = timeToMinutes(start_time);
    const endMin = startMin + duration;
    const conflict = db
      .prepare(`SELECT start_time, end_time FROM bookings WHERE salon_id = ? AND staff_id = ? AND date = ? AND status != 'cancelled' AND id != ?`)
      .all(existing.salon_id, existing.staff_id, String(date), id)
      .some((b) => rangesOverlap(startMin, endMin, timeToMinutes(b.start_time), timeToMinutes(b.end_time)));
    if (conflict) fail(409, 'Nowy termin koliduje z inną rezerwacją.');

    newDate = String(date);
    newStart = String(start_time);
    newEnd = minutesToTime(endMin);
  }

  db.prepare('UPDATE bookings SET status = ?, date = ?, start_time = ?, end_time = ? WHERE id = ?').run(
    newStatus,
    newDate,
    newStart,
    newEnd,
    id
  );

  res.json(publicBooking(getBookingById(id)));
});

/* ------------------------------------------------------------------ */
/* Business panel (salon owner only)                                   */
/* ------------------------------------------------------------------ */

app.put('/api/salons/:id', requireAuth, (req, res) => {
  const salonId = Number(req.params.id);
  assertOwner(req, salonId);
  const b = req.body || {};

  const name = cleanText(b.name, 100);
  const category = cleanText(b.category, 50);
  const city = cleanText(b.city, 60);
  const district = cleanText(b.district, 60);
  const address = cleanText(b.address, 150);
  const phone = cleanText(b.phone, 30);
  const description = cleanText(b.description, 1000);
  const imageUrl = cleanText(b.image_url, 500);
  const openHours = validateOpenHours(b.open_hours);

  if (name.length < 2) fail(400, 'Podaj nazwę salonu.');
  if (!SALON_CATEGORIES.includes(category)) fail(400, 'Wybierz kategorię salonu.');
  if (city.length < 2 || address.length < 3) fail(400, 'Podaj miasto i adres salonu.');
  if (!isValidPhone(phone)) fail(400, 'Podaj poprawny numer telefonu.');
  if (!openHours) fail(400, 'Godziny otwarcia w formacie HH:MM - HH:MM.');
  if (imageUrl && !isHttpUrl(imageUrl)) fail(400, 'Adres zdjęcia musi być linkiem http(s).');

  db.prepare(`
    UPDATE salons SET name = ?, category = ?, city = ?, district = ?, address = ?, phone = ?, description = ?, image_url = ?, open_hours = ?
    WHERE id = ?
  `).run(name, category, city, district || city, address, phone, description, imageUrl || DEFAULT_SALON_IMAGE, openHours, salonId);

  res.json(db.prepare('SELECT * FROM salons WHERE id = ?').get(salonId));
});

function readServicePayload(body) {
  const b = body || {};
  const payload = {
    category_name: cleanText(b.category_name || 'Usługi', 60),
    name: cleanText(b.name, 120),
    description: cleanText(b.description, 500),
    duration_min: Math.round(Number(b.duration_min)),
    price_pln: Math.round(Number(b.price_pln)),
  };
  if (!payload.name) fail(400, 'Podaj nazwę usługi.');
  if (!(payload.duration_min >= 5 && payload.duration_min <= 600)) fail(400, 'Czas trwania: 5–600 minut.');
  if (!(payload.price_pln >= 0 && payload.price_pln <= 100000)) fail(400, 'Podaj poprawną cenę.');
  return payload;
}

app.post('/api/salons/:id/services', requireAuth, (req, res) => {
  const salonId = Number(req.params.id);
  assertOwner(req, salonId);
  const p = readServicePayload(req.body);
  const result = db
    .prepare('INSERT INTO services (salon_id, category_name, name, description, duration_min, price_pln) VALUES (?, ?, ?, ?, ?, ?)')
    .run(salonId, p.category_name, p.name, p.description, p.duration_min, p.price_pln);
  res.status(201).json(db.prepare('SELECT * FROM services WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.put('/api/services/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const service = db.prepare('SELECT salon_id FROM services WHERE id = ? AND archived = 0').get(id);
  if (!service) fail(404, 'Usługa nie istnieje.');
  assertOwner(req, service.salon_id);
  const p = readServicePayload(req.body);
  db.prepare('UPDATE services SET category_name = ?, name = ?, description = ?, duration_min = ?, price_pln = ? WHERE id = ?').run(
    p.category_name,
    p.name,
    p.description,
    p.duration_min,
    p.price_pln,
    id
  );
  res.json(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
});

// Services are archived (not deleted) so booking history and revenue stay intact.
app.delete('/api/services/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const service = db.prepare('SELECT salon_id FROM services WHERE id = ? AND archived = 0').get(id);
  if (!service) fail(404, 'Usługa nie istnieje.');
  assertOwner(req, service.salon_id);
  db.prepare('UPDATE services SET archived = 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/salons/:id/staff', requireAuth, (req, res) => {
  const salonId = Number(req.params.id);
  assertOwner(req, salonId);
  const name = cleanText(req.body?.name, 100);
  const role = cleanText(req.body?.role, 100);
  const bio = cleanText(req.body?.bio, 500);
  const avatar = cleanText(req.body?.avatar_url, 500);
  if (!name || !role) fail(400, 'Imię i stanowisko są wymagane.');
  if (avatar && !isHttpUrl(avatar)) fail(400, 'Adres zdjęcia musi być linkiem http(s).');

  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=6C47FF&color=fff&size=256`;
  const result = db
    .prepare('INSERT INTO staff (salon_id, name, role, avatar_url, bio, rating) VALUES (?, ?, ?, ?, ?, 5.0)')
    .run(salonId, name, role, avatar || fallbackAvatar, bio);
  res.status(201).json(db.prepare('SELECT * FROM staff WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.delete('/api/staff/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const member = db.prepare('SELECT salon_id FROM staff WHERE id = ? AND archived = 0').get(id);
  if (!member) fail(404, 'Pracownik nie istnieje.');
  assertOwner(req, member.salon_id);

  const activeCount = db.prepare('SELECT COUNT(*) AS c FROM staff WHERE salon_id = ? AND archived = 0').get(member.salon_id).c;
  if (activeCount <= 1) fail(400, 'Salon musi mieć co najmniej jednego pracownika.');

  const upcoming = db
    .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE staff_id = ? AND status = 'confirmed' AND date >= ?`)
    .get(id, getTodayStr()).c;
  if (upcoming > 0) {
    fail(409, `Pracownik ma ${upcoming} zaplanowanych wizyt - najpierw je odwołaj lub zakończ.`);
  }

  db.prepare('UPDATE staff SET archived = 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/salons/:id/stats', requireAuth, (req, res) => {
  const salonId = Number(req.params.id);
  assertOwner(req, salonId);
  const today = getTodayStr();

  const salon = db.prepare('SELECT rating, review_count FROM salons WHERE id = ?').get(salonId);
  if (!salon) fail(404, 'Salon nie istnieje.');

  const count = (sql, ...p) => db.prepare(sql).get(...p).c;

  res.json({
    today_bookings: count(`SELECT COUNT(*) as c FROM bookings WHERE salon_id = ? AND date = ? AND status != 'cancelled'`, salonId, today),
    upcoming_bookings: count(`SELECT COUNT(*) as c FROM bookings WHERE salon_id = ? AND date >= ? AND status = 'confirmed'`, salonId, today),
    total_revenue: db
      .prepare(`SELECT COALESCE(SUM(total_price), 0) as sum FROM bookings WHERE salon_id = ? AND status = 'completed'`)
      .get(salonId).sum,
    total_bookings: count(`SELECT COUNT(*) as c FROM bookings WHERE salon_id = ? AND status = 'completed'`, salonId),
    rating: salon.rating,
    review_count: salon.review_count,
    top_services: db
      .prepare(`
        SELECT srv.name, COUNT(b.id) as bookings_count, COALESCE(SUM(b.total_price), 0) as revenue
        FROM bookings b
        JOIN services srv ON srv.id = b.service_id
        WHERE b.salon_id = ? AND b.status != 'cancelled'
        GROUP BY srv.id
        ORDER BY bookings_count DESC, revenue DESC
        LIMIT 5
      `)
      .all(salonId),
  });
});

/* ------------------------------------------------------------------ */
/* Fallbacks, static frontend, errors                                  */
/* ------------------------------------------------------------------ */

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Nie znaleziono zasobu.' });
});

if (fs.existsSync(path.join(config.distDir, 'index.html'))) {
  app.use(
    express.static(config.distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(config.distDir, 'index.html'));
  });
} else if (config.isProduction) {
  console.warn('Brak katalogu dist/ - uruchom "npm run build", aby serwować frontend.');
}

app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 400 ? 'Nieprawidłowe dane żądania.' : 'Wewnętrzny błąd serwera.' });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Server (${config.env}) running on http://localhost:${config.port}`);
  console.log(`Database: ${config.dbPath}`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      /* already closed */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
