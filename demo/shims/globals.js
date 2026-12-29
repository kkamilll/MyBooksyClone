// Globalne obiekty Node.js, których używa kod serwera.
import { Buffer } from 'buffer/';

globalThis.Buffer ??= Buffer;
globalThis.process ??= { env: {}, on() {}, exit() {} };
// W Node.js timer to obiekt z metodą unref(), w przeglądarce zwykła liczba.
if (typeof window !== 'undefined') Number.prototype.unref = () => {};
