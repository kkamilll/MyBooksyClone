// Deletes the SQLite database so it is recreated with demo data on next start.
import fs from 'node:fs';
import { config } from '../server/config.js';

for (const suffix of ['', '-wal', '-shm']) {
  const file = config.dbPath + suffix;
  if (fs.existsSync(file)) fs.rmSync(file);
}
console.log(`Baza usunięta: ${config.dbPath}`);
console.log('Zostanie utworzona ponownie (z danymi demo) przy następnym starcie serwera.');
