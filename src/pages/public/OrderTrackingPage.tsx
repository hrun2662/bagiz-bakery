import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  FileUp,
  Loader2,
  MessageCircle,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { OrderStatusLabel, PaymentStatusLabel } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { formatDateID, formatDateTimeWIB } from '../../lib/date';
import {
  CUSTOMER_TYPE_LABELS,
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  formatRupiah,
  formatWhatsAppUrl,
} from '../../lib/formatting';
import { compressImageForUpload } from '../../lib/imageUpload';
import { getPublicStorageUrl, isSupabaseConfigured, requireSupabase } from '../../lib/supabase';
import { buildPaymentProofPath } from '../../lib/validation';
import type { OrderStatus, PublicOrderTracking, PublicStoreInfo } from '../../types/database';

interface OrderTrackingPageProps {
  storeInfo: PublicStoreInfo | null;
}

const TRACKING_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'menunggu_konfirmasi', label: 'Menunggu Konfirmasi' },
  { status: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { status: 'diproduksi', label: 'Diproduksi' },
  { status: 'siap', label: 'Siap Diambil / Dikirim' },
  { status: 'selesai', label: 'Selesai' },
];

export function OrderTrackingPage({ storeInfo }: OrderTrackingPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { showToast } = useToast();

  const initialStateOrder = (location.state as { createdOrder?: PublicOrderTracking } | null)?.createdOrder ?? null;
  const initialCode = searchParams.get('code') ?? initialStateOrder?.order_code ?? '';
  const initialToken = searchParams.get('token') ?? initialStateOrder?.tracking_token ?? '';

  const [codeInput, setCodeInput] = useState(initialCode);
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [order, setOrder] = useState<PublicOrderTracking | null>(initialStateOrder);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const fetchOrder = useCallback(
    async (code: string, token: string) => {
      if (!code.trim() || !token.trim()) {
        setErrorMsg('Masukkan Kode Pesanan dan Kode Lacak untuk melihat status pesanan.');
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const client = requireSupabase();
        const { data, error } = await client.rpc('get_order_status', {
          p_order_code: code.trim(),
          p_tracking_token: token.trim(),
        });
        if (error) throw error;
        setOrder({ ...(data as PublicOrderTracking), tracking_token: token.trim() });
      } catch (err) {
        setOrder(null);
        setErrorMsg(
          err instanceof Error ? err.message : 'Pesanan tidak ditemukan atau kode pelacakan tidak cocok.',
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const qCode = searchParams.get('code');
    const qToken = searchParams.get('token');
    if (qCode && qToken && isSupabaseConfigured && (!order || order.order_code !== qCode.toUpperCase())) {
      setCodeInput(qCode);
      setTokenInput(qToken);
      void fetchOrder(qCode, qToken);
    }
  }, [searchParams, fetchOrder, order]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = codeInput.trim().toUpperCase();
    const cleanToken = tokenInput.trim();
    if (!cleanCode || !cleanToken) {
      setErrorMsg('Kode Pesanan dan Kode Lacak wajib diisi.');
      return;
    }
    setSearchParams({ code: cleanCode, token: cleanToken });
    await fetchOrder(cleanCode, cleanToken);
  };

  const activeToken = tokenInput.trim() || order?.tracking_token || '';
  const trackingShareUrl = order && activeToken
    ? `${window.location.origin}/lacak?code=${encodeURIComponent(order.order_code)}&token=${encodeURIComponent(activeToken)}`
    : '';

  const handleCopyTrackingUrl = async () => {
    if (!trackingShareUrl) return;
    try {
      await navigator.clipboard.writeText(trackingShareUrl);
      showToast('success', 'Tautan lacak disalin', 'Simpan tautan ini untuk memantau status pesanan.');
    } catch {
      showToast('error', 'Gagal menyalin tautan');
    }
  };

  const handleUploadProof = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !order || !activeToken) return;

    setUploadingProof(true);
    try {
      const client = requireSupabase();
      const { blob, mimeType } = await compressImageForUpload(file, {
        maxWidth: 1400,
        maxHeight: 1400,
        quality: 0.84,
        maxBytes: 3 * 1024 * 1024,
      });

      if (blob.size > 3 * 1024 * 1024) {
        throw new Error('Ukuran gambar setelah kompresi masih melebihi 3 MB.');
      }

      const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const filePath = buildPaymentProofPath(order.order_code, mimeType, uniqueId);

      const { error: uploadErr } = await client.storage
        .from('payment-proofs')
        .upload(filePath, blob, { contentType: mimeType, upsert: false });

      if (uploadErr) throw uploadErr;

      const { error: rpcErr } = await client.rpc('attach_payment_proof', {
        p_order_code: order.order_code,
        p_tracking_token: activeToken,
        p_file_path: filePath,
      });

      if (rpcErr) throw rpcErr;

      showToast(
        'success',
        'Bukti Transfer Terkirim',
        'Pemilik toko akan segera memverifikasi pembayaran Anda.',
      );
      await fetchOrder(order.order_code, activeToken);
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengunggah Bukti',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunggah bukti pembayaran.',
      );
    } finally {
      setUploadingProof(false);
    }
  };

  const qrisPublicUrl = getPublicStorageUrl('store-assets', storeInfo?.qris_image_path);
  const waConfirmUrl = order
    ? formatWhatsAppUrl(
        storeInfo?.business_whatsapp,
        `Halo ${storeInfo?.store_name || 'Bagiz Bakery'}, saya sudah membuat pesanan online dengan kode ${order.order_code} atas nama ${order.customer_name} (Total ${formatRupiah(order.total_amount)}).`,
      )
    : null;

  const currentStepIndex = order
    ? TRACKING_STEPS.findIndex((s) => s.status === order.order_status)
    : -1;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
        <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
          Konfirmasi &amp; Lacak Pesanan
        </h1>
        <p className="mt-1 text-xs text-stone-600">
          Masukkan Kode Pesanan dan Kode Lacak unik Anda untuk memantau status atau mengunggah bukti transfer.
        </p>

        <form onSubmit={(e) => void handleLookup(e)} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="trackCode" className="block text-xs font-semibold text-stone-700">
              Kode Pesanan
            </label>
            <input
              id="trackCode"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="BNT-YYYYMMDD-XXXX"
              className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 font-mono text-xs text-stone-900 uppercase focus:border-amber-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="trackToken" className="block text-xs font-semibold text-stone-700">
              Kode Lacak (Token)
            </label>
            <input
              id="trackToken"
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Token pelacakan pesanan"
              className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 font-mono text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-4 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>Lacak</span>
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}
      </div>

      {order && (
        <div className="mt-6 space-y-5">
          {/* Header Ringkasan & Tautan Unik */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs text-stone-500">Kode Pesanan</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-stone-900">{order.order_code}</p>
                <p className="mt-1 text-xs text-stone-500">
                  Dibuat pada {formatDateTimeWIB(order.created_at)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusLabel status={order.order_status} />
                <PaymentStatusLabel status={order.payment_status} />
              </div>
            </div>

            {trackingShareUrl && (
              <div className="mt-4 flex flex-col gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-stone-700">
                    Tautan Lacak Unik Anda (Simpan untuk cek status sewaktu-waktu)
                  </p>
                  <p className="truncate font-mono text-xs text-stone-600">{trackingShareUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTrackingUrl()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 whitespace-nowrap shrink-0"
                >
                  <Copy className="h-3.5 w-3.5 text-amber-700" />
                  Salin Tautan
                </button>
              </div>
            )}

            {/* Stepper Status Pesanan */}
            <div className="mt-6">
              {order.order_status === 'dibatalkan' ? (
                <div className="flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Pesanan Dibatalkan</p>
                    <p className="text-xs text-rose-700">
                      Pesanan ini telah dibatalkan. Hubungi pemilik toko jika memerlukan informasi lebih lanjut.
                    </p>
                  </div>
                </div>
              ) : (
                <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                  {TRACKING_STEPS.map((step, index) => {
                    const isCompleted = index <= currentStepIndex;
                    const isCurrent = index === currentStepIndex;
                    return (
                      <li
                        key={step.status}
                        className={`rounded-lg border px-3 py-2.5 text-xs ${
                          isCurrent
                            ? 'border-amber-700 bg-amber-50 font-bold text-amber-900'
                            : isCompleted
                              ? 'border-emerald-200 bg-emerald-50/70 font-semibold text-emerald-800'
                              : 'border-stone-200 bg-stone-50 text-stone-500'
                        }`}
                      >
                        <span className="tabular-nums block text-[10px] opacity-75">
                          Langkah {index + 1}
                        </span>
                        <span className="mt-0.5 block">{step.label}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>

          {/* Instruksi Pembayaran & Upload Bukti Transfer */}
          {(order.payment_method === 'transfer' || order.payment_method === 'qris') &&
            order.order_status !== 'dibatalkan' && (
              <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
                <h2 className="text-base font-bold text-stone-900">
                  Instruksi Pembayaran ({PAYMENT_METHOD_LABELS[order.payment_method]})
                </h2>

                <div className="mt-3 grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="space-y-3">
                    {storeInfo?.bank_account_info ? (
                      <div className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 text-xs leading-relaxed text-stone-800 whitespace-pre-line">
                        {storeInfo.bank_account_info}
                      </div>
                    ) : (
                      <p className="text-xs text-stone-600">
                        Info rekening transfer sedang dilengkapi oleh pemilik toko.
                      </p>
                    )}

                    {qrisPublicUrl && order.payment_method === 'qris' && (
                      <div className="rounded-lg border border-stone-200 bg-white p-3 text-center">
                        <img
                          src={qrisPublicUrl}
                          alt="Kode QRIS Bagiz Bakery"
                          referrerPolicy="no-referrer"
                          className="mx-auto max-h-60 rounded object-contain"
                        />
                        <p className="mt-2 text-[11px] text-stone-500">
                          Scan kode QRIS resmi toko di atas sesuai nominal tagihan.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-stone-50 p-4">
                    <div>
                      <p className="text-sm font-bold text-stone-900">Upload Bukti Pembayaran</p>
                      <p className="mt-1 text-xs text-stone-600">
                        Format JPG, PNG, atau WebP (maks. 3 MB).
                      </p>

                      {order.has_payment_proof && (
                        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Bukti pembayaran sudah terunggah.</span>
                        </div>
                      )}
                    </div>

                    <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800">
                      {uploadingProof ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Mengunggah...
                        </>
                      ) : (
                        <>
                          {order.has_payment_proof ? (
                            <FileUp className="h-4 w-4" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          <span>
                            {order.has_payment_proof ? 'Ganti Bukti Pembayaran' : 'Pilih & Unggah Bukti'}
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingProof}
                        onChange={(e) => void handleUploadProof(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </section>
            )}

          {/* Rincian Pesanan */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-stone-900">Detail Pesanan</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-stone-500">Pemesan</p>
                <p className="mt-0.5 font-semibold text-stone-900">
                  {order.customer_name} · {CUSTOMER_TYPE_LABELS[order.customer_type]}
                </p>
                <p className="mt-0.5 tabular-nums text-stone-600">{order.customer_phone}</p>
              </div>
              <div>
                <p className="text-stone-500">Pengambilan / Pengiriman</p>
                <p className="mt-0.5 font-semibold text-stone-900">
                  {FULFILLMENT_LABELS[order.fulfillment_method]}
                </p>
                <p className="mt-0.5 text-stone-600">
                  {formatDateID(order.requested_date)}
                  {order.requested_time_slot ? ` (${order.requested_time_slot})` : ''}
                </p>
                {order.delivery_address && (
                  <p className="mt-0.5 text-stone-600">{order.delivery_address}</p>
                )}
              </div>
            </div>

            {order.customer_notes && (
              <div className="mt-4 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
                <span className="font-semibold">Catatan:</span> {order.customer_notes}
              </div>
            )}

            <div className="mt-5 overflow-x-auto border-t border-stone-200 pt-4">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 pr-3 font-semibold">Produk</th>
                    <th className="py-2 px-3 font-semibold">Tingkat Harga</th>
                    <th className="py-2 px-3 text-right font-semibold">Harga Satuan</th>
                    <th className="py-2 px-3 text-right font-semibold">Qty</th>
                    <th className="py-2 pl-3 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {order.items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="py-2.5 pr-3 font-semibold text-stone-900">
                        {item.product_name_snapshot}
                      </td>
                      <td className="py-2.5 px-3 text-stone-600">
                        {item.price_tier === 'grosir' ? 'Grosir' : 'Eceran'}
                      </td>
                      <td className="tabular-nums py-2.5 px-3 text-right text-stone-700">
                        {formatRupiah(item.unit_price_snapshot)}
                      </td>
                      <td className="tabular-nums py-2.5 px-3 text-right text-stone-700">
                        {item.quantity} {item.unit_label_snapshot}
                      </td>
                      <td className="tabular-nums py-2.5 pl-3 text-right font-semibold text-stone-900">
                        {formatRupiah(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-4">
              <span className="text-sm font-semibold text-stone-700">
                Total ({order.total_items} item)
              </span>
              <span className="tabular-nums text-lg font-extrabold text-stone-900">
                {formatRupiah(order.total_amount)}
              </span>
            </div>

            {waConfirmUrl && (
              <div className="mt-5 border-t border-stone-200 pt-4">
                <a
                  href={waConfirmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  Kirim Konfirmasi ke WhatsApp Bisnis
                </a>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
