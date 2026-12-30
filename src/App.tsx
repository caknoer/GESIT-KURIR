import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Archive, ArrowDownToLine, ArrowUpFromLine, Check, CheckCircle2, ClipboardList, Clock3, MapPin, Package, Plus, Search, Truck, X, AlertCircle, Trash2, Camera, ImagePlus, MessageCircle, Phone, Sun, Moon, Layers, House, Map as MapIcon, Users, MoreHorizontal, Navigation } from 'lucide-react';
import { db, exportDatabase, importDatabase, inspectBackup, type RestoreMode } from './db';
import type { DeliveryPackage, PackageStatus } from './types';

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => { detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>> };
    Tesseract?: { createWorker(language: string): Promise<{ recognize(image: File): Promise<{ data: { text: string } }>; terminate(): Promise<void> }> };
  }
}

type Filter = 'all' | PackageStatus;
type MainTab = 'home' | 'map' | 'packages' | 'contacts' | 'more';
const statusText: Record<PackageStatus, string> = { pending: 'Belum diantar', success: 'Berhasil', failed: 'Gagal' };
const statusStyle: Record<PackageStatus, string> = {
  pending: 'bg-amber-50 text-amber-700',
  success: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-rose-50 text-rose-700'
};
const newId = () => crypto.randomUUID();

async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('File harus berupa gambar.');
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Gagal memproses foto.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(source);
  }
}

