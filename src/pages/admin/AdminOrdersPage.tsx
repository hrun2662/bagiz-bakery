import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  RefreshCw,
  Search,
} from 'lucide-react';
import { OrderDetailModal } from '../../components/admin/OrderDetailModal';
import { OrderStatusLabel, PaymentStatusLabel } from '../../components/StatusBadge';
import { formatDateID, formatDateTimeWIB, getJakartaDateString, getJakartaTomorrowString } from '../../lib/date';
import {
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatRupiah,
} from '../../lib/formatting';
import type { OrderRecord, OrderStatus, PaymentMethod, PaymentStatus } from '../../types/database';

interface AdminOrdersPageProps {
  orders: OrderRecord[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
}

const STATUS_TABS: { id: 'all' | OrderStatus; label: string }[] = [
  { id: 'menunggu_konfirmasi', label: 'Perlu Konfirmasi' },
  { id: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { id: 'diproduksi', label: 'Diproduksi' },
  { id: 'siap', label: 'Siap' },
  { id: 'selesai', label: 'Selesai' },
  { id: 'dibatalkan', label: 'Dibatalkan' },
  { id: 'all', label: 'Semua' },
];

export function AdminOrdersPage({
  orders,
  loading,
  error,
  onRefresh,
}: AdminOrdersPageProps) {
  const [statusTab, setStatusTab] = useState<'all' | OrderStatus>('menunggu_konfirmasi');
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'today' | 'tomorrow' | 'custom'>('all');
  const [customDate, setCustomDate] = useState(getJakartaDateString());
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const todayWib = getJakartaDateString();
  const tomorrowWib = getJakartaTomorrowString();

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      counts[o.order_status] = (counts[o.order_status] ?? 0) + 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusTab !== 'all' && o.order_status !== statusTab) return false;
      if (dateFilterMode === 'today' && o.requested_date !== todayWib) return false;
      if (dateFilterMode === 'tomorrow' && o.requested_date !== tomorrowWib) return false;
      if (dateFilterMode === 'custom' && customDate && o.requested_date !== customDate) return false;
      if (paymentMethodFilter !== 'all' && o.payment_method !== paymentMethodFilter) return false;
      if (paymentStatusFilter !== 'all' && o.payment_status !== paymentStatusFilter) return false;
      if (q) {
        const hay = `${o.order_code} ${o.customer_name} ${o.customer_phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    orders,
    statusTab,
    dateFilterMode,
    todayWib,
    tomorrowWib,
    customDate,
    paymentMethodFilter,
    paymentStatusFilter,
    searchQuery,
  ]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            Inbox Pesanan Masuk
          </h1>
          <p className="text-xs text-stone-500">
            Pesanan pelanggan masuk secara real-time untuk konfirmasi, produksi, dan sinkronisasi keuangan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="no-print flex items-center gap-1.5 overflow-x-auto pb-1">
        {STATUS_TABS.map((tab) => {
          const count = statusCounts[tab.id] ?? 0;
          const active = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-[11px] ${
                  active ? 'bg-amber-800 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Secondary Filters */}
      <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode pesanan atau nama..."
            aria-label="Cari pesanan"
            className="h-9 w-full rounded-lg border border-stone-200 pl-9 pr-3 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 md:col-span-4">
          {(
            [
              { id: 'all', label: 'Semua Tgl' },
              { id: 'today', label: 'Jadwal Hari Ini' },
              { id: 'tomorrow', label: 'Besok' },
              { id: 'custom', label: 'Pilih Tgl' },
            ] as const
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDateFilterMode(d.id)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                dateFilterMode === d.id
                  ? 'border-amber-700 bg-amber-50 text-amber-800'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {d.label}
            </button>
          ))}
          {dateFilterMode === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              aria-label="Tanggal jadwal ambil atau kirim"
              className="h-8 rounded-md border border-stone-200 px-2 text-xs text-stone-900"
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 md:col-span-4">
          <select
            value={paymentMethodFilter}
            onChange={(e) => setPaymentMethodFilter(e.target.value as 'all' | PaymentMethod)}
            aria-label="Filter metode pembayaran"
            className="h-9 rounded-lg border border-stone-200 bg-white px-2.5 text-xs text-stone-800 focus:border-amber-700 focus:outline-none"
          >
            <option value="all">Semua Metode</option>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={paymentStatusFilter}
            onChange={(e) => setPaymentStatusFilter(e.target.value as 'all' | PaymentStatus)}
            aria-label="Filter status pembayaran"
            className="h-9 rounded-lg border border-stone-200 bg-white px-2.5 text-xs text-stone-800 focus:border-amber-700 focus:outline-none"
          >
            <option value="all">Semua Bayar</option>
            {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Orders List / Table */}
      <div className="no-print overflow-hidden rounded-xl border border-stone-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-700">{error}</div>
        ) : orders.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <ClipboardList className="mx-auto h-10 w-10 text-stone-300" />
            <h2 className="mt-3 text-base font-bold text-stone-900">Belum Ada Pesanan Masuk</h2>
            <p className="mt-1 text-xs text-stone-500">
              Pesanan dari portal pelanggan akan langsung muncul di halaman ini secara real-time.
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-stone-800">
              Tidak ada pesanan yang cocok dengan filter aktif.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <th className="px-4 py-3 font-semibold">Kode &amp; Waktu</th>
                  <th className="px-4 py-3 font-semibold">Pemesan</th>
                  <th className="px-4 py-3 font-semibold">Jadwal Ambil/Kirim</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Pembayaran</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-stone-50/80">
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <p className="font-mono font-bold text-stone-900">{order.order_code}</p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        {formatDateTimeWIB(order.created_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-stone-900">{order.customer_name}</p>
                      <p className="mt-0.5 tabular-nums text-[11px] text-stone-500">
                        {order.customer_phone} · {FULFILLMENT_LABELS[order.fulfillment_method]}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <p className="font-semibold text-stone-900">
                        {formatDateID(order.requested_date)}
                      </p>
                      {order.requested_time_slot && (
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          {order.requested_time_slot}
                        </p>
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right align-top whitespace-nowrap">
                      <p className="font-bold text-stone-900">{formatRupiah(order.total_amount)}</p>
                      <p className="mt-0.5 text-[11px] text-stone-500">{order.total_items} item</p>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <PaymentStatusLabel status={order.payment_status} />
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-stone-500">
                        <span>{PAYMENT_METHOD_LABELS[order.payment_method]}</span>
                        {order.finance_synced_at && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                            · <CheckCircle2 className="h-3 w-3" /> Keuangan
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <OrderStatusLabel status={order.order_status} />
                    </td>
                    <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-amber-700" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrderId(null)}
          onUpdated={onRefresh}
        />
      )}
    </div>
  );
}
