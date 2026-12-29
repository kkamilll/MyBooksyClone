// Pliki w pamięci karty (załączniki i zdjęcia w demo).
const files = new Map();

export default {
  mkdirSync() {},
  existsSync: (p) => files.has(p),
  readFileSync: (p) => files.get(p),
  writeFileSync: (p, data) => { files.set(p, data); },
  unlinkSync: (p) => { files.delete(p); },
};
