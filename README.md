# Rezerwo

Aplikacja do rezerwacji wizyt w salonach beauty.

- **Klienci:** wyszukiwarka salonów, rezerwacja terminów z kontrolą dostępności, przekładanie i odwoływanie wizyt, ulubione, opinie. Bez zakładania konta, bo wizyty i ulubione są przypisane do przeglądarki.
- **Salony:** rejestracja i logowanie, kalendarz wizyt, cennik usług, zespół, profil salonu, statystyki.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS 4 · Express 5 · SQLite (`node:sqlite`)

## Wymagania

- Node.js **22.13+** (zalecany 24)

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3001/api

Baza SQLite tworzy się automatycznie w `server/data/booksy.db` i przy pierwszym starcie dostaje dane demo.

**Konto demo panelu salonu:** `warsaw-gentlemens-barber@demo.local` / `demo1234` (każdy salon demo ma konto `<slug>@demo.local` z tym samym hasłem).

## Skrypty

| Komenda | Opis |
| --- | --- |
| `npm run dev` | Frontend i API z hot-reloadem |
| `npm run build` | Sprawdzenie typów i build frontendu do `dist/` |
| `npm start` | Serwer produkcyjny (API + zbudowany frontend na jednym porcie) |
| `npm run preview` | Build + start, czyli podgląd wersji produkcyjnej |
| `npm run db:reset` | Usuwa bazę, która przy następnym starcie tworzy się od nowa |

## Konfiguracja

Skopiuj `.env.example` do `.env` i dostosuj wartości:

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT` | `3001` | Port serwera |
| `DB_PATH` | `server/data/booksy.db` | Ścieżka do pliku bazy |
| `CORS_ORIGIN` | – | Dozwolone domeny (po przecinku), gdy frontend działa pod inną domeną |
| `SEED_DEMO_DATA` | `true` | Dane i konta demo. **W produkcji ustaw `false`** |
| `TZ` | `Europe/Warsaw` | Strefa czasowa terminów |

## Wdrożenie

W produkcji jeden proces Node serwuje API i frontend.

**Docker:**

```bash
docker compose up -d --build
```

W `docker-compose.yml` dane demo są wyłączone, więc pierwszy salon zakłada się przez rejestrację w panelu.

Aplikacja działa na porcie `3001`, a baza zostaje w wolumenie `booksy-data`.

**Hosting Node (VPS, Railway, Render, Fly.io):**

```bash
npm ci && npm run build
NODE_ENV=production npm start
```

Ustaw `DB_PATH` na trwały dysk lub wolumen, bo plik bazy musi przetrwać restart i redeploy. Endpoint `/api/health` nadaje się do health checków.

Jeśli frontend ma być hostowany osobno (np. Netlify, Vercel), zbuduj go z `VITE_API_URL=https://twoje-api.pl` i dodaj jego domenę do `CORS_ORIGIN` na serwerze.

## Bezpieczeństwo

- Hasła hashowane scryptem, sesje jako losowe tokeny (w bazie przechowywany tylko ich skrót), ważne 30 dni.
- Panel salonu ma dostęp wyłącznie do własnego salonu.
- Klient widzi i może odwołać tylko swoje wizyty.
- Limity prób logowania i zapisu, walidacja danych po stronie serwera.

## Struktura

```
server/   API Express, konfiguracja, bezpieczeństwo, schemat i seed bazy
src/      Aplikacja React (komponenty, klient API, typy)
scripts/  Skrypty pomocnicze
```
