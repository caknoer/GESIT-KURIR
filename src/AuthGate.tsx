import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { db } from './db';
import {
  addTotpToAuth, authenticatorUri, createLocalAuth, generateTotpSecret,
  verifyLocalAuth, verifyTotpCode, type LocalAuthRecord
} from './security';

const AUTH_KEY = 'local_auth_v1';
const AUTH_SESSION_KEY = 'local_auth_session_expires_v1';
const SESSION_DURATION_MS = 60 * 60 * 1000;
const LOCKOUT_KEY = 'local_auth_lockout_v1';
type LoginThrottle = { failures: number; lockouts: number; lockedUntil: number };

async function readLoginThrottle(): Promise<LoginThrottle> {
  const saved = await db.settings.get(LOCKOUT_KEY);
  if (!saved?.value) return { failures: 0, lockouts: 0, lockedUntil: 0 };
  try {
    const value: unknown = JSON.parse(saved.value);
    if (typeof value === 'object' && value !== null) {
      const item = value as Partial<LoginThrottle>;
      if (Number.isInteger(item.failures) && Number.isInteger(item.lockouts) && Number.isFinite(item.lockedUntil)) {
        return { failures: Math.max(0, item.failures!), lockouts: Math.max(0, item.lockouts!), lockedUntil: Math.max(0, item.lockedUntil!) };
      }
    }
  } catch { /* Reset malformed local throttle metadata. */ }
  return { failures: 0, lockouts: 0, lockedUntil: 0 };
}

async function recordLoginFailure(): Promise<number> {
  const state = await readLoginThrottle();
  state.failures += 1;
  if (state.failures >= 5) {
    state.lockouts += 1;
    state.failures = 0;
    const duration = Math.min(5 * 60_000, 30_000 * (2 ** Math.min(state.lockouts - 1, 4)));
    state.lockedUntil = Date.now() + duration;
  }
  await db.settings.put({ key: LOCKOUT_KEY, value: JSON.stringify(state) });
  return state.lockedUntil;
}

