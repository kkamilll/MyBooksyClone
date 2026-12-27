# Rezerwo

Aplikacja do rezerwacji wizyt w salonach beauty: wyszukiwarka i terminy dla klientów, kalendarz i cennik dla salonów.

## Funkcje

- **Klienci:** wyszukiwarka salonów, rezerwacja z kontrolą dostępności, przekładanie i odwoływanie, ulubione, opinie; bez zakładania konta
- **Salony:** kalendarz wizyt, cennik, zespół, profil, statystyki

## Uruchomienie

Wymaga Node.js 22.13 lub nowszego.

```bash
npm install
npm run dev    # http://localhost:5173, API na porcie 3001
```

Konto demo salonu: `warsaw-gentlemens-barber@demo.local` / `demo1234`. Każdy salon demo ma konto `<slug>@demo.local` z tym samym hasłem.

| Komenda | Opis |
| --- | --- |
| `npm run build` i `npm start` | Wersja produkcyjna na jednym porcie |
| `npm run preview` | Build i start razem |
| `npm run typecheck` | Kontrola typów |
| `npm run db:reset` | Usuwa bazę, przy starcie powstaje nowa |

## Konfiguracja

Skopiuj [`.env.example`](.env.example) do `.env`.

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT` | `3001` | Port serwera |
| `DB_PATH` | `server/data/booksy.db` | Plik bazy |
| `CORS_ORIGIN` | brak | Dozwolone domeny, gdy strona działa pod innym adresem |
| `SEED_DEMO_DATA` | `true` | Dane demo; **w produkcji ustaw `false`** |
| `TZ` | `Europe/Warsaw` | Strefa czasowa terminów |

## Hosting

Potrzebny jest serwer z Node.js lub Dockerem i trwałym dyskiem na bazę.

```bash
docker compose up -d --build    # port 3001, baza w wolumenie booksy-data
```

Bez Dockera: `npm ci && npm run build`, potem `NODE_ENV=production npm start`. Stan serwera: `/api/health`. Gdy strona ma stać osobno (np. Netlify), zbuduj ją z `VITE_API_URL=https://twoje-api.pl` i dodaj jej domenę do `CORS_ORIGIN`.

## Bezpieczeństwo

Hasła haszowane scryptem, losowe sesje przechowywane jako skróty, limity prób logowania i zapisu, walidacja po stronie serwera. Salon widzi tylko swoje dane, a klient tylko swoje wizyty.

## Budowa

React 19, TypeScript, Vite, Tailwind CSS 4, Express 5 i wbudowane w Node.js SQLite.

```
server/    API, bezpieczeństwo, baza
src/       interfejs
scripts/   skrypty pomocnicze
```

## Autor

[Kamil](https://github.com/kkamilll)
