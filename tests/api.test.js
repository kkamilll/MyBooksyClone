// Testy API. Te same scenariusze działają na prawdziwym serwerze i na wersji demo z przeglądarki.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { loadDemo } from '../demo/load.js';

const ROOT = path.join(import.meta.dirname, '..');

async function realServer() {
  const port = await new Promise((resolve, reject) => {
    const s = net.createServer().on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => resolve(p)); });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rezerwo-test-'));
  const proc = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DB_PATH: path.join(dir, 'test.db'), SEED_DEMO_DATA: 'true', CORS_ORIGIN: '' },
  });
  let errors = '';
  proc.stderr.on('data', (d) => { errors += d; });
  const base = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (proc.exitCode === null) { const exited = new Promise((r) => proc.once('exit', r)); proc.kill(); await exited; }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  };
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* czekamy na start */ }
    if (i === 99) { await stop(); throw new Error(`Serwer nie wystartował: ${errors}`); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    stop,
    async request(method, url, options) {
      const res = await fetch(base + url, { method, ...options });
      return { status: res.status, data: await res.json() };
    },
  };
}

async function demoServer() {
  const demo = await loadDemo();
  return {
    stop() {},
    async request(method, url, options) {
      const res = await demo.handle(method, url, options);
      return { status: res.status, data: JSON.parse(res.body) };
    },
  };
}

function inDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

