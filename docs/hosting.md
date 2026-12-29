# Hosting

Aplikacja potrzebuje działającego serwera i trwałego dysku na bazę SQLite. Na GitHub Pages lub Netlify może stać tylko sama strona, a API i baza muszą działać gdzie indziej. Wyjątkiem jest [demo](https://kkamilll.github.io/myBooksyClone/) z fikcyjnymi danymi, które w całości działa w przeglądarce.

## Porównanie

| | Na komputerze (teraz) | Własny serwer (VPS) | Render, Railway, Fly.io | Później: kilka serwerów |
| --- | --- | --- | --- | --- |
| Baza | SQLite | SQLite | SQLite na płatnym trwałym dysku | PostgreSQL, np. Neon lub Supabase |
| Gdzie są dane | `server/data/rezerwo.db` | wolumen `rezerwo-data` albo ścieżka w `DB_PATH` | dysk podłączony do usługi | w usłudze bazodanowej |
| HTTPS | niepotrzebny | Caddy | jest | jest |
| Zmiany w kodzie | nie | nie | nie | tak: `server/db.js` i zapytania w `server/index.js` |

SQLite to jeden plik obsługiwany przez samą aplikację, więc nie trzeba instalować ani opłacać serwera bazy. Wystarcza, dopóki aplikacja działa w jednej kopii.

## Opcja A: VPS z Dockerem (zalecana)

```bash
git clone https://github.com/kkamilll/myBooksyClone.git
cd myBooksyClone
docker compose up -d --build
```

Baza leży w wolumenie `rezerwo-data`, a dane demo są wyłączone. HTTPS zapewni [Caddy](https://caddyserver.com/), który sam pobiera certyfikat. W `Caddyfile`:

```
rezerwacje.example.pl {
  reverse_proxy 127.0.0.1:3001
}
```

W `docker-compose.yml` zmień wtedy port na `"127.0.0.1:3001:3001"`, żeby aplikacji nie dało się otworzyć z pominięciem HTTPS.

Aktualizacja: `git pull`, potem `docker compose up -d --build`. Dane zostają.

## Opcja B: VPS bez Dockera

Wymaga Node.js 22.13 lub nowszego. Skopiuj `.env.example` do `.env` i zmień:

```bash
NODE_ENV=production
HOST=127.0.0.1
SEED_DEMO_DATA=false
```

```bash
npm ci
npm run build
npm start
```

Aplikacja sama czyta `.env`. Żeby działała po restarcie serwera, uruchom ją przez systemd lub pm2. Caddy ustaw jak w opcji A.

## Opcja C: Render, Railway lub Fly.io

1. Utwórz usługę z tego repozytorium na podstawie `Dockerfile`.
2. Podłącz trwały dysk pod `/app/data`. Bez niego baza zniknie po restarcie.
3. Ustaw `SEED_DEMO_DATA=false`. Przy błędzie zapisu bazy sprawdź uprawnienia dysku, bo aplikacja działa jako użytkownik `node`.
4. Adres do sprawdzania stanu: `/api/health`.

## Strona osobno, API osobno

1. Uruchom API jednym ze sposobów powyżej i ustaw `CORS_ORIGIN=https://adres-strony.example`.
2. Zbuduj stronę z adresem API i wrzuć katalog `dist/` na hosting plików:

```bash
VITE_API_URL=https://twoje-api.example npm run build
```

Adres API jest zapisywany podczas budowania, więc po jego zmianie zbuduj stronę ponownie.

## Po wdrożeniu

- Ustaw `SEED_DEMO_DATA=false` **przed pierwszym startem**. Inaczej powstaną konta demo z hasłem podanym w README, a późniejsza zmiana ich nie usunie.
- Nie kopiuj na serwer lokalnej bazy z danymi demo.
- Nowa baza jest pusta. Pierwszy salon załóż przez rejestrację w aplikacji.
- Uruchamiaj tylko jedną kopię aplikacji na tej samej bazie.

## Kopie zapasowe

Aplikacja nie robi ich sama. Kopia przy Dockerze, z krótką przerwą w działaniu:

```bash
docker compose stop
docker compose cp app:/app/data ./kopia-$(date +%F)
docker compose start
```

Bez Dockera zatrzymaj aplikację i skopiuj katalog z bazą (`DB_PATH`). Kopie trzymaj poza serwerem.
