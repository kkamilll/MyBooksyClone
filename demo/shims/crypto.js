// Tylko demo: skróty NIE są bezpieczne. Prawdziwa aplikacja używa scrypt i SHA-256 z Node.js.
function mix(parts, length) {
  const src = Buffer.concat(parts.map((p) => Buffer.from(p)));
  const out = Buffer.alloc(length);
  let h = 2166136261;
  for (let i = 0; i < length + src.length; i++) {
    h = Math.imul(h ^ (src[i % src.length] ?? 0), 16777619) >>> 0;
    out[i % length] ^= h >>> 24;
  }
  return out;
}

export default {
  randomBytes: (n) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(n))),
  scryptSync: (password, salt, length) => mix([password, salt], length),
  createHash() {
    const parts = [];
    return { update(data) { parts.push(data); return this; }, digest: (enc) => mix(parts, 32).toString(enc) };
  },
  timingSafeEqual: (a, b) => Buffer.compare(a, b) === 0,
};
