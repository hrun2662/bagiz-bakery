import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { getEarliestOrderDateJakarta } from '../../lib/date';
import { formatRupiah } from '../../lib/formatting';
import { computeCartItemPricing, computeCartSummary } from '../../lib/pricing';
import { requireSupabase } from '../../lib/supabase';
import { validateCheckoutForm } from '../../lib/validation';
import type { CustomerType, FulfillmentMethod, PaymentMethod, PublicOrderTracking, PublicStoreInfo } from '../../types/database';

interface CheckoutPageProps {
  storeInfo: PublicStoreInfo | null;
}

const TIME_SLOTS = [
  '07.00 - 09.00 WIB',
  '09.00 - 11.00 WIB',
  '11.00 - 14.00 WIB',
  '14.00 - 17.00 WIB',
];

export function CheckoutPage({ storeInfo }: CheckoutPageProps) {
  const navigate = useNavigate();
  const { items, updateQuantity, removeItem, clearCart } = useCart();
  const { showToast } = useToast();

  const earliestDate = useMemo(
    () => getEarliestOrderDateJakarta(storeInfo?.lead_time_hours ?? 0),
    [storeInfo?.lead_time_hours],
  );

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType>('eceran');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>('ambil_sendiri');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [requestedDate, setRequestedDate] = useState(earliestDate);
  const [requestedTimeSlot, setRequestedTimeSlot] = useState(TIME_SLOTS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer');
  const [customerNotes, setCustomerNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const storeMinQty = storeInfo?.min_order_qty ?? 1;
  const summary = computeCartSummary(items, storeMinQty);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const effectiveDate = requestedDate || earliestDate;
    const validation = validateCheckoutForm(
      {
        customerName,
        customerPhone,
        customerType,
        fulfillmentMethod,
        deliveryAddress,
        requestedDate: effectiveDate,
        requestedTimeSlot,
        paymentMethod,
        customerNotes,
      },
      items,
      storeInfo,
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      const firstErr = Object.values(validation.errors)[0];
      showToast('error', 'Periksa Data Pesanan', firstErr);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const client = requireSupabase();
      const payload = {
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_type: customerType,
        fulfillment_method: fulfillmentMethod,
        delivery_address: fulfillmentMethod === 'kirim' ? deliveryAddress.trim() : null,
        requested_date: effectiveDate,
        requested_time_slot: requestedTimeSlot,
        payment_method: paymentMethod,
        customer_notes: customerNotes.trim() || null,
        items: items.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
        })),
      };

      const { data, error } = await client.rpc('create_public_order', { p_payload: payload });
      if (error) throw error;

      const created = data as PublicOrderTracking & { tracking_token: string };
      clearCart();
      showToast(
        'success',
        'Pesanan Berhasil Dikirim',
        `Kode pesanan Anda: ${created.order_code}`,
      );

      navigate(
        `/lacak?code=${encodeURIComponent(created.order_code)}&token=${encodeURIComponent(created.tracking_token)}`,
        { state: { createdOrder: created } },
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal mengirim pesanan. Silakan coba lagi.';
      showToast('error', 'Pesanan Gagal Dikirim', message);
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-stone-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-400">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-stone-900">Keranjang Pesanan Masih Kosong</h1>
          <p className="mt-1.5 text-sm text-stone-600">
            Tambahkan produk dari katalog terlebih dahulu sebelum melakukan checkout.
          </p>
          <div className="mt-5">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Katalog
          </Link>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-stone-900">
            Checkout Pemesanan Online
          </h1>
        </div>
      </div>

      {errors.store && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errors.store}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Pemesan */}
        <div className="space-y-5 lg:col-span-7">
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-stone-900">1. Data Pemesan</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="customerName" className="block text-xs font-semibold text-stone-700">
                  Nama Lengkap *
                </label>
                <input
                  id="customerName"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Ibu Rina / Toko Berkah"
                  className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="customerPhone" className="block text-xs font-semibold text-stone-700">
                  Nomor WhatsApp Aktif *
                </label>
                <input
                  id="customerPhone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                />
                {errors.customerPhone && (
                  <p className="mt-1 text-xs text-rose-600">{errors.customerPhone}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <span className="block text-xs font-semibold text-stone-700">Tipe Pemesan</span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'eceran', label: 'Eceran' },
                      { id: 'reseller', label: 'Reseller' },
                      { id: 'acara', label: 'Pesanan Acara' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCustomerType(opt.id)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        customerType === opt.id
                          ? 'border-amber-700 bg-amber-50 text-amber-800'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-stone-900">2. Jadwal &amp; Pengambilan</h2>
            <div className="mt-4 space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-700">
                  Metode Pengambilan *
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod('ambil_sendiri')}
                    className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      fulfillmentMethod === 'ambil_sendiri'
                        ? 'border-amber-700 bg-amber-50 text-amber-800'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    Ambil Sendiri di Pabrik / Toko
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod('kirim')}
                    className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      fulfillmentMethod === 'kirim'
                        ? 'border-amber-700 bg-amber-50 text-amber-800'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    Kirim ke Alamat
                  </button>
                </div>
              </div>

              {fulfillmentMethod === 'kirim' && (
                <div>
                  <label htmlFor="deliveryAddress" className="block text-xs font-semibold text-stone-700">
                    Alamat Pengiriman Lengkap *
                  </label>
                  <textarea
                    id="deliveryAddress"
                    rows={3}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Masukkan jalan, nomor rumah/toko, patokan, dan kelurahan/kecamatan..."
                    className="mt-1.5 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                  />
                  {errors.deliveryAddress && (
                    <p className="mt-1 text-xs text-rose-600">{errors.deliveryAddress}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="requestedDate" className="block text-xs font-semibold text-stone-700">
                    Tanggal Ambil / Kirim *
                  </label>
                  <input
                    id="requestedDate"
                    type="date"
                    required
                    min={earliestDate}
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                  />
                  {errors.requestedDate && (
                    <p className="mt-1 text-xs text-rose-600">{errors.requestedDate}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="requestedTimeSlot" className="block text-xs font-semibold text-stone-700">
                    Slot Jam (WIB)
                  </label>
                  <select
                    id="requestedTimeSlot"
                    value={requestedTimeSlot}
                    onChange={(e) => setRequestedTimeSlot(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-stone-900">3. Metode Pembayaran &amp; Catatan</h2>
            <div className="mt-4 space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-700">
                  Pilih Metode Pembayaran *
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      { id: 'transfer', label: 'Transfer Bank', show: true },
                      { id: 'qris', label: 'QRIS', show: true },
                      { id: 'tunai', label: 'Tunai', show: true },
                      {
                        id: 'tempo',
                        label: 'Tempo',
                        show: Boolean(storeInfo?.allow_tempo_payment),
                      },
                    ] as const
                  )
                    .filter((opt) => opt.show)
                    .map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                          paymentMethod === opt.id
                            ? 'border-amber-700 bg-amber-50 text-amber-800'
                            : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                </div>
                {errors.paymentMethod && (
                  <p className="mt-1 text-xs text-rose-600">{errors.paymentMethod}</p>
                )}
              </div>

              <div>
                <label htmlFor="customerNotes" className="block text-xs font-semibold text-stone-700">
                  Catatan Pesanan (Opsional)
                </label>
                <textarea
                  id="customerNotes"
                  rows={2}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Contoh: Kemasan dipisah per 10 pcs, tanpa stiker, dll."
                  className="mt-1.5 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Ringkasan Keranjang */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-stone-900">Ringkasan Pesanan</h2>
            {errors.cart && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {errors.cart}
              </p>
            )}

            <ul className="mt-4 divide-y divide-stone-200">
              {items.map(({ product, quantity }) => {
                const pricing = computeCartItemPricing(product, quantity);
                const canDecrement = quantity > product.min_order_qty;
                return (
                  <li key={product.id} className="py-3.5 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900">{product.name}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          <span className="tabular-nums">{formatRupiah(pricing.unitPrice)}</span> /{' '}
                          {product.unit_label}
                          {pricing.tier === 'grosir' && (
                            <span className="ml-1.5 font-semibold text-emerald-700">
                              · Harga Grosir Aktif
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        aria-label={`Hapus ${product.name}`}
                        className="rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50">
                        <button
                          type="button"
                          disabled={!canDecrement}
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Kurangi ${product.name}`}
                          className="flex h-7 w-7 items-center justify-center text-stone-700 disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="tabular-nums flex h-7 w-10 items-center justify-center border-x border-stone-200 bg-white text-xs font-semibold">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Tambah ${product.name}`}
                          className="flex h-7 w-7 items-center justify-center text-stone-700"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-stone-900">
                        {formatRupiah(pricing.subtotal)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 space-y-2 border-t border-stone-200 pt-4 text-sm">
              {summary.totalSavings > 0 && (
                <div className="flex justify-between text-xs text-emerald-700">
                  <span>Potongan Harga Grosir</span>
                  <span className="tabular-nums font-semibold">
                    -{formatRupiah(summary.totalSavings)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Total Item</span>
                <span className="tabular-nums font-semibold text-stone-900">
                  {summary.totalItems}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-stone-900">
                <span>Total Tagihan</span>
                <span className="tabular-nums">{formatRupiah(summary.totalAmount)}</span>
              </div>
              <p className="text-[11px] text-stone-500">
                Harga dan total tagihan diverifikasi otomatis oleh server saat pesanan disimpan.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !summary.meetsStoreMinOrder || (storeInfo !== null && !storeInfo.is_order_open)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengirim Pesanan...
                </>
              ) : (
                <span>Kirim Pesanan Sekarang</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
