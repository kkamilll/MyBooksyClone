// Start demo: uruchamia serwer w przeglądarce, kieruje do niego żądania /api i wczytuje zwykły interfejs.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { start, handle } from './backend.js';
import './demo.css';

const nativeFetch = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  if (typeof url !== 'string' || !url.startsWith('/api/')) return nativeFetch(url, options);
  const res = await handle(options.method || 'GET', url, options);
  return new Response(res.body, { status: res.status, headers: res.headers });
};

try {
  const wasm = await nativeFetch(wasmUrl);
  if (!wasm.ok) throw new Error('nie wczytano bazy danych');
  await start(await wasm.arrayBuffer());
  await import('../src/main.tsx');
} catch (e) {
  console.error(e);
  document.getElementById('root').textContent = `Nie udało się uruchomić demo: ${e.message}`;
}
