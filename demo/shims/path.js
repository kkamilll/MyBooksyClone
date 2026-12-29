// Ścieżki w stylu Unix; także zamiennik fileURLToPath z node:url.
function normalize(p) {
  const out = [];
  for (const part of p.split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part);
  return `/${out.join('/')}`;
}

export const fileURLToPath = () => '/app/server/src/module.js';
export default {
  sep: '/',
  join: (...parts) => normalize(parts.join('/')),
  resolve: (...parts) => normalize(parts.reduce((a, b) => (b.startsWith('/') ? b : `${a}/${b}`), '')),
  dirname: (p) => p.slice(0, p.lastIndexOf('/')) || '/',
};
