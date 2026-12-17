import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, BookOpenCheck, Loader2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getJakartaDateString } from '../../lib/date';
import { formatRupiah } from '../../lib/formatting';
import { requireSupabase } from '../../lib/supabase';
import type { FinanceCategory, FinanceWallet, OrderRecord } from '../../types/database';

interface FinanceSyncModalProps {
  order: OrderRecord;
  onClose: () => void;
  onSynced: () => Promise<void>;
}

export function FinanceSyncModal({ order, onClose, onSynced }: FinanceSyncModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'lunas' | 'tempo'>(
    order.payment_method === 'tempo' ? 'tempo' : 'lunas',
  );
  const [wallets, setWallets] = useState<FinanceWallet[]>([]);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dueDate, setDueDate] = useState(getJakartaDateString());
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadFinanceOptions = async () => {
      if (!user) return;
      setLoadingOptions(true);
      setLoadError(null);
      try {
        const client = requireSupabase();
        const [wRes, cRes] = await Promise.all([
          client
            .from('wallets')
            .select('id, name, scope')
            .eq('user_id', user.id)
            .eq('scope', 'usaha')
            .order('name', { ascending: true }),
          client
            .from('categories')
            .select('id, name, type')
            .eq('user_id', user.id)
            .eq('type', 'usaha_masuk')
            .order('name', { ascending: true }),
        ]);

        if (wRes.error) throw wRes.error;
        if (cRes.error) throw cRes.error;

        if (!mounted) return;
        const wList = (wRes.data ?? []) as FinanceWallet[];
        const cList = (cRes.data ?? []) as FinanceCategory[];
        setWallets(wList);
        setCategories(cList);
        if (wList.length > 0) setWalletId(wList[0].id);
        if (cList.length > 0) setCategoryId(cList[0].id);
      } catch (err) {
        if (!mounted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat dompet dan kategori dari database keuangan.',
        );
      } finally {
        if (mounted) setLoadingOptions(false);
      }
    };

    void loadFinanceOptions();
    return () => {
      mounted = false;
    };
  }, [user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (mode === 'lunas' && (!walletId || !categoryId)) {
      showToast('error', 'Data Belum Lengkap', 'Pilih dompet usaha dan kategori pemasukan.');
      return;
    }

    setSubmitting(true);
    try {
      const client = requireSupabase();
      const { error } = await client.rpc('sync_order_to_finance', {
        p_order_id: order.id,
        p_wallet_id: mode === 'lunas' ? walletId : null,
        p_category_id: mode === 'lunas' ? categoryId : null,
        p_mode: mode,
        p_due_date: mode === 'tempo' ? dueDate || null : null,
      });

      if (error) throw error;

      showToast(
        'success',
        'Berhasil Dicatat ke Keuangan',
        mode === 'lunas'
          ? `Omzet ${order.order_code} masuk ke transaksi kas usaha.`
          : `Tagihan ${order.order_code} masuk ke buku piutang.`,
      );
      await onSynced();
      onClose();
    } catch (err) {
      showToast(
        'error',
        'Sinkronisasi Gagal',
        err instanceof Error ? err.message : 'Gagal mencatat pesanan ke pembukuan keuangan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-stone-900/50" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-finance-title"
        className="relative z-10 w-full max-w-md rounded-xl border border-stone-200 bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="h-5 w-5 text-amber-700" />
            <div>
              <h2 id="sync-finance-title" className="text-base font-bold text-stone-900">
                Catat ke Buku Keuangan
              </h2>
              <p className="text-xs text-stone-500">
                {order.order_code} · <span className="tabular-nums font-semibold">{formatRupiah(order.total_amount)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal sinkronisasi keuangan"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold text-stone-700">Pilih Mode Pencatatan</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('lunas')}
                className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold ${
                  mode === 'lunas'
                    ? 'border-amber-700 bg-amber-50 text-amber-900'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <span className="block">Sudah Lunas</span>
                <span className="mt-0.5 block text-[11px] font-normal text-stone-500">
                  Masuk Kas Usaha
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMode('tempo')}
                className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold ${
                  mode === 'tempo'
                    ? 'border-amber-700 bg-amber-50 text-amber-900'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <span className="block">Tempo</span>
                <span className="mt-0.5 block text-[11px] font-normal text-stone-500">
                  Masuk Buku Piutang
                </span>
              </button>
            </div>
          </div>

          {mode === 'lunas' ? (
            loadingOptions ? (
              <div className="space-y-3 py-2">
                <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
                <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
              </div>
            ) : loadError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {loadError}
              </div>
            ) : wallets.length === 0 || categories.length === 0 ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">Dompet atau Kategori Usaha Belum Tersedia</p>
                  <p className="mt-1 leading-relaxed text-amber-800">
                    Pastikan Anda sudah membuat minimal satu Dompet Usaha (<code className="font-mono">scope = &apos;usaha&apos;</code>) dan satu Kategori Pemasukan Usaha (<code className="font-mono">type = &apos;usaha_masuk&apos;</code>) di Web App Pencatatan Keuangan Bagiz Bakery.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="syncWallet" className="block text-xs font-semibold text-stone-700">
                    Dompet Usaha (Scope: Usaha)
                  </label>
                  <select
                    id="syncWallet"
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="syncCategory" className="block text-xs font-semibold text-stone-700">
                    Kategori Pemasukan (usaha_masuk)
                  </label>
                  <select
                    id="syncCategory"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )
          ) : (
            <div>
              <label htmlFor="syncDueDate" className="block text-xs font-semibold text-stone-700">
                Tanggal Jatuh Tempo Piutang
              </label>
              <input
                id="syncDueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (mode === 'lunas' && (wallets.length === 0 || categories.length === 0))}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <span>Simpan ke Keuangan</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
