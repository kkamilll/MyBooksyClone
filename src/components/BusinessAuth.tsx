import { useEffect, useState } from 'react';
import { KeyRound, Store } from 'lucide-react';
import { api } from '../api';
import { APP_NAME, SALON_CATEGORIES } from '../brand';
import type { AppMeta, OwnerUser } from '../types';

interface BusinessAuthProps {
  onAuthenticated: (user: OwnerUser) => void;
}

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#6C47FF] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]/15';
const labelCls = 'mb-1 block text-xs font-semibold text-slate-600';

export function BusinessAuth({ onAuthenticated }: BusinessAuthProps) {
  const [view, setView] = useState<'login' | 'register'>('login');
  const [meta, setMeta] = useState<AppMeta | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register
  const [reg, setReg] = useState({
    owner_name: '',
    email: '',
    password: '',
    salon_name: '',
    category: SALON_CATEGORIES[0],
    city: '',
    district: '',
    address: '',
    phone: '',
    open_from: '09:00',
    open_to: '18:00',
    description: '',
  });

  useEffect(() => {
    api.getMeta().then(setMeta).catch(() => setMeta(null));
  }, []);

  function updateReg<K extends keyof typeof reg>(key: K, value: (typeof reg)[K]) {
    setReg((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(action: () => Promise<OwnerUser>) {
    setSubmitting(true);
    setError('');
    try {
      onAuthenticated(await action());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wystąpił błąd.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    submit(() => api.login(email, password));
  }

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const { open_from, open_to, ...rest } = reg;
    submit(() => api.register({ ...rest, open_hours: `${open_from} - ${open_to}` }));
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F0ECFF] text-[#6C47FF]">
            {view === 'login' ? <KeyRound className="h-5 w-5" /> : <Store className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              {view === 'login' ? 'Panel salonu' : 'Dołącz jako salon'}
            </h1>
            <p className="text-sm text-slate-500">
              {view === 'login'
                ? `Zaloguj się, aby zarządzać salonem w ${APP_NAME}.`
                : 'Załóż konto i przyjmuj rezerwacje online.'}
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(['login', 'register'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setView(v);
                setError('');
              }}
              className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition-all ${
                view === v ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {v === 'login' ? 'Logowanie' : 'Rejestracja'}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {view === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className={labelCls} htmlFor="login-email">E-mail</label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="login-password">Hasło</label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full cursor-pointer rounded-xl bg-[#6C47FF] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#5634E0] disabled:opacity-60"
            >
              {submitting ? 'Logowanie…' : 'Zaloguj się'}
            </button>

            {meta?.demo_login && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">Konto demo</div>
                <div className="mt-1">
                  {meta.demo_login.email} / {meta.demo_login.password}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(meta.demo_login!.email);
                    setPassword(meta.demo_login!.password);
                  }}
                  className="mt-2 cursor-pointer font-bold text-[#6C47FF] hover:underline"
                >
                  Wypełnij dane demo
                </button>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Konto</legend>
              <div>
                <label className={labelCls} htmlFor="reg-owner">Imię i nazwisko</label>
                <input id="reg-owner" required value={reg.owner_name} onChange={(e) => updateReg('owner_name', e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="reg-email">E-mail</label>
                  <input id="reg-email" type="email" required autoComplete="username" value={reg.email} onChange={(e) => updateReg('email', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-pass">Hasło (min. 8 znaków)</label>
                  <input id="reg-pass" type="password" required minLength={8} autoComplete="new-password" value={reg.password} onChange={(e) => updateReg('password', e.target.value)} className={inputCls} />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Salon</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="reg-salon">Nazwa salonu</label>
                  <input id="reg-salon" required value={reg.salon_name} onChange={(e) => updateReg('salon_name', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-cat">Kategoria</label>
                  <select id="reg-cat" value={reg.category} onChange={(e) => updateReg('category', e.target.value)} className={inputCls}>
                    {SALON_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-city">Miasto</label>
                  <input id="reg-city" required value={reg.city} onChange={(e) => updateReg('city', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-district">Dzielnica (opcjonalnie)</label>
                  <input id="reg-district" value={reg.district} onChange={(e) => updateReg('district', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-address">Adres</label>
                  <input id="reg-address" required value={reg.address} onChange={(e) => updateReg('address', e.target.value)} placeholder="ul. Przykładowa 1, 00-001" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-phone">Telefon</label>
                  <input id="reg-phone" type="tel" required value={reg.phone} onChange={(e) => updateReg('phone', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-from">Otwarte od</label>
                  <input id="reg-from" type="time" required value={reg.open_from} onChange={(e) => updateReg('open_from', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="reg-to">Otwarte do</label>
                  <input id="reg-to" type="time" required value={reg.open_to} onChange={(e) => updateReg('open_to', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="reg-desc">Opis (opcjonalnie)</label>
                <textarea id="reg-desc" rows={3} value={reg.description} onChange={(e) => updateReg('description', e.target.value)} className={inputCls} />
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={submitting}
              className="w-full cursor-pointer rounded-xl bg-[#6C47FF] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#5634E0] disabled:opacity-60"
            >
              {submitting ? 'Tworzenie konta…' : 'Załóż konto salonu'}
            </button>
            <p className="text-center text-xs text-slate-400">
              Po rejestracji dodaj usługi i zespół w panelu, a salon pojawi się w wyszukiwarce.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