async function readAuth(): Promise<LocalAuthRecord | null> {
  const saved = await db.settings.get(AUTH_KEY);
  if (!saved?.value) return null;
  try {
    const parsed: unknown = JSON.parse(saved.value);
    if (typeof parsed === 'object' && parsed !== null && (parsed as LocalAuthRecord).version === 1) return parsed as LocalAuthRecord;
  } catch { /* Invalid or old auth data must not be trusted. */ }
  throw new Error('Data akun lokal rusak. Jangan hapus database sebelum memulihkan backup.');
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<LocalAuthRecord | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [setupSecret, setSetupSecret] = useState('');
  const [setupRecord, setSetupRecord] = useState<LocalAuthRecord | null>(null);
  const [setupOtp, setSetupOtp] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    const lock = () => {
      window.localStorage.removeItem(AUTH_SESSION_KEY);
      setUnlocked(false);
      setPassword('');
      setOtp('');
    };
    window.addEventListener('gesit:lock', lock);
    let alive = true;
    void Promise.all([readAuth(), readLoginThrottle()]).then(([value, throttle]) => {
      if (alive) {
        setAccount(value);
        setUsername(value?.username ?? '');
        setLockedUntil(throttle.lockedUntil);
        const savedExpiry = Number(window.localStorage.getItem(AUTH_SESSION_KEY) || 0);
        if (value && Number.isFinite(savedExpiry) && savedExpiry > Date.now()) {
          setUnlocked(true);
        } else {
          window.localStorage.removeItem(AUTH_SESSION_KEY);
        }
        setLoading(false);
      }
    }).catch(e => { if (alive) { setError(e instanceof Error ? e.message : 'Gagal membaca akun.'); setLoading(false); } });
    return () => { alive = false; window.removeEventListener('gesit:lock', lock); };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    const savedExpiry = Number(window.localStorage.getItem(AUTH_SESSION_KEY) || 0);
    const remaining = savedExpiry - Date.now();
    if (remaining <= 0) {
      window.localStorage.removeItem(AUTH_SESSION_KEY);
      setUnlocked(false);
      return;
    }
    const timer = window.setTimeout(() => {
      window.localStorage.removeItem(AUTH_SESSION_KEY);
      setUnlocked(false);
      setPassword('');
      setOtp('');
      setError('Sesi login telah berakhir. Silakan masuk kembali.');
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [unlocked]);

  function unlockSession() {
    window.localStorage.setItem(AUTH_SESSION_KEY, String(Date.now() + SESSION_DURATION_MS));
    setUnlocked(true);
  }

  useEffect(() => {
    if (!lockedUntil) { setLockoutSeconds(0); return; }
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setLockoutSeconds(remaining);
      if (remaining === 0) {
        setLockedUntil(0);
        setError('Waktu penguncian selesai. Silakan masuk kembali.');
      }
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  async function register(e: FormEvent) {
    e.preventDefault(); setError('');
    if (username.trim().length < 3) return setError('Username minimal 3 karakter.');
    if (password.length < 10) return setError('Password minimal 10 karakter.');
    if (password !== confirm) return setError('Konfirmasi password tidak sama.');
    setBusy(true);
    try {
      const created = await createLocalAuth(username.trim(), password);
      setSetupRecord(created);
      setSetupSecret(generateTotpSecret());
      setShowSetup(true);
    } catch { setError('Gagal membuat akun lokal.'); }
    finally { setBusy(false); }
  }

  async function finishSetup() {
    if (!setupRecord || !setupSecret) return;
    setBusy(true); setError('');
    try {
      if (!await verifyTotpCode(setupSecret, setupOtp)) return setError('Kode OTP belum benar. Periksa waktu perangkat dan coba lagi.');
      const secured = await addTotpToAuth(setupRecord, password, setupSecret);
      await db.settings.put({ key: AUTH_KEY, value: JSON.stringify(secured) });
      setAccount(secured); unlockSession(); setPassword(''); setConfirm('');
    } catch { setError('Authenticator gagal diaktifkan.'); }
    finally { setBusy(false); }
  }

  async function skipSetup() {
    if (!setupRecord) return;
    setBusy(true);
    try {
      await db.settings.put({ key: AUTH_KEY, value: JSON.stringify(setupRecord) });
      setAccount(setupRecord); unlockSession(); setPassword(''); setConfirm('');
    } catch { setError('Akun gagal disimpan.'); }
    finally { setBusy(false); }
  }

  async function login(e: FormEvent) {
    e.preventDefault(); if (!account) return;
    setBusy(true); setError('');
    try {
      const throttle = await readLoginThrottle();
      if (throttle.lockedUntil > Date.now()) {
        setLockedUntil(throttle.lockedUntil);
        setError('');
        return;
      }
      const usernameMatches = username.trim().toLocaleLowerCase('id-ID') === account.username.trim().toLocaleLowerCase('id-ID');
      const passwordMatches = usernameMatches && await verifyLocalAuth(account, password, otp);
      if (!passwordMatches) {
        const nextLockedUntil = await recordLoginFailure();
        if (nextLockedUntil > Date.now()) setLockedUntil(nextLockedUntil);
        setError(nextLockedUntil > Date.now()
          ? ''
          : (!usernameMatches ? 'Username tidak cocok dengan akun lokal di perangkat ini.' : (account.totp ? 'Password atau kode authenticator salah.' : 'Password tidak cocok dengan akun lokal ini.')));
        return;
      }
      await db.settings.delete(LOCKOUT_KEY);
      unlockSession(); setPassword(''); setOtp('');
    } catch { setError('Gagal memverifikasi akun.'); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="gesit-auth-screen"><div className="gesit-auth-card">Memeriksa akun lokal GESIT...</div></div>;
  if (unlocked) return <>{children}</>;

  return <div className="gesit-auth-screen">
    <div className="gesit-auth-card">
      <div className="gesit-auth-mark">GESIT</div>
      <p className="gesit-auth-kicker">GAYA ELIT, KERJA SULIT</p>
      {showSetup && setupSecret ? <>
        <h1>Hubungkan Authenticator</h1>
        <p className="gesit-auth-description">Tambahkan akun ini di Google Authenticator atau Microsoft Authenticator. Masukkan secret key secara manual.</p>
        <div className="gesit-auth-secret">{setupSecret}</div>
        <button type="button" className="gesit-auth-secondary" onClick={()=>void navigator.clipboard?.writeText(authenticatorUri(setupSecret, username))}>Salin kode setup</button>
        <label className="gesit-auth-label">Kode 6 digit dari aplikasi authenticator
          <input className="gesit-auth-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={setupOtp} onChange={e=>setSetupOtp(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="000000"/>
        </label>
        {error && <p className="gesit-auth-error">{error}</p>}
        <button className="gesit-auth-primary" disabled={busy || setupOtp.length!==6} onClick={()=>void finishSetup()}>{busy?'Memproses...':'Aktifkan dan masuk'}</button>
        <button className="gesit-auth-secondary" disabled={busy} onClick={()=>void skipSetup()}>Lewati dulu</button>
      </> : account ? <>
        <h1>Masuk ke GESIT</h1>
        <p className="gesit-auth-description">Data kerja tersimpan di perangkat ini. Masuk untuk membuka aplikasi.</p>
        <form onSubmit={login}>
          <label className="gesit-auth-label">Username
            <input className="gesit-auth-input" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder={account.username}/>
          </label>
          <label className="gesit-auth-label">Password
            <input className="gesit-auth-input" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan password"/>
          </label>
          {account.totp && <label className="gesit-auth-label">Kode authenticator
            <input className="gesit-auth-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="6 digit"/>
          </label>}
          {lockoutSeconds > 0 && <p className="gesit-auth-error">Terlalu banyak percobaan. Aplikasi terkunci sementara. Coba lagi dalam {lockoutSeconds} detik.</p>}
          {error && <p className="gesit-auth-error">{error}</p>}
          <button className="gesit-auth-primary" disabled={busy || !password || (!!account.totp && otp.length!==6)}>{busy?'Memverifikasi...':'Masuk'}</button>
        </form>
      </> : <>
        <h1>Buat akun lokal</h1>
        <p className="gesit-auth-description">Akun ini hanya berlaku di perangkat ini. Tidak ada server dan tidak ada sinkronisasi cloud.</p>
        <form onSubmit={register}>
          <label className="gesit-auth-label">Username
            <input className="gesit-auth-input" autoComplete="username" minLength={3} maxLength={32} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Buat username"/>
          </label>
          <label className="gesit-auth-label">Password
            <input className="gesit-auth-input" type="password" autoComplete="new-password" minLength={10} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 10 karakter"/>
          </label>
          <label className="gesit-auth-label">Ulangi password
            <input className="gesit-auth-input" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Ulangi password"/>
          </label>
          {error && <p className="gesit-auth-error">{error}</p>}
          <button className="gesit-auth-primary" disabled={busy}>{busy?'Membuat akun...':'Buat akun dan lanjut'}</button>
        </form>
      </>}
      <p className="gesit-auth-footnote">Lokal di perangkat · Backup tetap tanggung jawab pengguna</p>
    </div>
  </div>;
}
