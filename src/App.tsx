import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Archive, ArrowDownToLine, ArrowUpFromLine, Check, CheckCircle2, ClipboardList, Clock3, MapPin, Package, Plus, Search, Truck, X, AlertCircle, Trash2 } from 'lucide-react';
import { db, exportDatabase, importDatabase } from './db';
import type { DeliveryPackage, PackageStatus } from './types';

type Filter = 'all' | PackageStatus;
const statusText: Record<PackageStatus, string> = { pending: 'Belum diantar', success: 'Berhasil', failed: 'Gagal' };
const statusStyle: Record<PackageStatus, string> = {
  pending: 'bg-amber-50 text-amber-700',
  success: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-rose-50 text-rose-700'
};
const newId = () => crypto.randomUUID();

function App() {
  const [packages, setPackages] = useState<DeliveryPackage[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() { setPackages(await db.packages.orderBy('createdAt').reverse().toArray()); }
  useEffect(() => { void refresh(); }, []);

  const counts = useMemo(() => ({
    all: packages.length,
    pending: packages.filter(p => p.status === 'pending').length,
    success: packages.filter(p => p.status === 'success').length,
    failed: packages.filter(p => p.status === 'failed').length
  }), [packages]);

  const visible = useMemo(() => packages.filter(p => {
    const matchesFilter = filter === 'all' || p.status === filter;
    const q = search.trim().toLocaleLowerCase('id-ID');
    const matchesSearch = !q || [p.recipient, p.phone, p.address, p.notes].some(v => v.toLocaleLowerCase('id-ID').includes(q));
    return matchesFilter && matchesSearch;
  }), [packages, filter, search]);

  async function addPackage(e: FormEvent) {
    e.preventDefault();
    if (!recipient.trim() || !address.trim()) return;
    const now = new Date().toISOString();
    const item: DeliveryPackage = {
      id: newId(), recipient: recipient.trim(), phone: phone.trim(), address: address.trim(),
      notes: notes.trim(), status: 'pending', createdAt: now, updatedAt: now, deliveredAt: null
    };
    await db.transaction('rw', db.packages, db.deliveryHistory, async () => {
      await db.packages.add(item);
      await db.deliveryHistory.add({ id: newId(), packageId: item.id, status: 'pending', changedAt: now });
    });
    setRecipient(''); setPhone(''); setAddress(''); setNotes(''); setShowForm(false);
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
      setNotice('Backup berhasil dibuat.');
    } catch { setNotice('Gagal membuat backup.'); }
    finally { setBusy(false); window.setTimeout(() => setNotice(''), 3000); }
  }

  async function restoreBackup(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const total = await importDatabase(parsed);
      await refresh();
      setNotice(`Impor selesai. ${total} data paket diproses; data lama yang berbeda tetap dipertahankan.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Gagal membaca file backup.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
      window.setTimeout(() => setNotice(''), 5000);
    }
  }

  const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  return (
    <div className="min-h-screen bg-[#f4f6fa]">
      <header className="bg-[#101827] text-white px-5 pt-7 pb-8 rounded-b-[28px]">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[27px] font-black tracking-[.12em] leading-none">GESIT</div>
              <div className="text-[11px] font-semibold tracking-[.18em] text-slate-300 mt-2">GAYA ELIT, KERJA SULIT</div>
              <div className="text-xs text-slate-400 mt-1">Kerjanya Gesit, Hidup Nggak Makin Sulit.</div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center"><Truck size={25}/></div>
          </div>
          <div className="mt-6 text-sm text-slate-300 capitalize">{today} <span className="text-slate-500">· Data tersimpan di perangkat</span></div>
          <h1 className="text-xl font-bold mt-2">Siap mengantar paket?</h1>
          <p className="text-sm text-slate-400 mt-1">Catat, antar, tandai selesai. Tidak perlu internet.</p>
          <div className="grid grid-cols-3 gap-2 mt-5">
            <div className="rounded-2xl bg-white/10 p-3"><div className="text-xs text-slate-300">Total paket</div><div className="text-2xl font-bold mt-1">{counts.all}</div></div>
            <div className="rounded-2xl bg-white/10 p-3"><div className="text-xs text-slate-300">Berhasil</div><div className="text-2xl font-bold mt-1 text-emerald-300">{counts.success}</div></div>
            <div className="rounded-2xl bg-white/10 p-3"><div className="text-xs text-slate-300">Tersisa</div><div className="text-2xl font-bold mt-1 text-amber-300">{counts.pending}</div></div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-1 pb-10 safe-bottom">
        {notice && <div role="status" className="mt-4 panel px-4 py-3 text-sm flex gap-2 items-start"><CheckCircle2 size={18} className="text-emerald-600 shrink-0"/><span>{notice}</span></div>}

        <section className="grid grid-cols-2 gap-3 mt-5">
          <button onClick={() => setShowForm(true)} className="btn-primary flex items-center justify-center gap-2 py-4"><Plus size={19}/> Tambah paket</button>
          <button onClick={() => void downloadBackup()} disabled={busy} className="btn-muted flex items-center justify-center gap-2 py-4"><ArrowDownToLine size={18}/> Backup data</button>
        </section>

        <section className="panel mt-4 p-4">
          <div className="flex items-center gap-2 font-bold"><ClipboardList size={18} className="text-blue-600"/> Ringkasan pengiriman</div>
          <div className="grid grid-cols-4 gap-2 mt-4 text-center">
            {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => (
              <button key={key} onClick={() => setFilter(key)} className={`rounded-xl py-3 px-1 ${filter === key ? 'bg-blue-50 ring-1 ring-blue-200' : 'bg-slate-50'}`}>
                <div className="text-xl font-extrabold">{counts[key]}</div>
                <div className="text-[10px] leading-tight text-slate-500 mt-1">{key === 'all' ? 'Semua' : statusText[key]}</div>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-extrabold text-lg">Daftar paket</h2>
            <span className="text-xs text-slate-500">{visible.length} paket</span>
          </div>
          <div className="relative mb-3">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input className="field pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama, nomor, atau alamat..."/>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3">
            {(['all', 'pending', 'success', 'failed'] as Filter[]).map(key => <button key={key} onClick={() => setFilter(key)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${filter === key ? 'bg-[#101827] text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>{key === 'all' ? 'Semua' : statusText[key]}</button>)}
          </div>

          {visible.length === 0 ? (
            <div className="panel py-10 px-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center"><Package className="text-slate-400"/></div>
              <div className="font-bold mt-3">{packages.length === 0 ? 'Belum ada paket' : 'Paket tidak ditemukan'}</div>
              <p className="text-sm text-slate-500 mt-1">{packages.length === 0 ? 'Tambahkan paket pertama untuk memulai.' : 'Coba kata kunci atau filter lain.'}</p>
              {packages.length === 0 && <button onClick={() => setShowForm(true)} className="btn-primary mt-4">Tambah paket pertama</button>}
            </div>
          ) : <div className="space-y-3">
            {visible.map(item => <article key={item.id} className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-[15px] break-words">{item.recipient}</div>
                  {item.phone && <a href={`tel:${item.phone}`} className="text-xs text-blue-600 mt-1 inline-block">{item.phone}</a>}
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1.5 rounded-full whitespace-nowrap ${statusStyle[item.status]}`}>{statusText[item.status]}</span>
              </div>
              <div className="flex gap-2 mt-3 text-sm text-slate-600"><MapPin size={17} className="shrink-0 text-slate-400 mt-0.5"/><span className="whitespace-pre-wrap break-words">{item.address}</span></div>
              {item.notes && <p className="text-xs text-slate-500 mt-2 bg-slate-50 rounded-lg p-2">{item.notes}</p>}
              <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                {item.status !== 'success' && <button onClick={() => void updateStatus(item, 'success')} className="flex-1 min-w-[105px] bg-emerald-50 text-emerald-700 rounded-lg py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"><Check size={15}/> Berhasil</button>}
                {item.status !== 'failed' && <button onClick={() => void updateStatus(item, 'failed')} className="flex-1 min-w-[105px] bg-rose-50 text-rose-700 rounded-lg py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"><AlertCircle size={15}/> Gagal</button>}
                {item.status !== 'pending' && <button onClick={() => void updateStatus(item, 'pending')} className="btn-muted text-xs">Reset</button>}
                <button onClick={() => void removePackage(item)} aria-label="Hapus paket" className="p-2.5 text-slate-400 hover:text-rose-600"><Trash2 size={16}/></button>
              </div>
              {item.deliveredAt && <div className="text-[10px] text-slate-400 mt-2 flex items-center gap-1"><Clock3 size={12}/> Diperbarui {new Date(item.deliveredAt).toLocaleString('id-ID')}</div>}
            </article>)}
          </div>}
        </section>

        <section className="panel mt-6 p-4">
          <div className="flex items-center gap-2 font-bold"><Archive size={18} className="text-blue-600"/> Pindahkan / pulihkan data</div>
          <p className="text-xs text-slate-500 mt-1">Impor backup JSON dari GESIT Lite. Data dengan ID sama akan diperbarui, data lain tetap ada.</p>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-muted w-full mt-3 flex items-center justify-center gap-2"><ArrowUpFromLine size={17}/> Impor backup JSON</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => void restoreBackup(e.target.files?.[0])}/>
          <p className="text-[11px] text-slate-400 mt-3">Data tersimpan di browser/perangkat ini. Hapus data aplikasi atau browser dapat menghapus database. Buat backup secara rutin.</p>
        </section>
        <footer className="text-center text-[11px] text-slate-400 mt-7">GESIT Lite v1.0 · Kerjanya Gesit, Hidup Nggak Makin Sulit.</footer>
      </main>

      {showForm && <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowForm(false)}>
        <div role="dialog" aria-modal="true" aria-labelledby="form-title" className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <div><h2 id="form-title" className="text-lg font-extrabold">Tambah paket</h2><p className="text-xs text-slate-500">Isi informasi penerima dan alamat.</p></div>
            <button onClick={() => setShowForm(false)} className="p-2 rounded-full bg-slate-100" aria-label="Tutup"><X size={18}/></button>
          </div>
          <form onSubmit={addPackage} className="space-y-3">
            <label className="block text-sm font-semibold">Nama penerima <span className="text-rose-500">*</span><input autoFocus required value={recipient} onChange={e => setRecipient(e.target.value)} className="field mt-1.5" placeholder="Nama penerima"/></label>
            <label className="block text-sm font-semibold">Nomor HP<input value={phone} onChange={e => setPhone(e.target.value)} className="field mt-1.5" inputMode="tel" placeholder="08xxxxxxxxxx"/></label>
            <label className="block text-sm font-semibold">Alamat <span className="text-rose-500">*</span><textarea required rows={3} value={address} onChange={e => setAddress(e.target.value)} className="field mt-1.5 resize-y" placeholder="Dusun, desa, patokan rumah..."/></label>
            <label className="block text-sm font-semibold">Catatan<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="field mt-1.5 resize-y" placeholder="Patokan tambahan / instruksi..."/></label>
            <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2"><Plus size={18}/> Simpan paket</button>
          </form>
        </div>
      </div>}
    </div>
  );
}

export default App;