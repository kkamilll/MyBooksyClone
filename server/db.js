import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { hashPassword } from './security.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS salons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    city TEXT NOT NULL,
    district TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    rating REAL NOT NULL DEFAULT 5.0,
    review_count INTEGER NOT NULL DEFAULT 0,
    open_hours TEXT NOT NULL DEFAULT '09:00 - 20:00',
    is_promoted INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    salon_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    avatar_url TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    rating REAL NOT NULL DEFAULT 5.0,
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    salon_id INTEGER NOT NULL,
    category_name TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    duration_min INTEGER NOT NULL,
    price_pln INTEGER NOT NULL,
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    salon_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    staff_id INTEGER NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL,
    client_email TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    total_price INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
    FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    salon_id INTEGER NOT NULL,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    service_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE
  );

  -- Favorites are stored per anonymous client (browser) token
  CREATE TABLE IF NOT EXISTS client_favorites (
    client_token TEXT NOT NULL,
    salon_id INTEGER NOT NULL,
    PRIMARY KEY (client_token, salon_id),
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE
  );

  -- Salon owner accounts (business panel)
  CREATE TABLE IF NOT EXISTS salon_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    salon_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (salon_id) REFERENCES salons(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES salon_users(id) ON DELETE CASCADE
  );
`);

// --- Lightweight migrations for databases created by older versions ---
function hasColumn(table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
}

if (!hasColumn('bookings', 'client_token')) {
  db.exec(`ALTER TABLE bookings ADD COLUMN client_token TEXT NOT NULL DEFAULT ''`);
}
if (!hasColumn('services', 'archived')) {
  db.exec('ALTER TABLE services ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
}
if (!hasColumn('staff', 'archived')) {
  db.exec('ALTER TABLE staff ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
}
db.exec(`
  DROP TABLE IF EXISTS favorites;
  CREATE INDEX IF NOT EXISTS idx_bookings_salon_date ON bookings (salon_id, date);
  CREATE INDEX IF NOT EXISTS idx_bookings_client ON bookings (client_token);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
