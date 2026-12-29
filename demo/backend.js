// Serwer uruchomiony w przeglądarce: ten sam kod z server/, moduły Node.js podmienia demo/vite.config.js.
import './shims/globals.js';
import initSqlJs from 'sql.js';
import { use } from './shims/sqlite.js';
import express from './shims/express.js';

export async function start(wasmBinary) {
  use(await initSqlJs({ wasmBinary }));
  await import('../server/index.js'); // baza powstaje przy imporcie, więc dopiero po wczytaniu SQLite
}

/** Wykonuje żądanie do API. body: tekst JSON. Zwraca { status, headers, body }. */
export function handle(method, address, { headers = {}, body } = {}) {
  const url = new URL(address, 'http://demo');
  const sent = new Headers(headers);
  const req = {
    method, path: url.pathname, query: Object.fromEntries(url.searchParams), ip: 'demo',
    get: (name) => sent.get(name) ?? undefined,
    body: body ? JSON.parse(body) : undefined,
  };
  return new Promise((resolve, reject) => {
    const out = {};
    const res = {
      code: 200,
      status(code) { res.code = code; return res; },
      setHeader(k, v) { out[k.toLowerCase()] = String(v); },
      json(data) { res.setHeader('Content-Type', 'application/json'); resolve({ status: res.code, headers: out, body: JSON.stringify(data) }); return res; },
    };
    express.app(req, res, (err) => reject(err || new Error('Brak odpowiedzi'))).catch(reject);
  });
}