function App() {
  const [packages, setPackages] = useState<DeliveryPackage[]>([]);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState('Menyiapkan kamera...');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [village, setVillage] = useState('');
  const [hamlet, setHamlet] = useState('');
  const [groupBy, setGroupBy] = useState<'village' | 'hamlet'>('village');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [themeReady, setThemeReady] = useState(false);
  const [photo, setPhoto] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();
  const [locationBusy, setLocationBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [aboutSection, setAboutSection] = useState<string | null>('identity');
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const ocrRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  async function refresh() { setPackages(await db.packages.orderBy('createdAt').reverse().toArray()); }
  useEffect(() => {
    void refresh();
    void db.settings.get('theme').then(setting => {
      if (setting?.value === 'dark' || setting?.value === 'light') setTheme(setting.value);
      setThemeReady(true);
    });
  }, []);
  useEffect(() => {
    if (!themeReady) return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    void db.settings.put({ key: 'theme', value: theme });
  }, [theme, themeReady]);

  const counts = useMemo(() => ({
    all: packages.length,
    pending: packages.filter(p => p.status === 'pending').length,
    success: packages.filter(p => p.status === 'success').length,
    failed: packages.filter(p => p.status === 'failed').length
  }), [packages]);

  const visible = useMemo(() => packages.filter(p => {
    const matchesFilter = filter === 'all' || p.status === filter;
    const q = search.trim().toLocaleLowerCase('id-ID');
    const matchesSearch = !q || [p.recipient, p.phone, p.trackingNumber || '', p.address, p.village || '', p.hamlet || '', p.notes].some(v => v.toLocaleLowerCase('id-ID').includes(q));
    return matchesFilter && matchesSearch;
  }), [packages, filter, search]);

  const groupedVisible = useMemo(() => {
    const groups = new Map<string, DeliveryPackage[]>();
    const sorted = [...visible].sort((a, b) => {
      const areaA = (groupBy === 'village' ? a.village : `${a.village || 'Desa belum diisi'} / ${a.hamlet || 'Dusun belum diisi'}`) || 'Wilayah belum diisi';
      const areaB = (groupBy === 'village' ? b.village : `${b.village || 'Desa belum diisi'} / ${b.hamlet || 'Dusun belum diisi'}`) || 'Wilayah belum diisi';
      return areaA.localeCompare(areaB, 'id') || a.recipient.localeCompare(b.recipient, 'id');
    });
    for (const item of sorted) {
      const key = groupBy === 'village'
        ? (item.village?.trim() || 'Desa belum diisi')
        : `${item.village?.trim() || 'Desa belum diisi'} / ${item.hamlet?.trim() || 'Dusun belum diisi'}`;
      groups.set(key, [...(groups.get(key) || []), item]);
    }
    return [...groups.entries()];
  }, [visible, groupBy]);

  function whatsappUrl(phoneNumber: string) {
    let digits = phoneNumber.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    if (!digits.startsWith('62')) digits = '62' + digits;
    return `https://wa.me/${digits}`;
  }


  useEffect(() => {
    if (!scanOpen) return;
    let stream: MediaStream | undefined;
    let active = true;
    let timer: number | undefined;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Browser tidak mendukung akses kamera.');
        if (!window.BarcodeDetector) throw new Error('Pemindai barcode belum didukung browser ini. Gunakan Chrome terbaru.');
        const detector = new window.BarcodeDetector({ formats: ['code_128', 'qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!active || !videoRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setScanStatus('Arahkan barcode atau QR ke dalam bingkai.');
        timer = window.setInterval(async () => {
          if (!active || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const value = codes[0]?.rawValue?.trim();
            if (value) { setTrackingNumber(value); setScanStatus('Kode terbaca: ' + value); setScanOpen(false); }
          } catch { /* frame belum siap */ }
        }, 650);
      } catch (error) { setScanStatus(error instanceof Error ? error.message : 'Kamera gagal dibuka.'); }
    })();
    return () => { active = false; if (timer) window.clearInterval(timer); stream?.getTracks().forEach(track => track.stop()); };
  }, [scanOpen]);

  async function scanLabel(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrBusy(true);
    setOcrText('');
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Foto label maksimal 15 MB.');
      if (!window.Tesseract) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Gagal memuat mesin OCR. Periksa koneksi internet lalu coba lagi.'));
          document.head.appendChild(script);
        });
      }
      if (!window.Tesseract) throw new Error('Mesin OCR tidak tersedia.');
      const worker = await window.Tesseract.createWorker('ind+eng');
      try {
        const result = await worker.recognize(file);
        const raw = result.data.text.trim();
        setOcrText(raw);
        const lines = raw.split(/\r?\n/).map(line => line.replace(/[|]/g, 'I').replace(/\s+/g, ' ').trim()).filter(Boolean);
        const phoneMatch = raw.match(/(?:\+?62|0)[\s.-]?8[1-9](?:[\s.-]?\d){7,12}/);
        const trackingMatch = raw.match(/\b[A-Z0-9]{10,20}\b/i);
        const labelValue = (labels: string[]) => {
          const pattern = new RegExp("^\\s*(?:" + labels.join("|") + ")\\s*[:：=\\-]?\\s*(.*)$", "i");
          for (let i = 0; i < lines.length; i++) {
            const match = lines[i].match(pattern);
            if (!match) continue;
            const sameLine = (match[1] || "").trim();
            if (sameLine.length > 1) return sameLine;
            const next = lines[i + 1] || "";
            if (next && !/^(?:no\\.?\\s*(?:hp|telp|resi)|telp|telepon|alamat|address|desa|kelurahan|dusun|kecamatan|kota|kode pos)\\b/i.test(next)) return next;
          }
          return "";
        };
        const name = labelValue(["nama penerima", "penerima", "consignee", "receiver", "kepada"]);
        const phoneValue = phoneMatch?.[0].replace(/[\\s.-]/g, "");
        const addressValue = labelValue(["alamat lengkap", "alamat", "address", "tujuan"]);
        const villageValue = labelValue(["desa", "kelurahan"]);
        const hamletValue = labelValue(["dusun", "kampung"]);
        const fallbackName = lines.find(line => /^(?:yth\\.?|kepada)\\s+/i.test(line))?.replace(/^(?:yth\\.?|kepada)\\s+/i, "").trim();
        const fallbackAddress = lines.find(line => /(?:jl\\.?|jalan|gang|gg\\.?|dusun|desa|rt\\s*[/.-]?\\s*rw)/i.test(line) && line.length > 12);
        if (name || fallbackName) setRecipient((name || fallbackName || "").replace(/^(?:nama\\s*)/i, "").trim());
        if (phoneValue) setPhone(phoneValue);
        if (trackingMatch) setTrackingNumber(trackingMatch[0]);
        if (addressValue) setAddress(addressValue);
        else if (fallbackAddress) setAddress(fallbackAddress);
        if (villageValue) setVillage(villageValue);
        if (hamletValue) setHamlet(hamletValue);
        setNotice(name || phoneValue || addressValue ? "OCR selesai. Kolom yang terbaca sudah diisi. Periksa kembali sebelum menyimpan." : "Teks terbaca, tetapi data penerima belum berhasil dikenali. Lihat teks OCR mentah dan isi kolom secara manual.");
      } finally { await worker.terminate(); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal membaca label.'); }
    finally { setOcrBusy(false); e.target.value = ''; window.setTimeout(() => setNotice(''), 5000); }
  }

  async function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Ukuran foto maksimal 15 MB sebelum dikompres.');
      setPhoto(await compressPhoto(file));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal membaca foto.');
      window.setTimeout(() => setNotice(''), 3500);
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  }

  function getCurrentLocation(): Promise<{ latitude: number; longitude: number }> {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('GPS tidak tersedia di browser ini.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        position => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }),
        error => {
          const message = error.code === error.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk Chrome.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Lokasi belum bisa dideteksi. Pastikan GPS aktif.'
              : 'GPS terlalu lama merespons. Coba lagi di area terbuka.';
          reject(new Error(message));
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
      );
    });
  }

  async function captureLocation() {
    setLocationBusy(true);
    try {
      const point = await getCurrentLocation();
      setLatitude(point.latitude);
      setLongitude(point.longitude);
      setNotice('Titik lokasi berhasil direkam.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal mengambil lokasi.');
    } finally {
      setLocationBusy(false);
      window.setTimeout(() => setNotice(''), 4000);
    }
  }

  async function savePackageLocation(item: DeliveryPackage) {
    setLocationBusy(true);
    try {
      const point = await getCurrentLocation();
      await db.packages.update(item.id, { ...point, updatedAt: new Date().toISOString() });
      await refresh();
      setNotice('Titik lokasi ' + item.recipient + ' berhasil disimpan.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal menyimpan lokasi.');
    } finally {
      setLocationBusy(false);
      window.setTimeout(() => setNotice(''), 4000);
    }
  }

  function openMaps(item: DeliveryPackage) {
    if (typeof item.latitude !== 'number' || typeof item.longitude !== 'number') return;
    const destination = item.latitude + ',' + item.longitude;
    window.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination), '_blank', 'noopener,noreferrer');
  }

  async function addPackage(e: FormEvent) {
    e.preventDefault();
    if (!recipient.trim() || !address.trim()) return;
    const now = new Date().toISOString();
    const item: DeliveryPackage = {
      id: newId(), recipient: recipient.trim(), phone: phone.trim(), trackingNumber: trackingNumber.trim(), address: address.trim(),
      village: village.trim(), hamlet: hamlet.trim(), notes: notes.trim(), photoDataUrl: photo || undefined, latitude, longitude, status: 'pending',
      createdAt: now, updatedAt: now, deliveredAt: null
    };
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.add(item);
      await db.deliveryHistory.add({ id: newId(), packageId: item.id, status: 'pending', changedAt: now });
    });
    setRecipient(''); setPhone(''); setTrackingNumber(''); setOcrText(''); setAddress(''); setVillage(''); setHamlet(''); setNotes(''); setPhoto(''); setLatitude(undefined); setLongitude(undefined); setShowForm(false);
    await refresh();
    setNotice('Paket berhasil ditambahkan.');
    window.setTimeout(() => setNotice(''), 2500);
  }

  async function updateStatus(item: DeliveryPackage, status: PackageStatus) {
    const now = new Date().toISOString();
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.update(item.id, { status, updatedAt: now, deliveredAt: status === 'pending' ? null : now });
      await db.deliveryHistory.add({ id: newId(), packageId: item.id, status, changedAt: now });
    });
    await refresh();
  }

  async function removePackage(item: DeliveryPackage) {
    if (!window.confirm(`Hapus paket atas nama ${item.recipient}?`)) return;
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.delete(item.id);
      await db.deliveryHistory.where('packageId').equals(item.id).delete();
    });
    await refresh();
  }

  async function downloadBackup() {
    setBusy(true);
    try {
      const backup = await exportDatabase();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `GESIT-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); URL.revokeObjectURL(url);
      setNotice('Backup berhasil dibuat, termasuk foto dan titik koordinat.');
    } catch { setNotice('Gagal membuat backup.'); }
    finally { setBusy(false); window.setTimeout(() => setNotice(''), 3000); }
  }

  async function restoreBackup(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('File backup maksimal 100 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      const summary = inspectBackup(parsed);
      const action = restoreMode === 'replace' ? 'MENGGANTI seluruh data lokal' : 'MENGGABUNGKAN data dengan data lokal';
      if (!window.confirm(`Backup valid.\n\nPaket: ${summary.packages}\nRiwayat: ${summary.deliveryHistory}\nPengaturan: ${summary.settings}\n\nMode: ${action}.\n\nLanjutkan?`)) return;
      const imported = await importDatabase(parsed, restoreMode);
      await refresh();
      setNotice(`Pemulihan selesai: ${imported.packages} paket, ${imported.deliveryHistory} riwayat, dan ${imported.settings} pengaturan.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal membaca file backup.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
      window.setTimeout(() => setNotice(''), 6000);
    }
  }

    const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  return (
    <div className="app-shell min-h-screen min-w-0 overflow-x-hidden bg-[#f4f6fa]">
      <header className="bg-[#101827] text-white px-4 sm:px-5 pt-6 sm:pt-7 pb-7 sm:pb-8 rounded-b-[24px] sm:rounded-b-[28px]">
        <div className="max-w-2xl mx-auto min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[27px] font-black tracking-[.12em] leading-none">GESIT</div>
              <div className="text-[11px] font-semibold tracking-[.18em] text-slate-300 mt-2">GAYA ELIT, KERJA SULIT</div>
              <div className="text-xs text-slate-400 mt-1">Kerjanya Gesit, Hidup Nggak Makin Sulit.</div>
            </div>
            <div className="flex items-center gap-2 shrink-0"><button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Aktifkan mode malam' : 'Aktifkan mode siang'} className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">{theme === 'light' ? <Moon size={19}/> : <Sun size={19}/>}</button><div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"><Truck size={23}/></div></div>
          </div>
          <div className="mt-5 text-xs sm:text-sm text-slate-300 capitalize">{today} <span className="text-slate-500">· Data tersimpan di perangkat ini</span></div>
          <h1 className="text-xl font-bold mt-2">Siap mengantar paket?</h1>
          <p className="text-sm text-slate-400 mt-1">Catat, antar, tandai selesai. Tidak perlu internet.</p>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Total paket</div><div className="text-2xl font-bold mt-1">{counts.all}</div></div>
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Berhasil</div><div className="text-2xl font-bold mt-1 text-emerald-300">{counts.success}</div></div>
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Tersisa</div><div className="text-2xl font-bold mt-1 text-amber-300">{counts.pending}</div></div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto w-full min-w-0 px-3 sm:px-4 pb-28 safe-bottom">
        {notice && <div role="status" className="mt-4 panel px-3 sm:px-4 py-3 text-sm flex gap-2 items-start"><CheckCircle2 size={18} className="text-emerald-600 shrink-0"/><span className="break-words">{notice}</span></div>}

        {activeTab === 'home' && <>
          <section className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2 sm:gap-3 mt-4">
            <button onClick={() => setShowForm(true)} className="btn-primary flex items-center justify-center gap-2 min-h-12"><Plus size={19}/> Tambah paket</button>
            <button onClick={() => void downloadBackup()} disabled={busy} className="btn-muted flex items-center justify-center gap-2 min-h-12"><ArrowDownToLine size={18}/> Backup data</button>
          </section>
          <section className="panel mt-4 p-3 sm:p-4">
            <div className="flex items-center gap-2 font-bold"><ClipboardList size={18} className="text-blue-600"/> Ringkasan pengiriman</div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mt-3 text-center">
              {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => (
                <button key={key} onClick={() => { setFilter(key); setActiveTab('packages'); }} className={`min-w-0 rounded-xl py-3 px-1 ${filter === key ? 'bg-blue-50 ring-1 ring-blue-200' : 'bg-slate-50'}`}>
                  <div className="text-xl font-extrabold">{counts[key]}</div>
                  <div className="text-[9px] sm:text-[10px] leading-tight text-slate-500 mt-1">{key === 'all' ? 'Semua' : statusText[key]}</div>
                </button>
              ))}
            </div>
          </section>
          <section className="panel mt-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <div><div className="font-bold">Pekerjaan hari ini</div><p className="text-xs text-slate-500 mt-1">Pantau paket dan lanjutkan pengantaran.</p></div>
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center"><Truck size={22}/></div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button onClick={() => setActiveTab('packages')} className="btn-muted min-h-10 text-xs">Lihat daftar paket</button>
              <button onClick={() => setActiveTab('map')} className="btn-muted min-h-10 text-xs">Buka titik lokasi</button>
            </div>
          </section>
        </>}
        {activeTab === 'packages' && <>
        <section className="mt-5 sm:mt-6 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-lg">Daftar paket</h2>
            <span className="text-xs text-slate-500 shrink-0">{visible.length} paket</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3"><label className="text-xs font-semibold text-slate-500 flex items-center gap-1"><Layers size={14}/> Kelompokkan:</label><select value={groupBy} onChange={e => setGroupBy(e.target.value as 'village' | 'hamlet')} className="field !w-auto !py-2 text-xs"><option value="village">Per desa</option><option value="hamlet">Per dusun</option></select></div>
          <div className="relative mb-3">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input className="field pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama, nomor, atau alamat..."/>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1">
            {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => <button key={key} onClick={() => setFilter(key)} className={`shrink-0 min-h-10 rounded-full px-3 py-2 text-xs font-semibold ${filter === key ? 'bg-[#101827] text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>{key === 'all' ? 'Semua' : statusText[key]}</button>)}
          </div>

          {visible.length === 0 ? (
            <div className="panel py-10 px-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center"><Package className="text-slate-400"/></div>
              <div className="font-bold mt-3">{packages.length === 0 ? 'Belum ada paket' : 'Paket tidak ditemukan'}</div>
              <p className="text-sm text-slate-500 mt-1">{packages.length === 0 ? 'Tambahkan paket pertama untuk memulai.' : 'Coba kata kunci atau filter lain.'}</p>
              {packages.length === 0 && <button onClick={() => setShowForm(true)} className="btn-primary mt-4">Tambah paket pertama</button>}
            </div>
          ) : <div className="space-y-4">
            {groupedVisible.map(([groupName, groupItems]) => <section key={groupName} className="space-y-3"><div className="flex items-center justify-between px-1"><h3 className="font-bold text-sm text-slate-700">{groupName}</h3><span className="text-[11px] text-slate-400">{groupItems.length} paket</span></div>{groupItems.map(item => <article key={item.id} className="panel p-3 sm:p-4 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[15px] break-words">{item.recipient}</div>
                  {item.trackingNumber && <div className="text-xs text-slate-500 mt-1">Resi: <span className="font-semibold">{item.trackingNumber}</span></div>}{item.phone && <div className="flex flex-wrap items-center gap-2 mt-1"><span className="text-xs text-slate-500">{item.phone}</span><a href={whatsappUrl(item.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 px-2 py-1 text-[11px] font-bold"><MessageCircle size={13}/> WhatsApp</a><a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 text-blue-700 px-2 py-1 text-[11px] font-bold"><Phone size={13}/> Telepon</a></div>}
                </div>
                <span className={`shrink-0 text-[10px] font-bold px-2 py-1.5 rounded-full whitespace-nowrap ${statusStyle[item.status]}`}>{statusText[item.status]}</span>
              </div>
              {(item.village || item.hamlet) && <div className="text-xs text-slate-500 mt-2">{[item.hamlet, item.village].filter(Boolean).join(', ')}</div>}
              <div className="flex gap-2 mt-3 text-sm text-slate-600 min-w-0"><MapPin size={17} className="shrink-0 text-slate-400 mt-0.5"/><span className="whitespace-pre-wrap break-words min-w-0">{item.address}</span></div>
              {item.photoDataUrl && <div className="mt-3"><img src={item.photoDataUrl} alt={`Foto rumah penerima ${item.recipient}`} loading="lazy" className="house-photo" /></div>}
              {item.notes && <p className="text-xs text-slate-500 mt-2 bg-slate-50 rounded-lg p-2 break-words">{item.notes}</p>}
              {typeof item.latitude === 'number' && typeof item.longitude === 'number' ? (
                <div className="mt-3 rounded-xl bg-blue-50 border border-blue-100 p-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-800"><MapPin size={15}/> Titik lokasi tersimpan</div>
                  <div className="text-[11px] text-blue-700 mt-1 break-all">{item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}</div>
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => openMaps(item)} className="flex-1 min-h-10 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"><MapPin size={14}/> Navigasi Google Maps</button>
                    <button onClick={() => void savePackageLocation(item)} disabled={locationBusy} className="btn-muted min-h-10 text-xs">Perbarui titik</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => void savePackageLocation(item)} disabled={locationBusy} className="mt-3 w-full min-h-10 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><MapPin size={15}/> {locationBusy ? 'Mencari GPS...' : 'Simpan titik lokasi rumah'}</button>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                {item.status !== 'success' && <button onClick={() => void updateStatus(item, 'success')} className="flex-1 min-w-[100px] min-h-10 bg-emerald-50 text-emerald-700 rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5"><Check size={15}/> Berhasil</button>}
                {item.status !== 'failed' && <button onClick={() => void updateStatus(item, 'failed')} className="flex-1 min-w-[100px] min-h-10 bg-rose-50 text-rose-700 rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5"><AlertCircle size={15}/> Gagal</button>}
                {item.status !== 'pending' && <button onClick={() => void updateStatus(item, 'pending')} className="btn-muted min-h-10 text-xs">Reset</button>}
                <button onClick={() => void removePackage(item)} aria-label="Hapus paket" className="min-w-10 min-h-10 flex items-center justify-center text-slate-400 hover:text-rose-600"><Trash2 size={16}/></button>
              </div>
              {item.deliveredAt && <div className="text-[10px] text-slate-400 mt-2 flex items-center gap-1"><Clock3 size={12}/> Diperbarui {new Date(item.deliveredAt).toLocaleString('id-ID')}</div>}
            </article>)}</section>)}
          </div>}
        </section>

        </>}
        {activeTab === 'map' && <section className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-extrabold">Peta pengantaran</h2><p className="text-xs text-slate-500 mt-1">Titik GPS yang sudah disimpan pada paket.</p></div><span className="text-xs font-semibold text-blue-700 bg-blue-50 rounded-full px-3 py-1">{packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').length} titik</span></div>
          {packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').length === 0 ? <div className="panel p-6 text-center"><MapPin size={28} className="mx-auto text-slate-400"/><div className="font-bold mt-3">Belum ada titik lokasi</div><p className="text-sm text-slate-500 mt-1">Simpan koordinat GPS dari detail paket. Setelah itu, lokasi bisa dibuka di Google Maps.</p><button onClick={() => setActiveTab('packages')} className="btn-primary mt-4">Buka daftar paket</button></div> : packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').map(item => <article key={item.id} className="panel p-4">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="font-bold break-words">{item.recipient}</div><div className="text-xs text-slate-500 mt-1">{[item.hamlet,item.village].filter(Boolean).join(', ') || 'Wilayah belum diisi'}</div><p className="text-xs text-slate-600 mt-2 break-words">{item.address}</p><div className="text-[11px] text-slate-400 mt-2">{item.latitude?.toFixed(6)}, {item.longitude?.toFixed(6)}</div></div><span className={`text-[10px] font-bold px-2 py-1 rounded-full ${statusStyle[item.status]}`}>{statusText[item.status]}</span></div>
            <button onClick={() => openMaps(item)} className="btn-primary w-full min-h-11 mt-3 flex items-center justify-center gap-2"><Navigation size={16}/> Navigasi Google Maps</button>
          </article>)}
        </section>}
        {activeTab === 'contacts' && <section className="mt-4 space-y-3">
          <div><h2 className="text-lg font-extrabold">Kontak penerima</h2><p className="text-xs text-slate-500 mt-1">Kontak disusun otomatis dari data paket yang memiliki nomor HP.</p></div>
          {packages.filter(p => p.phone.trim()).length === 0 ? <div className="panel p-6 text-center"><Users size={28} className="mx-auto text-slate-400"/><div className="font-bold mt-3">Belum ada kontak</div><p className="text-sm text-slate-500 mt-1">Nomor HP penerima akan muncul di sini setelah dicatat pada paket.</p></div> : packages.filter(p => p.phone.trim()).map(item => <article key={item.id} className="panel p-4">
            <div className="font-bold">{item.recipient}</div><div className="text-sm text-slate-500 mt-1">{item.phone}</div><div className="text-xs text-slate-400 mt-1">{[item.hamlet,item.village].filter(Boolean).join(', ')}</div>
            <div className="grid grid-cols-2 gap-2 mt-3"><a href={whatsappUrl(item.phone)} target="_blank" rel="noreferrer" className="min-h-10 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center gap-2"><MessageCircle size={15}/> WhatsApp</a><a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`} className="min-h-10 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><Phone size={15}/> Telepon</a></div>
          </article>)}
        </section>}
        {activeTab === 'more' && <>
          <section className="more-hero mt-4 rounded-3xl p-5 text-white overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-2xl font-black tracking-widest">G</div>
              <div><div className="text-2xl font-black tracking-[.14em]">GESIT</div><div className="text-[10px] tracking-[.18em] text-slate-300 font-semibold">GAYA ELIT, KERJA SULIT</div><div className="text-xs text-slate-300 mt-1">Versi aplikasi 1.0</div></div>
            </div>
            <p className="text-sm text-slate-200 mt-4 leading-relaxed">Kerjanya Gesit, Hidup Nggak Makin Sulit.</p>
          </section>
          <section className="panel mt-3 p-4">
            <div className="font-bold flex items-center gap-2"><MoreHorizontal size={18}/> Preferensi aplikasi</div>
            <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="more-action w-full mt-3"><span className="more-action-icon">{theme === 'light' ? <Moon size={18}/> : <Sun size={18}/>}</span><span className="flex-1 text-left"><span className="block text-sm font-bold">Tampilan {theme === 'light' ? 'terang' : 'gelap'}</span><span className="block text-xs text-slate-500 mt-0.5">Ganti tema sesuai kondisi kerja</span></span><span className="text-xs font-bold text-blue-600">{theme === 'light' ? 'Gelap' : 'Terang'}</span></button>
          </section>
          <section className="panel mt-3 p-4">
            <div className="font-bold flex items-center gap-2"><Archive size={18} className="text-blue-600"/> Backup & pemulihan data</div>
            <p className="text-xs text-slate-500 mt-1">Pindahkan data ke perangkat lain atau pulihkan cadangan yang pernah dibuat.</p>
            <button onClick={() => void downloadBackup()} disabled={busy} className="more-action w-full mt-3"><span className="more-action-icon"><ArrowDownToLine size={18}/></span><span className="flex-1 text-left"><span className="block text-sm font-bold">Buat backup</span><span className="block text-xs text-slate-500 mt-0.5">Simpan paket, riwayat, foto, dan titik GPS</span></span></button>
            <div className="mt-3 rounded-2xl bg-slate-50 dark:bg-slate-900/40 p-3">
              <label className="block text-xs font-semibold text-slate-600">Mode pemulihan
                <select value={restoreMode} onChange={e => setRestoreMode(e.target.value as RestoreMode)} disabled={busy} className="field mt-1.5">
                  <option value="merge">Gabungkan data (Merge)</option><option value="replace">Ganti seluruh data (Replace)</option>
                </select>
              </label>
              <p className="text-[11px] text-amber-700 mt-2">{restoreMode === 'replace' ? 'Seluruh data lokal akan diganti setelah konfirmasi.' : 'Data dengan ID sama diperbarui; data lokal lain tetap dipertahankan.'}</p>
              <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-muted w-full mt-3 min-h-11 flex items-center justify-center gap-2"><ArrowUpFromLine size={17}/> {busy ? 'Memproses...' : 'Pilih file & pulihkan backup'}</button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => void restoreBackup(e.target.files?.[0])}/>
            </div>
            <p className="text-[11px] text-slate-400 mt-3">Data saat ini hanya tersimpan di browser/perangkat ini, belum tersinkron ke cloud.</p>
          </section>
          <section className="panel mt-3 p-4">
            <div className="font-bold flex items-center gap-2"><Layers size={18}/> Informasi GESIT</div>
            {[
              {id:'identity',title:'Tentang aplikasi',icon:'info'},
              {id:'creator',title:'Pembuat aplikasi',icon:'user'},
              {id:'features',title:'Fitur dan batasan',icon:'layers'},
              {id:'privacy',title:'Privasi dan penyimpanan',icon:'shield'}
            ].map(item => <div key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-700">
              <button type="button" onClick={() => setAboutSection(aboutSection === item.id ? null : item.id)} aria-expanded={aboutSection === item.id} className="w-full min-h-12 flex items-center justify-between gap-3 text-left">
                <span className="text-sm font-semibold">{item.title}</span><span className="text-slate-400 text-lg">{aboutSection === item.id ? '−' : '+'}</span>
              </button>
              {aboutSection === item.id && <div className="pb-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.id === 'identity' && <p>GESIT adalah aplikasi pendamping kerja kurir untuk mencatat paket, mengelola status pengantaran, menyimpan titik lokasi, dan membuat cadangan data. Nama GESIT merupakan singkatan dari “Gaya Elit, Kerja Sulit”.</p>}
                {item.id === 'creator' && <div><p className="font-bold text-sm text-slate-800 dark:text-slate-100">Cak Noer D.</p><p>Pengembang dan perancang GESIT.</p><p className="mt-1">Pamekasan, Madura, Jawa Timur.</p><p className="mt-2">Dibangun dari kebutuhan lapangan kurir, dengan tujuan membuat pekerjaan harian lebih tertata dan data penerima lebih mudah dikelola.</p></div>}
                {item.id === 'features' && <ul className="list-disc pl-4 space-y-1"><li>Pencatatan paket, pencarian, filter, dan status pengiriman.</li><li>Scan barcode/QR dan OCR label sebagai bantuan input. Hasil OCR wajib diperiksa manual.</li><li>Penyimpanan GPS, tautan navigasi Google Maps, kontak WhatsApp/telepon.</li><li>Backup dan pemulihan data lokal.</li><li>Peta interaktif, optimasi rute otomatis, akun, dan sinkronisasi cloud belum tersedia.</li></ul>}
                {item.id === 'privacy' && <p>Data paket, nomor telepon, alamat, foto, dan koordinat disimpan di penyimpanan lokal browser pada perangkat ini. Data tidak dikirim ke server GESIT dan belum tersinkron otomatis. Siapa pun yang memiliki akses ke perangkat/browser dapat berpotensi melihat data tersebut. Buat backup dan jaga keamanan perangkat.</p>}
              </div>}
            </div>)}
            <div className="pt-3 mt-2 text-center text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-700">GESIT PWA v1.0 · Kerjanya Gesit, Hidup Nggak Makin Sulit.</div>
          </section>
        </>}
      </main>


      <nav aria-label="Navigasi utama" className="gesit-bottom-nav fixed z-40 bottom-0 left-0 right-0 px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <div className="gesit-nav-inner max-w-xl mx-auto grid grid-cols-5 items-center gap-1 rounded-[22px] p-1.5">
          {([
            { id: 'home', label: 'Beranda', icon: House },
            { id: 'map', label: 'Peta', icon: MapIcon },
            { id: 'packages', label: 'Paket', icon: Package },
            { id: 'contacts', label: 'Kontak', icon: Users },
            { id: 'more', label: 'Lainnya', icon: MoreHorizontal }
          ] as const).map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setActiveTab(id)} aria-current={activeTab === id ? 'page' : undefined} className={`gesit-nav-item min-w-0 min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 ${activeTab === id ? 'is-active' : ''}`}>
              <Icon size={20} strokeWidth={activeTab === id ? 2.5 : 1.9}/>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
      {showForm && <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowForm(false)}>
        <div role="dialog" aria-modal="true" aria-labelledby="form-title" className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 max-h-[94dvh] overflow-y-auto overscroll-contain pb-[max(16px,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div><h2 id="form-title" className="text-lg font-extrabold">Tambah paket</h2><p className="text-xs text-slate-500">Isi data penerima dan foto rumah.</p></div>
            <button onClick={() => setShowForm(false)} className="p-2 rounded-full bg-slate-100 shrink-0" aria-label="Tutup"><X size={18}/></button>
          </div>
          <form onSubmit={addPackage} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setScanOpen(true)} className="min-h-11 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><Camera size={16}/> Scan barcode / QR</button>
              <input ref={ocrRef} type="file" accept="image/*" capture="environment" onChange={e => void scanLabel(e)} className="hidden"/>
              <button type="button" disabled={ocrBusy} onClick={() => ocrRef.current?.click()} className="min-h-11 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 text-xs font-bold flex items-center justify-center gap-2"><ImagePlus size={16}/> {ocrBusy ? 'Membaca label...' : 'Scan teks label'}</button>
            </div>
            <p className="text-[11px] text-slate-400">Barcode mengisi nomor resi. OCR mencoba membaca nama, nomor HP, alamat, desa, dan dusun. Hasil tetap perlu diperiksa.</p>
            <label className="block text-sm font-semibold">Nomor resi<input value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} className="field mt-1.5" placeholder="Nomor resi / barcode"/></label>
            {ocrText && <details className="rounded-xl bg-slate-50 p-3"><summary className="text-xs font-semibold cursor-pointer">Lihat teks OCR mentah</summary><pre className="text-xs whitespace-pre-wrap mt-2">{ocrText}</pre></details>}
            <label className="block text-sm font-semibold">Nama penerima <span className="text-rose-500">*</span><input autoFocus required value={recipient} onChange={e => setRecipient(e.target.value)} className="field mt-1.5" placeholder="Nama penerima"/></label>
            <label className="block text-sm font-semibold">Nomor HP<input value={phone} onChange={e => setPhone(e.target.value)} className="field mt-1.5" inputMode="tel" placeholder="08xxxxxxxxxx"/></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="block text-sm font-semibold">Desa<input value={village} onChange={e => setVillage(e.target.value)} className="field mt-1.5" placeholder="Nama desa"/></label><label className="block text-sm font-semibold">Dusun<input value={hamlet} onChange={e => setHamlet(e.target.value)} className="field mt-1.5" placeholder="Nama dusun"/></label></div>
            <label className="block text-sm font-semibold">Alamat / patokan <span className="text-rose-500">*</span><textarea required rows={3} value={address} onChange={e => setAddress(e.target.value)} className="field mt-1.5 resize-y" placeholder="Nama jalan, nomor rumah, patokan..."/></label>
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><MapPin size={17} className="text-blue-600"/> Titik lokasi rumah <span className="text-xs font-normal text-slate-400">(opsional)</span></div>
              <p className="text-xs text-slate-500 mt-1">Rekam GPS saat berada di depan rumah penerima. Pastikan izin lokasi Chrome aktif.</p>
              {typeof latitude === 'number' && typeof longitude === 'number' ? (
                <div className="mt-2">
                  <div className="text-xs font-semibold text-emerald-700">Titik berhasil direkam</div>
                  <div className="text-[11px] text-slate-600 mt-1 break-all">{latitude.toFixed(6)}, {longitude.toFixed(6)}</div>
                  <button type="button" onClick={() => { setLatitude(undefined); setLongitude(undefined); }} className="text-xs text-rose-600 font-semibold mt-2">Hapus titik</button>
                </div>
              ) : (
                <button type="button" onClick={() => void captureLocation()} disabled={locationBusy} className="mt-3 w-full min-h-11 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2"><MapPin size={16}/> {locationBusy ? 'Mencari lokasi GPS...' : 'Ambil titik lokasi saya'}</button>
              )}
            </div>
            <label className="block text-sm font-semibold">Catatan<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="field mt-1.5 resize-y" placeholder="Patokan tambahan / instruksi..."/></label>
            <div>
              <div className="text-sm font-semibold mb-1.5">Foto rumah <span className="text-xs font-normal text-slate-400">(opsional)</span></div>
              <input ref={photoRef} type="file" accept="image/*" capture="environment" onChange={e => void choosePhoto(e)} className="hidden"/>
              {photo ? <div className="relative">
                <img src={photo} alt="Pratinjau foto rumah" className="house-preview"/>
                <button type="button" onClick={() => setPhoto('')} className="absolute top-2 right-2 bg-black/70 text-white rounded-full p-2" aria-label="Hapus foto"><X size={16}/></button>
              </div> : <button type="button" disabled={photoBusy} onClick={() => photoRef.current?.click()} className="photo-picker"><span className="rounded-xl bg-blue-50 text-blue-600 p-3"><Camera size={22}/></span><span className="text-left"><span className="block font-bold text-sm">{photoBusy ? 'Memproses foto...' : 'Ambil foto rumah'}</span><span className="block text-xs text-slate-500 mt-0.5">Kamera belakang atau pilih dari galeri</span></span><ImagePlus className="ml-auto text-slate-400" size={20}/></button>}
              <p className="text-[11px] text-slate-400 mt-1.5">Foto otomatis diperkecil agar hemat ruang. Maksimal 15 MB sebelum kompresi.</p>
            </div>
            <button type="submit" disabled={photoBusy} className="btn-primary w-full min-h-12 flex items-center justify-center gap-2"><Plus size={18}/> Simpan paket</button>
          </form>
        </div>
      </div>}
      {scanOpen && <div className="fixed inset-0 z-[60] bg-slate-950/90 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md flex items-center justify-between text-white mb-4"><div className="font-bold">Scan barcode / QR</div><button onClick={() => setScanOpen(false)} aria-label="Tutup pemindai" className="p-2 rounded-full bg-white/10"><X/></button></div>
        <div className="w-full max-w-md aspect-[4/5] rounded-2xl overflow-hidden bg-black relative"><video ref={videoRef} muted playsInline className="w-full h-full object-cover"/><div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-28 border-2 border-emerald-400 rounded-xl shadow-[0_0_0_999px_rgba(0,0,0,.25)]"/></div>
        <p className="text-sm text-white text-center mt-4">{scanStatus}</p>
      </div>}
    </div>
  );
}