`);
db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());

function formatDateOffset(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function seedDatabase() {
  const count = db.prepare('SELECT COUNT(*) as c FROM salons').get().c;
  if (count > 0) return;

  const salonsData = [
    {
      slug: 'warsaw-gentlemens-barber',
      name: "Warsaw Gentlemen's Barber",
      category: 'Barber',
      city: 'Warszawa',
      district: 'Mokotów',
      address: 'ul. Puławska 48, 02-566 Warszawa',
      phone: '+48 512 340 120',
      description:
        'Klasyczny barbershop w sercu Mokotowa. Specjalizujemy się w precyzyjnym strzyżeniu męskim, trymowaniu brody na gorąco oraz rytuałach pielęgnacyjnych z użyciem kosmetyków premium.',
      image_url:
        'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 20:00',
      is_promoted: 1,
      staff: [
        {
          name: 'Mateusz Kowalski',
          role: 'Master Barber',
          avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
          bio: '10 lat doświadczenia w klasycznych cięciach i skin fade.',
          rating: 5.0,
        },
        {
          name: 'Kacper Nowak',
          role: 'Senior Barber',
          avatar_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
          bio: 'Mistrz stylizacji brody oraz strzyżenia nożyczkami.',
          rating: 4.9,
        },
        {
          name: 'Dawid Zieliński',
          role: 'Barber',
          avatar_url: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80',
          bio: 'Nowoczesne fryzury męskie, crop i messy fade.',
          rating: 4.8,
        },
      ],
      services: [
        { category_name: 'Strzyżenie', name: 'Strzyżenie męskie klasyczne', description: 'Konsultacja, mycie, strzyżenie i stylizacja.', duration_min: 45, price_pln: 110 },
        { category_name: 'Strzyżenie', name: 'Skin Fade / Buzz Cut', description: 'Precyzyjne cieniowanie od zera maszynką i brzytwą.', duration_min: 45, price_pln: 120 },
        { category_name: 'Broda', name: 'Trymowanie i konturowanie brody', description: 'Gorący ręcznik, brzytwa, olejek i balsam.', duration_min: 30, price_pln: 85 },
        { category_name: 'Pakiety', name: 'Combo: Włosy + Broda', description: 'Kompleksowa obsługa z myciem i gorącym ręcznikiem.', duration_min: 75, price_pln: 175 },
        { category_name: 'Pielęgnacja', name: 'Odsiwianie włosów lub brody', description: 'Naturalne tonowanie siwizny bez efektu odrostu.', duration_min: 30, price_pln: 90 },
      ],
      reviews: [
        { author_name: 'Tomasz W.', rating: 5, comment: 'Najlepszy fade na Mokotowie! Mateusz dokładnie słucha i doradza.', service_name: 'Combo: Włosy + Broda' },
        { author_name: 'Piotr K.', rating: 5, comment: 'Świetna atmosfera, kawa na wejściu i perfekcyjnie zrobiona broda.', service_name: 'Trymowanie i konturowanie brody' },
        { author_name: 'Michał S.', rating: 5, comment: 'Punktualnie, czysto i pełen profesjonalizm. Wracam regularnie.', service_name: 'Strzyżenie męskie klasyczne' },
      ],
    },
    {
      slug: 'atelier-fryzur-lumiere',
      name: 'Atelier Fryzur Lumière',
      category: 'Fryzjer',
      city: 'Warszawa',
      district: 'Śródmieście',
      address: 'ul. Mokotowska 27, 00-560 Warszawa',
      phone: '+48 601 890 450',
      description:
        'Butikowy salon fryzjerski z pasją do koloryzacji AirTouch, zdrowych włosów i nowoczesnych strzyżeń damskich. Pracujemy wyłącznie na kosmetykach Olaplex i Kérastase.',
      image_url:
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 21:00',
      is_promoted: 1,
      staff: [
        {
          name: 'Karolina Wiśniewska',
          role: 'Dyrektor Artystyczny / Kolorystka',
          avatar_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
          bio: 'Specjalistka koloryzacji AirTouch, Sombre i blondów.',
          rating: 5.0,
        },
        {
          name: 'Natalia Kamińska',
          role: 'Senior Stylist',
          avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
          bio: 'Strzyżenia damskie, modelowanie oraz regeneracja włosów.',
          rating: 4.9,
        },
      ],
      services: [
        { category_name: 'Strzyżenie damskie', name: 'Strzyżenie damskie + modelowanie', description: 'Mycie z masażem, strzyżenie dopasowane do rysów twarzy.', duration_min: 60, price_pln: 180 },
        { category_name: 'Koloryzacja', name: 'Koloryzacja jednolita (włosy średnie)', description: 'Farbowanie premium + maska regenerująca.', duration_min: 120, price_pln: 340 },
        { category_name: 'Koloryzacja', name: 'AirTouch / Sombre + tonowanie', description: 'Wielowymiarowy, naturalny efekt z ochroną Olaplex.', duration_min: 180, price_pln: 620 },
        { category_name: 'Pielęgnacja', name: 'Rytuał Kérastase + sauna parowa', description: 'Głęboka odbudowa i nawilżenie suchych włosów.', duration_min: 45, price_pln: 160 },
        { category_name: 'Stylizacja', name: 'Modelowanie / Fale Hollywood', description: 'Upięcie lub loki na wyjątkową okazję.', duration_min: 45, price_pln: 140 },
      ],
      reviews: [
        { author_name: 'Anna M.', rating: 5, comment: 'AirTouch wyszedł obłędnie! Włosy są miękkie i wyglądają mega naturalnie.', service_name: 'AirTouch / Sombre + tonowanie' },
        { author_name: 'Julia R.', rating: 5, comment: 'Pani Natalia ma złote ręce. Strzyżenie świetnie się układa nawet bez wysiłku.', service_name: 'Strzyżenie damskie + modelowanie' },
        { author_name: 'Magda Z.', rating: 4, comment: 'Piękne wnętrze i super obsługa, choć trzeba rezerwować z wyprzedzeniem.', service_name: 'Rytuał Kérastase + sauna parowa' },
      ],
    },
    {
      slug: 'nails-and-glow-studio',
      name: 'Nails & Glow Studio',
      category: 'Paznokcie',
      city: 'Kraków',
      district: 'Kazimierz',
      address: 'ul. Krakowska 19, 31-062 Kraków',
      phone: '+48 790 221 310',
      description:
        'Nowoczesne studio stylizacji paznokci na krakowskim Kazimierzu. Sterylność medyczna (autoklaw), ponad 300 kolorów hybryd i perfekcyjny manicure kombinowany.',
      image_url:
        'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 20:00',
      is_promoted: 1,
      staff: [
        {
          name: 'Wiktoria Lewandowska',
          role: 'Master Stylistka Paznokci',
          avatar_url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80',
          bio: 'Specjalizacja: manicure kombinowany, babyboomer i zdobienia ręczne.',
          rating: 5.0,
        },
        {
          name: 'Zuzanna Dąbrowska',
          role: 'Stylistka Paznokci',
          avatar_url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80',
          bio: 'Przedłużanie żelem, pedicure frezarkowy i stylizacje ślubne.',
          rating: 4.9,
        },
      ],
      services: [
        { category_name: 'Manicure', name: 'Manicure hybrydowy', description: 'Opracowanie skórek frezarką, baza proteinowa, kolor pod skórki.', duration_min: 75, price_pln: 145 },
        { category_name: 'Manicure', name: 'Uzupełnienie żelowe', description: 'Korekta architektury paznokcia i nowy kolor.', duration_min: 90, price_pln: 185 },
        { category_name: 'Manicure', name: 'Manicure japoński', description: 'Naturalne odżywienie i połysk płytki paznokcia.', duration_min: 45, price_pln: 110 },
        { category_name: 'Pedicure', name: 'Pedicure hybrydowy SPA', description: 'Opracowanie pięt, peeling, malowanie hybrydą i krem.', duration_min: 75, price_pln: 175 },
        { category_name: 'Dodatki', name: 'French / Babyboomer / Zdobienie', description: 'Precyzyjne zdobienie na wszystkich paznokciach.', duration_min: 30, price_pln: 35 },
      ],
      reviews: [
        { author_name: 'Kasia P.', rating: 5, comment: 'Hybryda trzyma się bez najmniejszego odprysku ponad 4 tygodnie!', service_name: 'Manicure hybrydowy' },
        { author_name: 'Oliwia K.', rating: 5, comment: 'Super czysto, narzędzia otwierane z pakietu przy kliencie. Polecam!', service_name: 'Pedicure hybrydowy SPA' },
      ],
    },
    {
      slug: 'zen-thai-spa-masaz',
      name: 'Zen Thai Spa & Masaż',
      category: 'Masaż i SPA',
      city: 'Warszawa',
      district: 'Wola',
      address: 'ul. Grzybowska 61, 00-844 Warszawa',
      phone: '+48 505 710 880',
      description:
        'Oaza spokoju w centrum biznesowej Woli. Autentyczne masaże tajskie, balijskie, Kobido oraz aromaterapeutyczne rytuały relaksacyjne wykonywane przez certyfikowane terapeutki.',
      image_url:
        'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1000&q=80',
      open_hours: '10:00 - 21:00',
      is_promoted: 0,
      staff: [
        {
          name: 'Suda Chaiyaphum',
          role: 'Terapeutka Masażu Tajskiego',
          avatar_url: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=300&q=80',
          bio: 'Certyfikowana mistrzyni szkoły Wat Pho w Bangkoku.',
          rating: 5.0,
        },
        {
          name: 'Agnieszka Szymańska',
          role: 'Specjalistka Kobido & Masażu',
          avatar_url: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=300&q=80',
          bio: 'Masaż liftingujący twarzy Kobido i masaż tkanek głębokich.',
          rating: 4.9,
        },
      ],
      services: [
        { category_name: 'Masaże ciała', name: 'Masaż tajski klasyczny (60 min)', description: 'Intensywny masaż łączący akupresurę z elementami jogi pasywnej.', duration_min: 60, price_pln: 210 },
        { category_name: 'Masaże ciała', name: 'Masaż balijski relaksacyjny (90 min)', description: 'Ciepłe olejki eteryczne, głębokie odprężenie mięśni.', duration_min: 90, price_pln: 290 },
        { category_name: 'Twarz', name: 'Masaż twarzy Kobido', description: 'Japoński lifting bez skalpela, redukcja napięć i obrzęków.', duration_min: 60, price_pln: 240 },
        { category_name: 'Pakiety SPA', name: 'Rytuał Gorących Kamieni', description: 'Rozgrzewający masaż bazaltowymi kamieniami + herbata ziołowa.', duration_min: 75, price_pln: 260 },
      ],
      reviews: [
        { author_name: 'Ewa B.', rating: 5, comment: 'Po 90 minutach balijskiego czułam się jak nowo narodzona. Magiczne miejsce.', service_name: 'Masaż balijski relaksacyjny (90 min)' },
        { author_name: 'Marek D.', rating: 5, comment: 'Kręgosłup po pracy przy biurku uratowany. Suda ma niesamowitą technikę.', service_name: 'Masaż tajski klasyczny (60 min)' },
      ],
    },
    {
      slug: 'brow-bar-lashes-studio',
      name: 'Brow Bar & Lashes Studio',
      category: 'Brwi i Rzęsy',
      city: 'Wrocław',
      district: 'Stare Miasto',
      address: 'ul. Świdnicka 14, 50-068 Wrocław',
      phone: '+48 662 410 990',
      description:
        'Specjalistyczne studio oprawy oka. Laminacja brwi, henna pudrowa, lifting rzęs oraz naturalne przedłużanie metodami objętościowymi.',
      image_url:
        'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 19:30',
      is_promoted: 0,
      staff: [
        {
          name: 'Aleksandra Woźniak',
          role: 'Lash & Brow Master',
          avatar_url: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=300&q=80',
          bio: 'Instruktorka stylizacji brwi i liftingu rzęs.',
          rating: 4.9,
        },
        {
          name: 'Maja Krawczyk',
          role: 'Stylistka Brwi i Rzęs',
          avatar_url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80',
          bio: 'Naturalny efekt, geometria brwi i delikatna regulacja.',
          rating: 4.8,
        },
      ],
      services: [
        { category_name: 'Brwi', name: 'Laminacja brwi + farbka + regulacja', description: 'Ułożenie włosków, koloryzacja i botoks odżywczy.', duration_min: 60, price_pln: 165 },
        { category_name: 'Brwi', name: 'Henna pudrowa z geometrią', description: 'Precyzyjny rysunek i naturalne podkreślenie kształtu.', duration_min: 45, price_pln: 115 },
        { category_name: 'Rzęsy', name: 'Lifting i laminacja rzęs + botoks', description: 'Podkręcenie, przyciemnienie i odżywienie naturalnych rzęs.', duration_min: 60, price_pln: 180 },
        { category_name: 'Pakiety', name: 'Pakiet: Laminacja brwi + Lifting rzęs', description: 'Kompletna oprawa oka podczas jednej wizyty.', duration_min: 105, price_pln: 310 },
      ],
      reviews: [
        { author_name: 'Paulina G.', rating: 5, comment: 'Brwi wyglądają idealnie przez 6 tygodni! Bardzo miła atmosfera.', service_name: 'Laminacja brwi + farbka + regulacja' },
        { author_name: 'Dominika L.', rating: 5, comment: 'Najlepszy lifting rzęs we Wrocławiu, zero podrażnień.', service_name: 'Lifting i laminacja rzęs + botoks' },
      ],
    },
    {
      slug: 'krakow-classic-barber',
      name: 'Kraków Classic Barber',
      category: 'Barber',
      city: 'Kraków',
      district: 'Podgórze',
      address: 'ul. Kalwaryjska 32, 30-504 Kraków',
      phone: '+48 531 889 201',
      description:
        'Oldschoolowy klimat, dobra muzyka i rzemieślnicze podejście do fryzjerstwa męskiego. Specjalizujemy się w długich brodach i klasycznych cięciach z przedziałkiem.',
      image_url:
        'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1000&q=80',
      open_hours: '10:00 - 20:00',
      is_promoted: 0,
      staff: [
        {
          name: 'Jakub Mazur',
          role: 'Head Barber',
          avatar_url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=300&q=80',
          bio: 'Specjalista od długich bród i klasycznego pompadoura.',
          rating: 4.9,
        },
        {
          name: 'Filip Grabowski',
          role: 'Barber',
          avatar_url: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=300&q=80',
          bio: 'Czyste fade’y i szybkie, precyzyjne strzyżenia.',
          rating: 4.8,
        },
      ],
      services: [
        { category_name: 'Strzyżenie', name: 'Strzyżenie męskie', description: 'Mycie, cięcie maszynką i nożyczkami, stylizacja.', duration_min: 45, price_pln: 95 },
        { category_name: 'Broda', name: 'Strzyżenie brody + gorący ręcznik', description: 'Modelowanie brody, brzytwa i pielęgnacja.', duration_min: 30, price_pln: 75 },
        { category_name: 'Pakiety', name: 'Pakiet Królewski (Włosy + Broda + Wosk)', description: 'Pełny serwis z depilacją woskiem nosa i uszu.', duration_min: 75, price_pln: 160 },
      ],
      reviews: [
        { author_name: 'Bartek N.', rating: 5, comment: 'Jakub świetnie ogarnia dłuższą brodę, polecam każdemu!', service_name: 'Strzyżenie brody + gorący ręcznik' },
      ],
    },
    {
      slug: 'klinika-urody-pure-skin',
      name: 'Klinika Urody Pure Skin',
      category: 'Kosmetyka',
      city: 'Gdańsk',
      district: 'Wrzeszcz',
      address: 'al. Grunwaldzka 102, 80-244 Gdańsk',
      phone: '+48 58 721 44 10',
      description:
        'Nowoczesna kosmetologia estetyczna i pielęgnacyjna. Indywidualne terapie dla cery wrażliwej, oczyszczanie wodorowe, mezoterapia i zabiegi bankietowe.',
      image_url:
        'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 20:00',
      is_promoted: 1,
      staff: [
        {
          name: 'mgr Marta Jankowska',
          role: 'Kosmetolog',
          avatar_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=300&q=80',
          bio: 'Specjalistka terapii przeciwtrądzikowych i anti-aging.',
          rating: 5.0,
        },
        {
          name: 'Klaudia Piotrowska',
          role: 'Kosmetolog',
          avatar_url: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=300&q=80',
          bio: 'Oczyszczanie wodorowe, kwasy medyczne i pielęgnacja twarzy.',
          rating: 4.9,
        },
      ],
      services: [
        { category_name: 'Oczyszczanie', name: 'Oczyszczanie wodorowe 6-etapowe', description: 'Głębokie oczyszczenie, infuzja tlenowa i maska algowa.', duration_min: 75, price_pln: 260 },
        { category_name: 'Zabiegi na twarz', name: 'Mezoterapia mikroigłowa Dermapen', description: 'Stymulacja kolagenu, poprawa jędrności i kolorytu skóry.', duration_min: 60, price_pln: 380 },
        { category_name: 'Zabiegi na twarz', name: 'Zabieg bankietowy Glow Express', description: 'Natychmiastowe nawilżenie i rozświetlenie przed wielkim wyjściem.', duration_min: 45, price_pln: 210 },
        { category_name: 'Konsultacje', name: 'Konsultacja kosmetologiczna + Beauty Plan', description: 'Diagnostyka skóry i dobranie pielęgnacji domowej.', duration_min: 30, price_pln: 100 },
      ],
      reviews: [
        { author_name: 'Monika T.', rating: 5, comment: 'Pani Marta ułożyła mi plan pielęgnacji i moja cera nigdy nie wyglądała lepiej.', service_name: 'Oczyszczanie wodorowe 6-etapowe' },
        { author_name: 'Sylwia K.', rating: 5, comment: 'Pełen profesjonalizm i zero pośpiechu. Czystość na najwyższym poziomie.', service_name: 'Zabieg bankietowy Glow Express' },
      ],
    },
    {
      slug: 'studio-wlosow-velvet',
      name: 'Studio Włosów Velvet',
      category: 'Fryzjer',
      city: 'Poznań',
      district: 'Jeżyce',
      address: 'ul. Dąbrowskiego 42, 60-841 Poznań',
      phone: '+48 61 843 22 90',
      description:
        'Kameralny salon na poznańskich Jeżycach. Specjalizujemy się w naturalnych refleksach, strzyżeniach kręconych włosów oraz organicznej pielęgnacji.',
      image_url:
        'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1000&q=80',
      open_hours: '09:00 - 19:00',
      is_promoted: 0,
      staff: [
        {
          name: 'Paulina Sikora',
          role: 'Stylistka Fryzur',
          avatar_url: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=300&q=80',
          bio: 'Certyfikowana specjalistka cięć włosów kręconych i falowanych.',
          rating: 4.9,
        },
        {
          name: 'Adam Pawlak',
          role: 'Fryzjer Damsko-Męski',
          avatar_url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=300&q=80',
          bio: 'Nowoczesne formy, boby oraz strzyżenia męskie nożyczkami.',
          rating: 4.8,
        },
      ],
      services: [
        { category_name: 'Strzyżenie', name: 'Strzyżenie włosów kręconych', description: 'Cięcie na sucho + mycie metodą CG i stylizacja dyfuzorem.', duration_min: 75, price_pln: 190 },
        { category_name: 'Strzyżenie', name: 'Strzyżenie damskie klasyczne', description: 'Mycie, strzyżenie i modelowanie na szczotkę.', duration_min: 60, price_pln: 150 },
        { category_name: 'Koloryzacja', name: 'Refleksy słoneczne + tonowanie', description: 'Delikatne rozświetlenie pasm bez efektu odrostu.', duration_min: 150, price_pln: 420 },
      ],
      reviews: [
        { author_name: 'Weronika A.', rating: 5, comment: 'W końcu ktoś kto naprawdę potrafi obciąć kręcone włosy!', service_name: 'Strzyżenie włosów kręconych' },
      ],
    },
  ];

  const insertSalon = db.prepare(`
    INSERT INTO salons (slug, name, category, city, district, address, phone, description, image_url, rating, review_count, open_hours, is_promoted)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertStaff = db.prepare(`
    INSERT INTO staff (salon_id, name, role, avatar_url, bio, rating)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertService = db.prepare(`
    INSERT INTO services (salon_id, category_name, name, description, duration_min, price_pln)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertReview = db.prepare(`
    INSERT INTO reviews (salon_id, author_name, rating, comment, service_name)
    VALUES (?, ?, ?, ?, ?)
  `);

  const createdSalons = [];

  for (const s of salonsData) {
    const avgRating =
      s.reviews.length > 0
        ? Number((s.reviews.reduce((acc, r) => acc + r.rating, 0) / s.reviews.length).toFixed(1))
        : 5.0;

    const salonRes = insertSalon.run(
      s.slug,
      s.name,
      s.category,
      s.city,
      s.district,
      s.address,
      s.phone,
      s.description,
      s.image_url,
      avgRating,
      s.reviews.length,
      s.open_hours,
      s.is_promoted
    );
    const salonId = Number(salonRes.lastInsertRowid);

    const staffIds = [];
    for (const st of s.staff) {
      const stRes = insertStaff.run(salonId, st.name, st.role, st.avatar_url, st.bio, st.rating);
      staffIds.push(Number(stRes.lastInsertRowid));
    }

    const serviceIds = [];
    for (const srv of s.services) {
      const srvRes = insertService.run(salonId, srv.category_name, srv.name, srv.description, srv.duration_min, srv.price_pln);
      serviceIds.push({ id: Number(srvRes.lastInsertRowid), price: srv.price_pln, duration: srv.duration_min });
    }

    for (const rev of s.reviews) {
      insertReview.run(salonId, rev.author_name, rev.rating, rev.comment, rev.service_name);
    }

    createdSalons.push({ salonId, staffIds, serviceIds });
  }


  // Seed realistic bookings (today, tomorrow, in 2 days, and yesterday completed)
  const insertBooking = db.prepare(`
    INSERT INTO bookings (salon_id, service_id, staff_id, client_name, client_phone, client_email, date, start_time, end_time, total_price, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const inTwoDays = formatDateOffset(2);
  const yesterday = formatDateOffset(-1);

  const s0 = createdSalons[0]; // Warsaw Gentlemen's Barber
  const s1 = createdSalons[1]; // Atelier Fryzur Lumiere
  const s2 = createdSalons[2]; // Nails & Glow Studio

  insertBooking.run(s0.salonId, s0.serviceIds[3].id, s0.staffIds[0], 'Kamil Nowak', '+48 501 234 567', 'kamil@example.pl', today, '11:00', '12:15', s0.serviceIds[3].price, 'confirmed', 'Proszę o niski fade');
  insertBooking.run(s0.salonId, s0.serviceIds[0].id, s0.staffIds[1], 'Tomasz Zieliński', '+48 602 345 678', 'tomasz@example.pl', today, '13:30', '14:15', s0.serviceIds[0].price, 'confirmed', '');
  insertBooking.run(s0.salonId, s0.serviceIds[1].id, s0.staffIds[0], 'Paweł Wiśniewski', '+48 509 876 543', 'pawel@example.pl', today, '15:00', '15:45', s0.serviceIds[1].price, 'confirmed', '');
  insertBooking.run(s0.salonId, s0.serviceIds[2].id, s0.staffIds[2], 'Marek Kamiński', '+48 791 111 222', 'marek@example.pl', tomorrow, '10:30', '11:00', s0.serviceIds[2].price, 'confirmed', 'Gorący ręcznik');
  insertBooking.run(s0.salonId, s0.serviceIds[0].id, s0.staffIds[0], 'Kamil Nowak', '+48 501 234 567', 'kamil@example.pl', yesterday, '16:00', '16:45', s0.serviceIds[0].price, 'completed', '');

  insertBooking.run(s1.salonId, s1.serviceIds[0].id, s1.staffIds[1], 'Anna Kowalczyk', '+48 600 987 654', 'anna@example.pl', tomorrow, '12:00', '13:00', s1.serviceIds[0].price, 'confirmed', 'Włosy do ramion');
  insertBooking.run(s2.salonId, s2.serviceIds[0].id, s2.staffIds[0], 'Karolina Maj', '+48 511 456 789', 'karolina@example.pl', inTwoDays, '14:00', '15:15', s2.serviceIds[0].price, 'confirmed', 'Kolor nude / pastel');
}

export const DEMO_PASSWORD = 'demo1234';
export const demoEmailFor = (slug) => `${slug}@demo.local`;

/** Creates one demo owner account per salon that has none (demo mode only). */
function seedDemoAccounts() {
  const salons = db
    .prepare('SELECT s.id, s.slug, s.name FROM salons s WHERE NOT EXISTS (SELECT 1 FROM salon_users u WHERE u.salon_id = s.id)')
    .all();
  const insert = db.prepare('INSERT OR IGNORE INTO salon_users (salon_id, name, email, password_hash) VALUES (?, ?, ?, ?)');
  for (const s of salons) {
    insert.run(s.id, `Właściciel — ${s.name}`, demoEmailFor(s.slug), hashPassword(DEMO_PASSWORD));
  }
}

if (config.seed) {
  seedDatabase();
  seedDemoAccounts();
}

export default db;
