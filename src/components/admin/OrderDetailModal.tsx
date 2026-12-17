import { useEffect, useState } from 'react';
import { BookOpenCheck, CheckCircle2, Loader2, Printer, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { formatDateID, formatDateTimeWIB } from '../../lib/date';
import {
  CUSTOMER_TYPE_LABELS,
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatRupiah,
} from '../../lib/formatting';
import { requireSupabase } from '../../lib/supabase';
import type { OrderRecord, OrderStatus, PaymentStatus } from '../../types/database';
import { OrderStatusLabel, PaymentStatusLabel } from '../StatusBadge';
import { FinanceSyncModal } from './FinanceSyncModal';

interface OrderDetailModalProps {
  order: OrderRecord;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'menunggu_konfirmasi',
  'dikonfirmasi',
  'diproduksi',
  'siap',
  'selesai',
  'dibatalkan',
];

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  'belum_bayar',
  'menunggu_verifikasi',
  'lunas',
  'tempo',
];

export function OrderDetailModal({ order, onClose, onUpdated }: OrderDetailModalProps) {
  const { showToast } = useToast();

  const [orderStatus, setOrderStatus] = useState<OrderStatus>(order.order_status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.payment_status);
  const [ownerNotes, setOwnerNotes] = useState(order.owner_notes ?? '');
  const [saving, setSaving] = useState(false);
  const [signedProofUrl, setSignedProofUrl] = useState<string | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  useEffect(() => {
    setOrderStatus(order.order_status);
    setPaymentStatus(order.payment_status);
    setOwnerNotes(order.owner_notes ?? '');
  }, [order]);

  useEffect(() => {
    let mounted = true;
    const loadProof = async () => {
      if (!order.payment_proof_path) {
        setSignedProofUrl(null);
        return;
      }
      setLoadingProof(true);
      try {
        const client = requireSupabase();
        const { data, error } = await client.storage
          .from('payment-proofs')
          .createSignedUrl(order.payment_proof_path, 300);
        if (error) throw error;
        if (mounted) setSignedProofUrl(data.signedUrl);
      } catch {
        if (mounted) setSignedProofUrl(null);
      } finally {
        if (mounted) setLoadingProof(false);
      }
    };
    void loadProof();
    return () => {
      mounted = false;
    };
  }, [order.payment_proof_path]);

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('orders')
        .update({
          order_status: orderStatus,
          payment_status: paymentStatus,
          owner_notes: ownerNotes.trim() || null,
        })
        .eq('id', order.id);

      if (error) throw error;
      showToast('success', 'Pesanan Diperbarui', `Status ${order.order_code} berhasil disimpan.`);
      await onUpdated();
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Perubahan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan status pesanan.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSlip = () => {
    window.print();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end print:static print:block">
        <div
          className="no-print fixed inset-0 bg-stone-900/40"
          onClick={onClose}
          aria-hidden="true"
        />

        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Pesanan ${order.order_code}`}
          className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl print:h-auto print:max-w-none print:shadow-none"
        >
          {/* Printable Slip Header */}
          <div className="print-only hidden border-b-2 border-stone-900 pb-3 mb-4">
            <h1 className="text-lg font-extrabold text-stone-900">
              BAGIZ BAKERY — PABRIK ROTI BONNITA
            </h1>
            <p className="text-xs text-stone-700">Slip Pesanan &amp; Label Kemasan</p>
          </div>

          <div className="no-print flex items-center justify-between border-b border-stone-200 px-5 py-4">
            <div>
              <p className="font-mono text-base font-bold text-stone-900">{order.order_code}</p>
              <p className="text-xs text-stone-500">Masuk: {formatDateTimeWIB(order.created_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintSlip}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Slip
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail pesanan"
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5 print:overflow-visible print:p-0">
            {/* Status & Sync Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusLabel status={order.order_status} />
                <PaymentStatusLabel status={order.payment_status} />
              </div>

              {order.finance_synced_at ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Sudah Tercatat di Keuangan ({formatDateTimeWIB(order.finance_synced_at)})
                  </span>
                </div>
              ) : order.order_status !== 'dibatalkan' ? (
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(true)}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Catat ke Buku Keuangan
                </button>
              ) : null}
            </div>

            {/* Info Pelanggan */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-stone-200 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-stone-500">Pelanggan</p>
                <p className="mt-0.5 text-sm font-bold text-stone-900">{order.customer_name}</p>
                <p className="mt-0.5 tabular-nums text-stone-700">{order.customer_phone}</p>
                <p className="mt-0.5 text-stone-500">
                  Tipe: {CUSTOMER_TYPE_LABELS[order.customer_type]}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Jadwal &amp; Pengambilan</p>
                <p className="mt-0.5 text-sm font-bold text-stone-900">
                  {formatDateID(order.requested_date)}
                </p>
                <p className="mt-0.5 text-stone-700">
                  {FULFILLMENT_LABELS[order.fulfillment_method]}
                  {order.requested_time_slot ? ` · ${order.requested_time_slot}` : ''}
                </p>
                {order.delivery_address && (
                  <p className="mt-1 text-stone-700">{order.delivery_address}</p>
                )}
              </div>
              <div>
                <p className="text-stone-500">Metode Pembayaran</p>
                <p className="mt-0.5 font-semibold text-stone-900">
                  {PAYMENT_METHOD_LABELS[order.payment_method]}
                </p>
              </div>
              {order.customer_notes && (
                <div>
                  <p className="text-stone-500">Catatan Pembeli</p>
                  <p className="mt-0.5 text-stone-800">{order.customer_notes}</p>
                </div>
              )}
            </div>

            {/* Rincian Item */}
            <div className="overflow-hidden rounded-xl border border-stone-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                    <th className="px-3.5 py-2.5 font-semibold">Produk</th>
                    <th className="px-3 py-2.5 font-semibold">Tier</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Harga</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(order.order_items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="px-3.5 py-2.5 font-semibold text-stone-900">
                        {item.product_name_snapshot}
                      </td>
                      <td className="px-3 py-2.5 text-stone-600">
                        {item.price_tier === 'grosir' ? 'Grosir' : 'Eceran'}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right text-stone-700">
                        {formatRupiah(item.unit_price_snapshot)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right text-stone-700">
                        {item.quantity} {item.unit_label_snapshot}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-stone-900">
                        {formatRupiah(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-stone-200 bg-stone-50">
                    <td colSpan={3} className="px-3.5 py-3 font-bold text-stone-900">
                      Total ({order.total_items} item)
                    </td>
                    <td colSpan={2} className="tabular-nums px-3.5 py-3 text-right text-sm font-extrabold text-stone-900">
                      {formatRupiah(order.total_amount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Bukti Pembayaran (Signed URL) */}
            {order.payment_proof_path && (
              <div className="no-print rounded-xl border border-stone-200 p-4">
                <p className="text-xs font-bold text-stone-900">Pratinjau Bukti Pembayaran</p>
                {loadingProof ? (
                  <div className="mt-3 flex h-40 items-center justify-center rounded-lg bg-stone-100 text-xs text-stone-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Memuat bukti transfer...
                  </div>
                ) : signedProofUrl ? (
                  <div className="mt-3">
                    <img
                      src={signedProofUrl}
                      alt={`Bukti pembayaran ${order.order_code}`}
                      referrerPolicy="no-referrer"
                      className="max-h-72 rounded-lg border border-stone-200 object-contain"
                    />
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-rose-600">
                    Gagal memuat tautan bukti pembayaran.
                  </p>
                )}
              </div>
            )}

            {/* Kontrol Status & Catatan Owner */}
            <div className="no-print space-y-4 rounded-xl border border-stone-200 p-4">
              <h3 className="text-sm font-bold text-stone-900">Perbarui Status &amp; Catatan Owner</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="detailOrderStatus" className="block text-xs font-semibold text-stone-700">
                    Status Pesanan
                  </label>
                  <select
                    id="detailOrderStatus"
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-900 focus:border-amber-700 focus:outline-none"
                  >
                    {ALL_ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="detailPaymentStatus" className="block text-xs font-semibold text-stone-700">
                    Status Pembayaran
                  </label>
                  <select
                    id="detailPaymentStatus"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-900 focus:border-amber-700 focus:outline-none"
                  >
                    {ALL_PAYMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {PAYMENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="detailOwnerNotes" className="block text-xs font-semibold text-stone-700">
                  Catatan Internal Owner
                </label>
                <textarea
                  id="detailOwnerNotes"
                  rows={2}
                  value={ownerNotes}
                  onChange={(e) => setOwnerNotes(e.target.value)}
                  placeholder="Catatan internal produksi, pengiriman, atau verifikasi transfer..."
                  className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveChanges()}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Perubahan Status
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {syncModalOpen && (
        <FinanceSyncModal
          order={order}
          onClose={() => setSyncModalOpen(false)}
          onSynced={onUpdated}
        />
      )}
    </>
  );
}
