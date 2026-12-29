// Ścieżki w stylu Unix; także zamiennik fileURLToPath z node:url.
function normalize(p) {
  const out = [];
  for (const part of p.split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part);
  return `/${out.join('/')}`;
}
const basename = (p) => p.slice(p.lastIndexOf('/') + 1);

export const fileURLToPath = () => '/app/server/src/module.js';
export default {
  sep: '/',
  basename,
  join: (...parts) => normalize(parts.join('/')),
  resolve: (...parts) => normalize(parts.reduce((a, b) => (b.startsWith('/') ? b : `${a}/${b}`), '')),
  dirname: (p) => p.slice(0, p.lastIndexOf('/')) || '/',
  extname: (p) => /.(\.[^.]*)$/.exec(basename(p))?.[1] ?? '',
};