export default App;
, 'i');
          for (let i = 0; i < lines.length; i++) {
            const match = lines[i].match(pattern);
            if (!match) continue;
            const sameLine = (match[1] || '').trim();
            if (sameLine.length > 1) return sameLine;
            const next = lines[i + 1] || '';
            if (next && !/^(?:no\\.?\\s*(?:hp|telp|resi)|telp|telepon|alamat|address|desa|kelurahan|dusun|kecamatan|kota|kode pos)\\b/i.test(next)) return next;
          }
          return '';
        };
        const name = labelValue(['nama penerima', 'penerima', 'consignee', 'receiver', 'kepada']);
        const phoneValue = phoneMatch?.[0].replace(/[\\s.-]/g, '');
        const addressValue = labelValue(['alamat lengkap', 'alamat', 'address', 'tujuan']);
        const villageValue = labelValue(['desa', 'kelurahan']);
        const hamletValue = labelValue(['dusun', 'kampung']);
        const fallbackName = lines.find(line => /^(?:yth\\.?|kepada)\\s+/i.test(line))?.replace(/^(?:yth\\.?|kepada)\\s+/i, '').trim();
        const fallbackAddress = lines.find(line => /(?:jl\\.?|jalan|gang|gg\\.?|dusun|desa|rt\\s*[/.-]?\\s*rw)/i.test(line) && line.length > 12);
        if (name || fallbackName) setRecipient((name || fallbackName || '').replace(/^(?:nama\\s*)/i, '').trim());
        if (phoneValue) setPhone(phoneValue);
        if (trackingMatch) setTrackingNumber(trackingMatch[0]);
        if (addressValue) setAddress(addressValue);
        else if (fallbackAddress) setAddress(fallbackAddress);
        if (villageValue) setVillage(villageValue);
        if (hamletValue) setHamlet(hamletValue);
        setNotice(name || phoneValue || addressValue ? 'OCR selesai. Kolom yang terbaca sudah diisi. Periksa kembali sebelum menyimpan.' : 'Teks terbaca, tetapi data penerima belum berhasil dikenali. Lihat teks OCR mentah dan isi kolom secara manual.');
      } finally { await worker.terminate(); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal membaca label.'); }
    finally { setOcrBusy(false); e.target.value = ''; window.setTimeout(() => setNotice(''), 5000); }
  }

  async function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Ukuran foto maksimal 15 MB sebelum dikompres.');
      setPhoto(await compressPhoto(file));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal membaca foto.');
      window.setTimeout(() => setNotice(''), 3500);
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  }

  function getCurrentLocation(): Promise<{ latitude: number; longitude: number }> {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('GPS tidak tersedia di browser ini.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        position => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }),
        error => {
          const message = error.code === error.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk Chrome.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Lokasi belum bisa dideteksi. Pastikan GPS aktif.'
              : 'GPS terlalu lama merespons. Coba lagi di area terbuka.';
          reject(new Error(message));
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
      );
    });
  }

  async function captureLocation() {
    setLocationBusy(true);
    try {
      const point = await getCurrentLocation();
      setLatitude(point.latitude);
      setLongitude(point.longitude);
      setNotice('Titik lokasi berhasil direkam.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal mengambil lokasi.');
    } finally {
      setLocationBusy(false);
      window.setTimeout(() => setNotice(''), 4000);
    }
  }

  async function savePackageLocation(item: DeliveryPackage) {
    setLocationBusy(true);
    try {
      const point = await getCurrentLocation();
      await db.packages.update(item.id, { ...point, updatedAt: new Date().toISOString() });
      await refresh();
      setNotice('Titik lokasi ' + item.recipient + ' berhasil disimpan.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal menyimpan lokasi.');
    } finally {
      setLocationBusy(false);
      window.setTimeout(() => setNotice(''), 4000);
    }
  }

  function openMaps(item: DeliveryPackage) {
    if (typeof item.latitude !== 'number' || typeof item.longitude !== 'number') return;
    const destination = item.latitude + ',' + item.longitude;
    window.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination), '_blank', 'noopener,noreferrer');
  }

  async function addPackage(e: FormEvent) {
    e.preventDefault();
    if (!recipient.trim() || !address.trim()) return;
    const now = new Date().toISOString();
    const item: DeliveryPackage = {
      id: newId(), recipient: recipient.trim(), phone: phone.trim(), trackingNumber: trackingNumber.trim(), address: address.trim(),
      village: village.trim(), hamlet: hamlet.trim(), notes: notes.trim(), photoDataUrl: photo || undefined, latitude, longitude, status: 'pending',
      createdAt: now, updatedAt: now, deliveredAt: null
    };
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.add(item);
      await db.deliveryHistory.add({ id: newId(), packageId: item.id, status: 'pending', changedAt: now });
    });
    setRecipient(''); setPhone(''); setTrackingNumber(''); setOcrText(''); setAddress(''); setVillage(''); setHamlet(''); setNotes(''); setPhoto(''); setLatitude(undefined); setLongitude(undefined); setShowForm(false);
    await refresh();
    setNotice('Paket berhasil ditambahkan.');
    window.setTimeout(() => setNotice(''), 2500);
  }

  async function updateStatus(item: DeliveryPackage, status: PackageStatus) {
    const now = new Date().toISOString();
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.update(item.id, { status, updatedAt: now, deliveredAt: status === 'pending' ? null : now });
      await db.deliveryHistory.add({ id: newId(), packageId: item.id, status, changedAt: now });
    });
    await refresh();
  }

  async function removePackage(item: DeliveryPackage) {
    if (!window.confirm(`Hapus paket atas nama ${item.recipient}?`)) return;
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.delete(item.id);
      await db.deliveryHistory.where('packageId').equals(item.id).delete();
    });
    await refresh();
  }

  async function downloadBackup() {
    setBusy(true);
    try {
      const backup = await exportDatabase();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `GESIT-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); URL.revokeObjectURL(url);
      setNotice('Backup berhasil dibuat, termasuk foto dan titik koordinat.');
    } catch { setNotice('Gagal membuat backup.'); }
    finally { setBusy(false); window.setTimeout(() => setNotice(''), 3000); }
  }

  async function restoreBackup(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('File backup maksimal 100 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      const summary = inspectBackup(parsed);
      const action = restoreMode === 'replace' ? 'MENGGANTI seluruh data lokal' : 'MENGGABUNGKAN data dengan data lokal';
      if (!window.confirm(`Backup valid.\n\nPaket: ${summary.packages}\nRiwayat: ${summary.deliveryHistory}\nPengaturan: ${summary.settings}\n\nMode: ${action}.\n\nLanjutkan?`)) return;
      const imported = await importDatabase(parsed, restoreMode);
      await refresh();
      setNotice(`Pemulihan selesai: ${imported.packages} paket, ${imported.deliveryHistory} riwayat, dan ${imported.settings} pengaturan.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal membaca file backup.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
      window.setTimeout(() => setNotice(''), 6000);
    }
  }

    const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  return (
    <div className="app-shell min-h-screen min-w-0 overflow-x-hidden bg-[#f4f6fa]">
      <header className="bg-[#101827] text-white px-4 sm:px-5 pt-6 sm:pt-7 pb-7 sm:pb-8 rounded-b-[24px] sm:rounded-b-[28px]">
        <div className="max-w-2xl mx-auto min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[27px] font-black tracking-[.12em] leading-none">GESIT</div>
              <div className="text-[11px] font-semibold tracking-[.18em] text-slate-300 mt-2">GAYA ELIT, KERJA SULIT</div>
              <div className="text-xs text-slate-400 mt-1">Kerjanya Gesit, Hidup Nggak Makin Sulit.</div>
            </div>
            <div className="flex items-center gap-2 shrink-0"><button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Aktifkan mode malam' : 'Aktifkan mode siang'} className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">{theme === 'light' ? <Moon size={19}/> : <Sun size={19}/>}</button><div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"><Truck size={23}/></div></div>
          </div>
          <div className="mt-5 text-xs sm:text-sm text-slate-300 capitalize">{today} <span className="text-slate-500">· Data tersimpan di perangkat ini</span></div>
          <h1 className="text-xl font-bold mt-2">Siap mengantar paket?</h1>
          <p className="text-sm text-slate-400 mt-1">Catat, antar, tandai selesai. Tidak perlu internet.</p>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Total paket</div><div className="text-2xl font-bold mt-1">{counts.all}</div></div>
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Berhasil</div><div className="text-2xl font-bold mt-1 text-emerald-300">{counts.success}</div></div>
            <div className="rounded-xl sm:rounded-2xl bg-white/10 p-3 min-w-0"><div className="text-[11px] sm:text-xs text-slate-300">Tersisa</div><div className="text-2xl font-bold mt-1 text-amber-300">{counts.pending}</div></div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto w-full min-w-0 px-3 sm:px-4 pb-28 safe-bottom">
        {notice && <div role="status" className="mt-4 panel px-3 sm:px-4 py-3 text-sm flex gap-2 items-start"><CheckCircle2 size={18} className="text-emerald-600 shrink-0"/><span className="break-words">{notice}</span></div>}

        {activeTab === 'home' && <>
          <section className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2 sm:gap-3 mt-4">
            <button onClick={() => setShowForm(true)} className="btn-primary flex items-center justify-center gap-2 min-h-12"><Plus size={19}/> Tambah paket</button>
            <button onClick={() => void downloadBackup()} disabled={busy} className="btn-muted flex items-center justify-center gap-2 min-h-12"><ArrowDownToLine size={18}/> Backup data</button>
          </section>
          <section className="panel mt-4 p-3 sm:p-4">
            <div className="flex items-center gap-2 font-bold"><ClipboardList size={18} className="text-blue-600"/> Ringkasan pengiriman</div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mt-3 text-center">
              {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => (
                <button key={key} onClick={() => { setFilter(key); setActiveTab('packages'); }} className={`min-w-0 rounded-xl py-3 px-1 ${filter === key ? 'bg-blue-50 ring-1 ring-blue-200' : 'bg-slate-50'}`}>
                  <div className="text-xl font-extrabold">{counts[key]}</div>
                  <div className="text-[9px] sm:text-[10px] leading-tight text-slate-500 mt-1">{key === 'all' ? 'Semua' : statusText[key]}</div>
                </button>
              ))}
            </div>
          </section>
          <section className="panel mt-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <div><div className="font-bold">Pekerjaan hari ini</div><p className="text-xs text-slate-500 mt-1">Pantau paket dan lanjutkan pengantaran.</p></div>
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center"><Truck size={22}/></div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button onClick={() => setActiveTab('packages')} className="btn-muted min-h-10 text-xs">Lihat daftar paket</button>
              <button onClick={() => setActiveTab('map')} className="btn-muted min-h-10 text-xs">Buka titik lokasi</button>
            </div>
          </section>
        </>}
        {activeTab === 'packages' && <>
        <section className="mt-5 sm:mt-6 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-lg">Daftar paket</h2>
            <span className="text-xs text-slate-500 shrink-0">{visible.length} paket</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3"><label className="text-xs font-semibold text-slate-500 flex items-center gap-1"><Layers size={14}/> Kelompokkan:</label><select value={groupBy} onChange={e => setGroupBy(e.target.value as 'village' | 'hamlet')} className="field !w-auto !py-2 text-xs"><option value="village">Per desa</option><option value="hamlet">Per dusun</option></select></div>
          <div className="relative mb-3">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input className="field pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama, nomor, atau alamat..."/>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1">
            {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => <button key={key} onClick={() => setFilter(key)} className={`shrink-0 min-h-10 rounded-full px-3 py-2 text-xs font-semibold ${filter === key ? 'bg-[#101827] text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>{key === 'all' ? 'Semua' : statusText[key]}</button>)}
          </div>

          {visible.length === 0 ? (
            <div className="panel py-10 px-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center"><Package className="text-slate-400"/></div>
              <div className="font-bold mt-3">{packages.length === 0 ? 'Belum ada paket' : 'Paket tidak ditemukan'}</div>
              <p className="text-sm text-slate-500 mt-1">{packages.length === 0 ? 'Tambahkan paket pertama untuk memulai.' : 'Coba kata kunci atau filter lain.'}</p>
              {packages.length === 0 && <button onClick={() => setShowForm(true)} className="btn-primary mt-4">Tambah paket pertama</button>}
            </div>
          ) : <div className="space-y-4">
            {groupedVisible.map(([groupName, groupItems]) => <section key={groupName} className="space-y-3"><div className="flex items-center justify-between px-1"><h3 className="font-bold text-sm text-slate-700">{groupName}</h3><span className="text-[11px] text-slate-400">{groupItems.length} paket</span></div>{groupItems.map(item => <article key={item.id} className="panel p-3 sm:p-4 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[15px] break-words">{item.recipient}</div>
                  {item.trackingNumber && <div className="text-xs text-slate-500 mt-1">Resi: <span className="font-semibold">{item.trackingNumber}</span></div>}{item.phone && <div className="flex flex-wrap items-center gap-2 mt-1"><span className="text-xs text-slate-500">{item.phone}</span><a href={whatsappUrl(item.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 px-2 py-1 text-[11px] font-bold"><MessageCircle size={13}/> WhatsApp</a><a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 text-blue-700 px-2 py-1 text-[11px] font-bold"><Phone size={13}/> Telepon</a></div>}
                </div>
                <span className={`shrink-0 text-[10px] font-bold px-2 py-1.5 rounded-full whitespace-nowrap ${statusStyle[item.status]}`}>{statusText[item.status]}</span>
              </div>
              {(item.village || item.hamlet) && <div className="text-xs text-slate-500 mt-2">{[item.hamlet, item.village].filter(Boolean).join(', ')}</div>}
              <div className="flex gap-2 mt-3 text-sm text-slate-600 min-w-0"><MapPin size={17} className="shrink-0 text-slate-400 mt-0.5"/><span className="whitespace-pre-wrap break-words min-w-0">{item.address}</span></div>
              {item.photoDataUrl && <div className="mt-3"><img src={item.photoDataUrl} alt={`Foto rumah penerima ${item.recipient}`} loading="lazy" className="house-photo" /></div>}
              {item.notes && <p className="text-xs text-slate-500 mt-2 bg-slate-50 rounded-lg p-2 break-words">{item.notes}</p>}
              {typeof item.latitude === 'number' && typeof item.longitude === 'number' ? (
                <div className="mt-3 rounded-xl bg-blue-50 border border-blue-100 p-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-800"><MapPin size={15}/> Titik lokasi tersimpan</div>
                  <div className="text-[11px] text-blue-700 mt-1 break-all">{item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}</div>
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => openMaps(item)} className="flex-1 min-h-10 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"><MapPin size={14}/> Navigasi Google Maps</button>
                    <button onClick={() => void savePackageLocation(item)} disabled={locationBusy} className="btn-muted min-h-10 text-xs">Perbarui titik</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => void savePackageLocation(item)} disabled={locationBusy} className="mt-3 w-full min-h-10 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><MapPin size={15}/> {locationBusy ? 'Mencari GPS...' : 'Simpan titik lokasi rumah'}</button>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                {item.status !== 'success' && <button onClick={() => void updateStatus(item, 'success')} className="flex-1 min-w-[100px] min-h-10 bg-emerald-50 text-emerald-700 rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5"><Check size={15}/> Berhasil</button>}
                {item.status !== 'failed' && <button onClick={() => void updateStatus(item, 'failed')} className="flex-1 min-w-[100px] min-h-10 bg-rose-50 text-rose-700 rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5"><AlertCircle size={15}/> Gagal</button>}
                {item.status !== 'pending' && <button onClick={() => void updateStatus(item, 'pending')} className="btn-muted min-h-10 text-xs">Reset</button>}
                <button onClick={() => void removePackage(item)} aria-label="Hapus paket" className="min-w-10 min-h-10 flex items-center justify-center text-slate-400 hover:text-rose-600"><Trash2 size={16}/></button>
              </div>
              {item.deliveredAt && <div className="text-[10px] text-slate-400 mt-2 flex items-center gap-1"><Clock3 size={12}/> Diperbarui {new Date(item.deliveredAt).toLocaleString('id-ID')}</div>}
            </article>)}</section>)}
          </div>}
        </section>

        </>}
        {activeTab === 'map' && <section className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-extrabold">Peta pengantaran</h2><p className="text-xs text-slate-500 mt-1">Titik GPS yang sudah disimpan pada paket.</p></div><span className="text-xs font-semibold text-blue-700 bg-blue-50 rounded-full px-3 py-1">{packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').length} titik</span></div>
          {packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').length === 0 ? <div className="panel p-6 text-center"><MapPin size={28} className="mx-auto text-slate-400"/><div className="font-bold mt-3">Belum ada titik lokasi</div><p className="text-sm text-slate-500 mt-1">Simpan koordinat GPS dari detail paket. Setelah itu, lokasi bisa dibuka di Google Maps.</p><button onClick={() => setActiveTab('packages')} className="btn-primary mt-4">Buka daftar paket</button></div> : packages.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').map(item => <article key={item.id} className="panel p-4">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="font-bold break-words">{item.recipient}</div><div className="text-xs text-slate-500 mt-1">{[item.hamlet,item.village].filter(Boolean).join(', ') || 'Wilayah belum diisi'}</div><p className="text-xs text-slate-600 mt-2 break-words">{item.address}</p><div className="text-[11px] text-slate-400 mt-2">{item.latitude?.toFixed(6)}, {item.longitude?.toFixed(6)}</div></div><span className={`text-[10px] font-bold px-2 py-1 rounded-full ${statusStyle[item.status]}`}>{statusText[item.status]}</span></div>
            <button onClick={() => openMaps(item)} className="btn-primary w-full min-h-11 mt-3 flex items-center justify-center gap-2"><Navigation size={16}/> Navigasi Google Maps</button>
          </article>)}
        </section>}
        {activeTab === 'contacts' && <section className="mt-4 space-y-3">
          <div><h2 className="text-lg font-extrabold">Kontak penerima</h2><p className="text-xs text-slate-500 mt-1">Kontak disusun otomatis dari data paket yang memiliki nomor HP.</p></div>
          {packages.filter(p => p.phone.trim()).length === 0 ? <div className="panel p-6 text-center"><Users size={28} className="mx-auto text-slate-400"/><div className="font-bold mt-3">Belum ada kontak</div><p className="text-sm text-slate-500 mt-1">Nomor HP penerima akan muncul di sini setelah dicatat pada paket.</p></div> : packages.filter(p => p.phone.trim()).map(item => <article key={item.id} className="panel p-4">
            <div className="font-bold">{item.recipient}</div><div className="text-sm text-slate-500 mt-1">{item.phone}</div><div className="text-xs text-slate-400 mt-1">{[item.hamlet,item.village].filter(Boolean).join(', ')}</div>
            <div className="grid grid-cols-2 gap-2 mt-3"><a href={whatsappUrl(item.phone)} target="_blank" rel="noreferrer" className="min-h-10 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center gap-2"><MessageCircle size={15}/> WhatsApp</a><a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`} className="min-h-10 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><Phone size={15}/> Telepon</a></div>
          </article>)}
        </section>}
        {activeTab === 'more' && <>
          <section className="panel mt-4 p-4">
            <div className="font-bold flex items-center gap-2"><MoreHorizontal size={18}/> Pengaturan tampilan</div>
            <p className="text-xs text-slate-500 mt-1">Pilih tema yang nyaman untuk kondisi kerja.</p>
            <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="btn-muted w-full min-h-11 mt-3 flex items-center justify-center gap-2">{theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>} Aktifkan mode {theme === 'light' ? 'gelap' : 'terang'}</button>
          </section>
        <section className="panel mt-5 sm:mt-6 p-3 sm:p-4">
          <div className="flex items-center gap-2 font-bold"><Archive size={18} className="text-blue-600"/> Pindahkan / pulihkan data</div>
          <p className="text-xs text-slate-500 mt-1">File divalidasi sebelum database diubah. Foto rumah dan koordinat ikut dipulihkan jika tersedia.</p>
          <label className="block text-xs font-semibold text-slate-600 mt-3">Metode pemulihan
            <select value={restoreMode} onChange={e => setRestoreMode(e.target.value as RestoreMode)} disabled={busy} className="field mt-1.5">
              <option value="merge">Gabungkan (Merge) · data lokal lain tetap ada</option>
              <option value="replace">Ganti seluruh data (Replace)</option>
            </select>
          </label>
          <p className="text-[11px] text-amber-700 mt-2">{restoreMode === 'replace' ? 'Peringatan: seluruh paket, riwayat, dan pengaturan lokal akan diganti setelah konfirmasi.' : 'Data dengan ID sama akan diperbarui; data lokal lain tetap dipertahankan.'}</p>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-muted w-full mt-3 min-h-11 flex items-center justify-center gap-2"><ArrowUpFromLine size={17}/> {busy ? 'Memproses...' : 'Validasi & pulihkan backup'}</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => void restoreBackup(e.target.files?.[0])}/>
          <p className="text-[11px] text-slate-400 mt-3">Data tersimpan di browser/perangkat ini. Buat backup rutin agar foto dan data paket tidak hilang.</p>
        </section>
          <section className="panel mt-4 p-4">
            <div className="font-bold">Tentang GESIT</div><div className="text-sm text-slate-600 mt-2">GESIT PWA v1.0</div><p className="text-xs text-slate-500 mt-1">Gaya Elit, Kerja Sulit. Kerjanya Gesit, Hidup Nggak Makin Sulit.</p>
          </section>
        </>}
        <footer className="text-center text-[11px] text-slate-400 mt-7 pb-4">GESIT PWA v1.0 · Kerjanya Gesit, Hidup Nggak Makin Sulit.</footer>
      </main>


      <nav aria-label="Navigasi utama" className="gesit-bottom-nav fixed z-40 bottom-0 left-0 right-0 px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <div className="gesit-nav-inner max-w-xl mx-auto grid grid-cols-5 items-center gap-1 rounded-[22px] p-1.5">
          {([
            { id: 'home', label: 'Beranda', icon: House },
            { id: 'map', label: 'Peta', icon: MapIcon },
            { id: 'packages', label: 'Paket', icon: Package },
            { id: 'contacts', label: 'Kontak', icon: Users },
            { id: 'more', label: 'Lainnya', icon: MoreHorizontal }
          ] as const).map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setActiveTab(id)} aria-current={activeTab === id ? 'page' : undefined} className={`gesit-nav-item min-w-0 min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 ${activeTab === id ? 'is-active' : ''}`}>
              <Icon size={20} strokeWidth={activeTab === id ? 2.5 : 1.9}/>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
      {showForm && <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowForm(false)}>
        <div role="dialog" aria-modal="true" aria-labelledby="form-title" className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 max-h-[94dvh] overflow-y-auto overscroll-contain pb-[max(16px,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div><h2 id="form-title" className="text-lg font-extrabold">Tambah paket</h2><p className="text-xs text-slate-500">Isi data penerima dan foto rumah.</p></div>
            <button onClick={() => setShowForm(false)} className="p-2 rounded-full bg-slate-100 shrink-0" aria-label="Tutup"><X size={18}/></button>
          </div>
          <form onSubmit={addPackage} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setScanOpen(true)} className="min-h-11 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-2"><Camera size={16}/> Scan barcode / QR</button>
              <input ref={ocrRef} type="file" accept="image/*" capture="environment" onChange={e => void scanLabel(e)} className="hidden"/>
              <button type="button" disabled={ocrBusy} onClick={() => ocrRef.current?.click()} className="min-h-11 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 text-xs font-bold flex items-center justify-center gap-2"><ImagePlus size={16}/> {ocrBusy ? 'Membaca label...' : 'Scan teks label'}</button>
            </div>
            <p className="text-[11px] text-slate-400">Barcode mengisi nomor resi. OCR mencoba membaca nama, nomor HP, alamat, desa, dan dusun. Hasil tetap perlu diperiksa.</p>
            <label className="block text-sm font-semibold">Nomor resi<input value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} className="field mt-1.5" placeholder="Nomor resi / barcode"/></label>
            {ocrText && <details className="rounded-xl bg-slate-50 p-3"><summary className="text-xs font-semibold cursor-pointer">Lihat teks OCR mentah</summary><pre className="text-xs whitespace-pre-wrap mt-2">{ocrText}</pre></details>}
            <label className="block text-sm font-semibold">Nama penerima <span className="text-rose-500">*</span><input autoFocus required value={recipient} onChange={e => setRecipient(e.target.value)} className="field mt-1.5" placeholder="Nama penerima"/></label>
            <label className="block text-sm font-semibold">Nomor HP<input value={phone} onChange={e => setPhone(e.target.value)} className="field mt-1.5" inputMode="tel" placeholder="08xxxxxxxxxx"/></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="block text-sm font-semibold">Desa<input value={village} onChange={e => setVillage(e.target.value)} className="field mt-1.5" placeholder="Nama desa"/></label><label className="block text-sm font-semibold">Dusun<input value={hamlet} onChange={e => setHamlet(e.target.value)} className="field mt-1.5" placeholder="Nama dusun"/></label></div>
            <label className="block text-sm font-semibold">Alamat / patokan <span className="text-rose-500">*</span><textarea required rows={3} value={address} onChange={e => setAddress(e.target.value)} className="field mt-1.5 resize-y" placeholder="Nama jalan, nomor rumah, patokan..."/></label>
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><MapPin size={17} className="text-blue-600"/> Titik lokasi rumah <span className="text-xs font-normal text-slate-400">(opsional)</span></div>
              <p className="text-xs text-slate-500 mt-1">Rekam GPS saat berada di depan rumah penerima. Pastikan izin lokasi Chrome aktif.</p>
              {typeof latitude === 'number' && typeof longitude === 'number' ? (
                <div className="mt-2">
                  <div className="text-xs font-semibold text-emerald-700">Titik berhasil direkam</div>
                  <div className="text-[11px] text-slate-600 mt-1 break-all">{latitude.toFixed(6)}, {longitude.toFixed(6)}</div>
                  <button type="button" onClick={() => { setLatitude(undefined); setLongitude(undefined); }} className="text-xs text-rose-600 font-semibold mt-2">Hapus titik</button>
                </div>
              ) : (
                <button type="button" onClick={() => void captureLocation()} disabled={locationBusy} className="mt-3 w-full min-h-11 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2"><MapPin size={16}/> {locationBusy ? 'Mencari lokasi GPS...' : 'Ambil titik lokasi saya'}</button>
              )}
            </div>
            <label className="block text-sm font-semibold">Catatan<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="field mt-1.5 resize-y" placeholder="Patokan tambahan / instruksi..."/></label>
            <div>
              <div className="text-sm font-semibold mb-1.5">Foto rumah <span className="text-xs font-normal text-slate-400">(opsional)</span></div>
              <input ref={photoRef} type="file" accept="image/*" capture="environment" onChange={e => void choosePhoto(e)} className="hidden"/>
              {photo ? <div className="relative">
                <img src={photo} alt="Pratinjau foto rumah" className="house-preview"/>
                <button type="button" onClick={() => setPhoto('')} className="absolute top-2 right-2 bg-black/70 text-white rounded-full p-2" aria-label="Hapus foto"><X size={16}/></button>
              </div> : <button type="button" disabled={photoBusy} onClick={() => photoRef.current?.click()} className="photo-picker"><span className="rounded-xl bg-blue-50 text-blue-600 p-3"><Camera size={22}/></span><span className="text-left"><span className="block font-bold text-sm">{photoBusy ? 'Memproses foto...' : 'Ambil foto rumah'}</span><span className="block text-xs text-slate-500 mt-0.5">Kamera belakang atau pilih dari galeri</span></span><ImagePlus className="ml-auto text-slate-400" size={20}/></button>}
              <p className="text-[11px] text-slate-400 mt-1.5">Foto otomatis diperkecil agar hemat ruang. Maksimal 15 MB sebelum kompresi.</p>
            </div>
            <button type="submit" disabled={photoBusy} className="btn-primary w-full min-h-12 flex items-center justify-center gap-2"><Plus size={18}/> Simpan paket</button>
          </form>
        </div>
      </div>}
      {scanOpen && <div className="fixed inset-0 z-[60] bg-slate-950/90 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md flex items-center justify-between text-white mb-4"><div className="font-bold">Scan barcode / QR</div><button onClick={() => setScanOpen(false)} aria-label="Tutup pemindai" className="p-2 rounded-full bg-white/10"><X/></button></div>
        <div className="w-full max-w-md aspect-[4/5] rounded-2xl overflow-hidden bg-black relative"><video ref={videoRef} muted playsInline className="w-full h-full object-cover"/><div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-28 border-2 border-emerald-400 rounded-xl shadow-[0_0_0_999px_rgba(0,0,0,.25)]"/></div>
        <p className="text-sm text-white text-center mt-4">{scanStatus}</p>
      </div>}
    </div>
  );
}

export default App;