for (const [name, start] of [['serwer', realServer], ['demo', demoServer]]) {
  describe(name, () => {
    let server;
    const client = (token) => (method, url, body, bearer) => server.request(method, `/api/${url}`, {
      headers: { 'Content-Type': 'application/json', 'X-Client-Token': token, ...(bearer && { Authorization: `Bearer ${bearer}` }) },
      body: body && JSON.stringify(body),
    });
    const anna = client('a'.repeat(32));
    const piotr = client('b'.repeat(32));
    const login = async (slug) => (await anna('POST', 'auth/login', { email: `${slug}@demo.local`, password: 'demo1234' })).data;
    const visit = (over) => ({ client_name: 'Anna Test', client_phone: '600 100 200', date: inDays(5), start_time: '12:00', ...over });
    let salon;

    before(async () => {
      server = await start();
      salon = (await anna('GET', 'salons/5')).data;
    });
    after(() => server?.stop());

    it('wyszukiwarka, filtry i ulubione', async () => {
      assert.equal((await anna('GET', 'salons')).data.length, 8);
      const barbers = (await anna('GET', `salons?category=Barber&city=${encodeURIComponent('Kraków')}`)).data;
      assert.deepEqual(barbers.map((s) => s.slug), ['krakow-classic-barber']);
      const find = async (q) => (await anna('GET', `salons?q=${encodeURIComponent(q)}`)).data.map((s) => s.slug);
      assert.deepEqual(await find('kobido'), ['zen-thai-spa-masaz']);
      for (const q of ['Śródmieście', 'śródmieście', 'srodmiescie']) assert.deepEqual(await find(q), ['atelier-fryzur-lumiere'], q);
      assert.deepEqual(await find('barber krakow'), ['krakow-classic-barber'], 'kilka słów z różnych pól');
      assert.deepEqual(await find('%'), []);
      assert.equal((await anna('POST', 'salons/5/favorite')).data.is_favorite, true);
      assert.equal((await anna('GET', 'salons?favorites=true')).data.length, 1);
      assert.equal((await piotr('GET', 'salons?favorites=true')).data.length, 0);
      assert.equal((await anna('GET', 'salons/999')).status, 404);
    });

    it('rezerwacja zajmuje termin, kolizja jest odrzucana', async () => {
      const [service] = salon.services;
      const [staff] = salon.staff;
      const data = visit({ salon_id: 5, service_id: service.id, staff_id: staff.id });
      const made = await anna('POST', 'bookings', data);
      assert.equal(made.status, 201, JSON.stringify(made.data));
      assert.equal(made.data.client_token, undefined);
      assert.equal((await piotr('POST', 'bookings', data)).status, 409);

      const { slots } = (await anna('GET', `salons/5/availability?date=${inDays(5)}&staffId=${staff.id}&duration=30`)).data;
      assert.equal(slots.find((s) => s.time === '12:00').available, false);
      assert.equal(slots.find((s) => s.time === '09:00').available, true);

      assert.equal((await piotr('GET', 'bookings')).data.length, 0);
      assert.ok((await piotr('PATCH', `bookings/${made.data.id}`, { status: 'cancelled' })).status >= 400, 'cudzej wizyty nie można odwołać');
      assert.equal((await anna('PATCH', `bookings/${made.data.id}`, { status: 'cancelled' })).data.status, 'cancelled');
      assert.equal((await piotr('POST', 'bookings', data)).status, 201, 'odwołana wizyta zwalnia termin');

      const { token } = await login('brow-bar-lashes-studio');
      assert.equal((await anna('PATCH', `bookings/${made.data.id}`, { status: 'confirmed' }, token)).status, 400, 'odwołana wizyta nie wraca na zajęty termin');
    });

    it('przekładanie wizyty', async () => {
      const [service] = salon.services;
      const [staff] = salon.staff;
      const make = async (who, start_time) => (await who('POST', 'bookings', visit({ salon_id: 5, service_id: service.id, staff_id: staff.id, date: inDays(6), start_time }))).data;
      const mine = await make(anna, '10:00');
      const other = await make(piotr, '15:00');
      const move = (who, body) => who('PATCH', `bookings/${mine.id}`, body);
      assert.equal((await move(anna, { date: inDays(6), start_time: '15:00' })).status, 409);
      assert.equal((await move(anna, { date: inDays(-1), start_time: '10:00' })).status, 400);
      assert.equal((await move(anna, { date: inDays(7) })).status, 400, 'sama data nie wystarcza');
      assert.equal((await move(piotr, { date: inDays(7), start_time: '10:00' })).status, 404);

      const free = async (who, id) => (await who('GET', `salons/5/availability?date=${inDays(6)}&staffId=${staff.id}&duration=${service.duration_min}&ignoreBooking=${id}`))
        .data.slots.find((s) => s.time === '10:00').available;
      assert.equal(await free(anna, mine.id), true, 'własna wizyta nie blokuje terminu');
      assert.equal(await free(piotr, mine.id), false, 'cudza wizyta blokuje');

      const moved = await move(anna, { date: inDays(6), start_time: '10:30' });
      assert.equal(moved.status, 200, JSON.stringify(moved.data));
      assert.equal(moved.data.start_time, '10:30');
      for (const [who, id] of [[anna, mine.id], [piotr, other.id]]) await who('PATCH', `bookings/${id}`, { status: 'cancelled' });
    });

    it('wizyta dodana w panelu i wizyta właściciela jako klienta', async () => {
      const { token } = await login('brow-bar-lashes-studio');
      const owner = client('c'.repeat(32));
      const data = visit({ salon_id: 5, service_id: salon.services[0].id, staff_id: 'any', date: inDays(8) });
      assert.equal((await owner('POST', 'bookings', { ...data, manual: true }, token)).status, 201);
      assert.equal((await owner('GET', 'bookings')).data.length, 0);
      assert.equal((await owner('POST', 'bookings', data, token)).status, 201);
      assert.equal((await owner('GET', 'bookings')).data.length, 1);
      assert.equal((await piotr('POST', 'bookings', { ...data, start_time: '16:00', manual: true })).status, 201);
      assert.ok((await piotr('GET', 'bookings')).data.some((b) => b.date === inDays(8)), 'klient nie ukryje wizyty flagą manual');
    });

    it('błędne rezerwacje są odrzucane', async () => {
      const base = { salon_id: 5, service_id: salon.services[0].id, staff_id: 'any' };
      for (const over of [{ date: inDays(-1) }, { date: '2099-02-31' }, { start_time: '03:00' }, { start_time: '25:00' }, { client_phone: '12' }, { client_email: 'zly' }]) {
        assert.equal((await anna('POST', 'bookings', visit({ ...base, ...over }))).status, 400, JSON.stringify(over));
      }
      assert.equal((await anna('POST', 'bookings', visit({ ...base, service_id: 1 }))).status, 404, 'usługa innego salonu');
    });

    it('panel salonu: tylko własne dane', async () => {
      assert.equal((await anna('POST', 'auth/login', { email: 'brow-bar-lashes-studio@demo.local', password: 'zle' })).status, 401);
      const { token, user } = await login('brow-bar-lashes-studio');
      assert.equal(user.salon_id, 5);
      assert.equal((await anna('GET', 'bookings?salonId=5')).status, 401);
      assert.equal((await anna('GET', 'bookings?salonId=5', undefined, token)).status, 200);
      assert.equal((await anna('GET', 'salons/5/stats', undefined, token)).status, 200);
      for (const url of ['bookings?salonId=1', 'salons/1/stats']) assert.equal((await anna('GET', url, undefined, token)).status, 403, url);
      const service = { name: 'Nowa usługa', duration_min: 30, price_pln: 50 };
      assert.equal((await anna('POST', 'salons/1/services', service, token)).status, 403);
      const added = await anna('POST', 'salons/5/services', service, token);
      assert.equal(added.status, 201);
      assert.equal((await anna('PUT', `services/${added.data.id}`, { ...service, price_pln: 60 }, token)).data.price_pln, 60);
      assert.equal((await anna('POST', 'salons/5/services', { ...service, duration_min: 0 }, token)).status, 400);
      const profile = { ...salon, name: 'Nowa nazwa' };
      assert.equal((await anna('PUT', 'salons/5', profile, token)).data.name, 'Nowa nazwa');
      assert.equal((await anna('PUT', 'salons/1', profile, token)).status, 403);
      assert.equal((await anna('PUT', 'salons/5', { ...profile, image_url: 'javascript:alert(1)' }, token)).status, 400);
      assert.equal((await anna('PUT', 'salons/5', { ...profile, open_hours: '20:00 - 08:00' }, token)).status, 400);
      assert.equal((await anna('DELETE', `services/${added.data.id}`, undefined, token)).status, 200);
      await anna('POST', 'auth/logout', undefined, token);
      assert.equal((await anna('GET', 'auth/me', undefined, token)).status, 401);
    });

    it('rejestracja salonu i opinia', async () => {
      const form = {
        owner_name: 'Ewa Test', email: 'ewa@example.com', password: 'haslo1234', salon_name: 'Salon Łucja', category: 'Fryzjer',
        city: 'Łódź', address: 'ul. Testowa 1', phone: '600 100 200', open_hours: '09:00 - 18:00',
      };
      assert.equal((await anna('POST', 'auth/register', { ...form, password: 'krotkie' })).status, 400);
      const made = await anna('POST', 'auth/register', form);
      assert.equal(made.status, 201);
      assert.equal((await anna('POST', 'auth/register', form)).status, 409);
      const order = (await anna('GET', 'salons?sort=rating')).data;
      assert.equal(order.at(-1).id, made.data.user.salon_id, 'salon bez opinii jest na końcu');
      const review = await anna('POST', `salons/${made.data.user.salon_id}/reviews`, { author_name: 'Jan', rating: 4, comment: 'Dobrze' });
      assert.equal(review.data.salon_rating, 4);
    });
  });
}
