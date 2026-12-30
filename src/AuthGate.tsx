import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { db } from './db';
import {
  addTotpToAuth, authenticatorUri, createLocalAuth, generateTotpSecret,
  verifyLocalAuth, verifyTotpCode, type LocalAuthRecord
} from './security';

const AUTH_KEY = 'local_auth_v1';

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

  useEffect(() => {
    const lock = () => { setUnlocked(false); setPassword(''); setOtp(''); };
    window.addEventListener('gesit:lock', lock);
    let alive = true;
    void readAuth().then(value => { if (alive) { setAccount(value); setLoading(false); } })
      .catch(e => { if (alive) { setError(e instanceof Error ? e.message : 'Gagal membaca akun.'); setLoading(false); } });
    return () => { alive = false; window.removeEventListener('gesit:lock', lock); };
  }, []);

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
      setAccount(secured); setUnlocked(true); setPassword(''); setConfirm('');
    } catch { setError('Authenticator gagal diaktifkan.'); }
    finally { setBusy(false); }
  }

  async function skipSetup() {
    if (!setupRecord) return;
    setBusy(true);
    try {
      await db.settings.put({ key: AUTH_KEY, value: JSON.stringify(setupRecord) });
      setAccount(setupRecord); setUnlocked(true); setPassword(''); setConfirm('');
    } catch { setError('Akun gagal disimpan.'); }
    finally { setBusy(false); }
  }

  async function login(e: FormEvent) {
    e.preventDefault(); if (!account) return;
    setBusy(true); setError('');
    try {
      const usernameMatches = username.trim().toLocaleLowerCase('id-ID') === account.username.trim().toLocaleLowerCase('id-ID');
      const ok = usernameMatches && await verifyLocalAuth(account, password, otp);
      if (!ok) { setError(account.totp ? 'Password atau kode authenticator salah.' : 'Username atau password salah.'); return; }
      setUnlocked(true); setPassword(''); setOtp('');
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
            <input className="gesit-auth-input" autoComplete="username" value={username || account.username} onChange={e=>setUsername(e.target.value)} placeholder={account.username}/>
          </label>
          <label className="gesit-auth-label">Password
            <input className="gesit-auth-input" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan password"/>
          </label>
          {account.totp && <label className="gesit-auth-label">Kode authenticator
            <input className="gesit-auth-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="6 digit"/>
          </label>}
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
