import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Loader2, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { compressImageForUpload } from '../../lib/imageUpload';
import { getPublicStorageUrl, requireSupabase } from '../../lib/supabase';

export function AdminSettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQris, setUploadingQris] = useState(false);

  const [storeName, setStoreName] = useState('Bagiz Bakery - Pabrik Roti Bonnita');
  const [brandTagline, setBrandTagline] = useState('');
  const [isOrderOpen, setIsOrderOpen] = useState(true);
  const [closedMessage, setClosedMessage] = useState('');
  const [address, setAddress] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [businessWhatsapp, setBusinessWhatsapp] = useState('');
  const [bankAccountInfo, setBankAccountInfo] = useState('');
  const [qrisImagePath, setQrisImagePath] = useState<string | null>(null);
  const [allowTempoPayment, setAllowTempoPayment] = useState(false);
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [leadTimeHours, setLeadTimeHours] = useState('0');

  useEffect(() => {
    let mounted = true;
    const loadSettings = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const client = requireSupabase();
        const { data, error } = await client
          .from('store_settings')
          .select('*')
          .eq('owner_id', user.id)
          .maybeSingle();

        if (error) throw error;
        if (mounted && data) {
          setStoreName(data.store_name ?? 'Bagiz Bakery - Pabrik Roti Bonnita');
          setBrandTagline(data.brand_tagline ?? '');
          setIsOrderOpen(Boolean(data.is_order_open));
          setClosedMessage(data.closed_message ?? '');
          setAddress(data.address ?? '');
          setOpeningHours(data.opening_hours ?? '');
          setBusinessWhatsapp(data.business_whatsapp ?? '');
          setBankAccountInfo(data.bank_account_info ?? '');
          setQrisImagePath(data.qris_image_path ?? null);
          setAllowTempoPayment(Boolean(data.allow_tempo_payment));
          setMinOrderQty(String(data.min_order_qty ?? 1));
          setLeadTimeHours(String(data.lead_time_hours ?? 0));
        }
      } catch (err) {
        if (mounted) {
          showToast(
            'error',
            'Gagal Memuat Pengaturan',
            err instanceof Error ? err.message : 'Terjadi kesalahan saat membaca pengaturan toko.',
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void loadSettings();
    return () => {
      mounted = false;
    };
  }, [user, showToast]);

  const handleUploadQris = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setUploadingQris(true);
    try {
      const client = requireSupabase();
      const { blob, mimeType, ext } = await compressImageForUpload(file, {
        maxWidth: 1000,
        maxHeight: 1000,
        quality: 0.9,
        maxBytes: 5 * 1024 * 1024,
      });

      const path = `${user.id}/qris-${Date.now()}.${ext}`;
      const { error } = await client.storage
        .from('store-assets')
        .upload(path, blob, { contentType: mimeType, upsert: false });
      if (error) throw error;

      if (qrisImagePath && qrisImagePath.startsWith(`${user.id}/`)) {
        await client.storage.from('store-assets').remove([qrisImagePath]);
      }
      setQrisImagePath(path);
      showToast('success', 'Gambar QRIS Diunggah', 'Klik Simpan Pengaturan untuk menerbitkan QRIS.');
    } catch (err) {
      showToast('error', 'Gagal Mengunggah QRIS', err instanceof Error ? err.message : '');
    } finally {
      setUploadingQris(false);
    }
  };

  const handleRemoveQris = async () => {
    if (!qrisImagePath || !user) return;
    try {
      const client = requireSupabase();
      if (qrisImagePath.startsWith(`${user.id}/`)) {
        await client.storage.from('store-assets').remove([qrisImagePath]);
      }
      setQrisImagePath(null);
      showToast('info', 'QRIS Dihapus', 'Klik Simpan Pengaturan untuk memperbarui.');
    } catch (err) {
      showToast('error', 'Gagal Menghapus QRIS', err instanceof Error ? err.message : '');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    try {
      const client = requireSupabase();
      const payload = {
        owner_id: user.id,
        store_name: storeName.trim() || 'Bagiz Bakery - Pabrik Roti Bonnita',
        brand_tagline: brandTagline.trim() || null,
        is_order_open: isOrderOpen,
        closed_message: closedMessage.trim() || null,
        address: address.trim() || null,
        opening_hours: openingHours.trim() || null,
        business_whatsapp: businessWhatsapp.trim() || null,
        bank_account_info: bankAccountInfo.trim() || null,
        qris_image_path: qrisImagePath,
        allow_tempo_payment: allowTempoPayment,
        min_order_qty: Math.max(1, Number.parseInt(minOrderQty, 10) || 1),
        lead_time_hours: Math.max(0, Number.parseInt(leadTimeHours, 10) || 0),
      };

      const { error } = await client
        .from('store_settings')
        .upsert(payload, { onConflict: 'owner_id' });
      if (error) throw error;

      showToast('success', 'Pengaturan Toko Disimpan');
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Pengaturan', err instanceof Error ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  const qrisUrl = getPublicStorageUrl('store-assets', qrisImagePath);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-stone-200" />
        <div className="h-96 animate-pulse rounded-xl bg-white border border-stone-200" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
          Pengaturan Toko &amp; Pemesanan
        </h1>
        <p className="text-xs text-stone-500">
          Lengkapi identitas resmi Bagiz Bakery, jam operasional, rekening transfer, dan aturan pemesanan online.
        </p>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-bold text-stone-900">Identitas Usaha</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="storeName" className="block text-xs font-semibold text-stone-700">
                Nama Toko / Pabrik *
              </label>
              <input
                id="storeName"
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="brandTagline" className="block text-xs font-semibold text-stone-700">
                Tagline Usaha (Opsional)
              </label>
              <input
                id="brandTagline"
                type="text"
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
                placeholder="Contoh: Produksi roti segar setiap hari"
                className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="storeAddress" className="block text-xs font-semibold text-stone-700">
                Alamat Lengkap Pabrik / Toko
              </label>
              <textarea
                id="storeAddress"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat fisik untuk pengambilan pesanan & kop price list"
                className="mt-1.5 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="openingHours" className="block text-xs font-semibold text-stone-700">
                Jam Operasional
              </label>
              <input
                id="openingHours"
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="Contoh: Senin - Sabtu, 07.00 - 17.00 WIB"
                className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="businessWa" className="block text-xs font-semibold text-stone-700">
                WhatsApp Bisnis (Opsional)
              </label>
              <input
                id="businessWa"
                type="text"
                value={businessWhatsapp}
                onChange={(e) => setBusinessWhatsapp(e.target.value)}
                placeholder="Kosongkan jika tidak ingin tombol pelengkap WA"
                className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-bold text-stone-900">Status &amp; Aturan Pemesanan</h2>
          <div className="mt-4 space-y-4">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-4 py-3">
              <div>
                <span className="block text-sm font-bold text-stone-900">
                  Buka Pemesanan Online
                </span>
                <span className="text-xs text-stone-500">
                  Matikan sementara jika produksi penuh atau toko sedang libur.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isOrderOpen}
                onChange={(e) => setIsOrderOpen(e.target.checked)}
                className="h-5 w-5 rounded border-stone-300 text-amber-700"
              />
            </label>

            {!isOrderOpen && (
              <div>
                <label htmlFor="closedMsg" className="block text-xs font-semibold text-stone-700">
                  Pesan Saat Pemesanan Tutup
                </label>
                <input
                  id="closedMsg"
                  type="text"
                  value={closedMessage}
                  onChange={(e) => setClosedMessage(e.target.value)}
                  placeholder="Contoh: Pesanan online tutup sementara hari Minggu."
                  className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="storeMinOrder" className="block text-xs font-semibold text-stone-700">
                  Minimal Order Toko (Total Item)
                </label>
                <input
                  id="storeMinOrder"
                  type="number"
                  min="1"
                  required
                  value={minOrderQty}
                  onChange={(e) => setMinOrderQty(e.target.value)}
                  className="tabular-nums mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="leadTimeHours" className="block text-xs font-semibold text-stone-700">
                  Lead Time Pre-Order (Jam)
                </label>
                <input
                  id="leadTimeHours"
                  type="number"
                  min="0"
                  required
                  value={leadTimeHours}
                  onChange={(e) => setLeadTimeHours(e.target.value)}
                  className="tabular-nums mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={allowTempoPayment}
                onChange={(e) => setAllowTempoPayment(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-700"
              />
              Aktifkan Opsi Pembayaran Tempo (untuk reseller / pelanggan terdaftar)
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-bold text-stone-900">Informasi Pembayaran &amp; QRIS</h2>
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="bankInfo" className="block text-xs font-semibold text-stone-700">
                Instruksi Rekening Transfer Resmi
              </label>
              <textarea
                id="bankInfo"
                rows={4}
                value={bankAccountInfo}
                onChange={(e) => setBankAccountInfo(e.target.value)}
                placeholder="Nama Bank, Nomor Rekening, dan Nama Pemilik Rekening"
                className="mt-1.5 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <p className="text-xs font-bold text-stone-800">Gambar QRIS Toko</p>
              {qrisUrl ? (
                <img
                  src={qrisUrl}
                  alt="QRIS Bagiz Bakery"
                  referrerPolicy="no-referrer"
                  className="mt-3 max-h-44 rounded-lg border border-stone-200 bg-white object-contain p-1"
                />
              ) : (
                <p className="mt-2 text-xs text-stone-500">Belum ada gambar QRIS yang diunggah.</p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800">
                  {uploadingQris ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>{qrisImagePath ? 'Ganti QRIS' : 'Unggah QRIS'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingQris}
                    onChange={(e) => void handleUploadQris(e)}
                    className="sr-only"
                  />
                </label>

                {qrisImagePath && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveQris()}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || uploadingQris}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Simpan Pengaturan Toko
          </button>
        </div>
      </form>
    </div>
  );
}
