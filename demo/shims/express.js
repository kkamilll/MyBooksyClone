// Mały odpowiednik Express: tylko to, czego używa serwer. Treść żądania jest już wczytana (backend.js).
const skip = () => (_req, _res, next) => next();

function matcher(pattern, prefix) {
  if (pattern instanceof RegExp) return (path) => (pattern.test(path) ? { length: path.length, params: {} } : null);
  const keys = [];
  const src = pattern.replace(/\/$/, '').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  const re = new RegExp(`^${src}${prefix ? '(?=/|$)' : '/?$'}`);
  return (path) => {
    const m = re.exec(path);
    return m && { length: m[0].length, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  };
}

export function Router() {
  const layers = [];

  async function router(req, res, done) {
    const { path, baseUrl = '' } = req;
    let error;
    for (const { method, match, handlers } of layers) {
      if (method && method !== req.method) continue;
      const m = match(path);
      if (!m) continue;
      for (const handler of handlers) {
        if ((handler.length === 4) !== Boolean(error)) continue;
        const failed = error;
        let passed = false;
        error = undefined;
        const next = async (e) => { passed = true; error = e; };
        req.params = m.params;
        if (!method) { req.path = path.slice(m.length) || '/'; req.baseUrl = baseUrl + path.slice(0, m.length); }
        try { await (failed ? handler(failed, req, res, next) : handler(req, res, next)); } catch (e) { passed = true; error = e; }
        req.path = path;
        req.baseUrl = baseUrl;
        if (!passed) return;
      }
    }
    await done(error);
  }

  const add = (method) => (pattern, ...handlers) => {
    if (typeof pattern === 'function') { handlers.unshift(pattern); pattern = '/'; }
    layers.push({ method, match: matcher(pattern, !method), handlers });
    return router;
  };
  router.use = add(null);
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) router[m] = add(m.toUpperCase());
  return router;
}

export default function express() {
  const app = Router();
  app.disable = () => {};
  app.set = () => {};
  app.listen = () => { express.app = app; return { close() {} }; };
  return app;
}
Object.assign(express, { Router, json: skip, static: skip });
