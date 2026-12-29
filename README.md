# Rezerwo

[![Testy](https://github.com/kkamilll/myBooksyClone/actions/workflows/ci.yml/badge.svg)](https://github.com/kkamilll/myBooksyClone/actions/workflows/ci.yml)

Aplikacja do rezerwacji wizyt w salonach beauty: wyszukiwarka i terminy dla klientów, kalendarz i cennik dla salonów.

**[Demo na żywo](https://kkamilll.github.io/myBooksyClone/)** - działa w przeglądarce, na fikcyjnych danych, bez zakładania konta.

![Wyszukiwarka salonów](docs/screenshot.jpg)

## Funkcje

- **Wyszukiwarka:** salony według usługi, kategorii i miasta, także bez polskich znaków
- **Rezerwacje:** wolne terminy na żywo, wybór specjalisty, przekładanie i odwoływanie, bez zakładania konta
- **Ulubione i opinie:** zapisane salony, oceny i komentarze
- **Panel salonu:** kalendarz zespołu, wizyty dodawane ręcznie, cennik, pracownicy, profil
- **Statystyki:** przychód, liczba wizyt, najpopularniejsze usługi

## Uruchomienie

Wymaga Node.js 22.13 lub nowszego.

```bash
npm install
npm run dev    # http://localhost:5173, API na porcie 3001
```

| Komenda | Opis |
| --- | --- |
| `npm run build` i `npm start` | Wersja produkcyjna na jednym porcie |
| `npm run preview` | Build i start razem |
| `npm run typecheck` | Kontrola typów |
| `npm test` | Testy API, uprawnień i demo |
| `npm run build:demo` | Buduje demo do katalogu `dist-demo/` |
| `npm run db:reset` | Usuwa bazę, przy starcie powstaje nowa |

| Konto demo | E-mail | Hasło |
| --- | --- | --- |
| Barber, Warszawa | `warsaw-gentlemens-barber@demo.local` | `demo1234` |
| Fryzjer, Warszawa | `atelier-fryzur-lumiere@demo.local` | `demo1234` |
| Paznokcie, Kraków | `nails-and-glow-studio@demo.local` | `demo1234` |

Klient nie potrzebuje konta, a logowanie do panelu jest pod przyciskiem „Dla salonów".

## Konfiguracja

Skopiuj [`.env.example`](.env.example) do `.env`.

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT` | `3001` | Port serwera |
| `DB_PATH` | `server/data/rezerwo.db` | Plik bazy |
| `CORS_ORIGIN` | brak | Dozwolone domeny, gdy strona działa pod innym adresem |
| `SEED_DEMO_DATA` | `true` | Dane demo; **w produkcji ustaw `false`** |
| `TZ` | `Europe/Warsaw` | Strefa czasowa terminów |

## Hosting

| | Gdzie | Baza | Co trzeba zrobić |
| --- | --- | --- | --- |
| **Teraz** | GitHub Pages (demo) | SQLite w przeglądarce, fikcyjne dane | nic, publikuje się po każdym `git push` |
| **Teraz** | Na komputerze | SQLite | `npm run dev` |
| **Może być** | Własny serwer (VPS) | SQLite | Docker, domena i HTTPS (Caddy) |
| **Może być** | Render, Railway, Fly.io | SQLite | podłączyć repozytorium i płatny trwały dysk |
| **Później** | Kilka serwerów | PostgreSQL, np. Neon lub Supabase | zmiany w kodzie zapytań do bazy |

Uruchomienie na serwerze:

```bash
docker compose up -d --build    # port 3001, baza w wolumenie rezerwo-data
```

Stan serwera: `/api/health`. Krok po kroku (VPS, Render, strona osobno od API, kopie): [docs/hosting.md](docs/hosting.md). Plany: [TODO.md](TODO.md).

## Bezpieczeństwo

Hasła haszowane scryptem, losowe sesje przechowywane jako skróty, limity prób logowania i zapisu, walidacja po stronie serwera. Salon widzi tylko swoje dane, a klient tylko swoje wizyty.

## Budowa

React 19, TypeScript, Vite, Tailwind CSS 4, Express 5 i wbudowane w Node.js SQLite. Demo uruchamia ten sam kod serwera w przeglądarce dzięki [sql.js](https://github.com/sql-js/sql.js).

```
server/    API, bezpieczeństwo, baza
src/       interfejs
scripts/   skrypty pomocnicze
demo/      wersja działająca w przeglądarce (GitHub Pages)
tests/     testy API
```

## Autor

[Kamil](https://github.com/kkamilll)
