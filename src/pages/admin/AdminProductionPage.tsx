import { useMemo, useState } from 'react';
import { ChefHat, Printer } from 'lucide-react';
import { formatDateID, formatDateTimeWIB, getJakartaDateString, getJakartaTomorrowString } from '../../lib/date';
import { aggregateProductionNeeds } from '../../lib/pricing';
import type { OrderRecord, OrderStatus } from '../../types/database';

interface AdminProductionPageProps {
  orders: OrderRecord[];
  loading: boolean;
}

export function AdminProductionPage({ orders, loading }: AdminProductionPageProps) {
  const todayWib = getJakartaDateString();
  const tomorrowWib = getJakartaTomorrowString();

  const [selectedDate, setSelectedDate] = useState(todayWib);
  const [includePending, setIncludePending] = useState(false);

  const includedStatuses: OrderStatus[] = useMemo(
    () =>
      includePending
        ? ['menunggu_konfirmasi', 'dikonfirmasi', 'diproduksi']
        : ['dikonfirmasi', 'diproduksi'],
    [includePending],
  );

  const ordersForDate = useMemo(
    () => orders.filter((o) => o.requested_date === selectedDate),
    [orders, selectedDate],
  );

  const productionRows = useMemo(
    () => aggregateProductionNeeds(ordersForDate, includedStatuses),
    [ordersForDate, includedStatuses],
  );

  const totalUnits = productionRows.reduce((sum, r) => sum + r.totalQuantity, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Print Kop Produksi */}
      <div className="print-only hidden border-b-2 border-stone-900 pb-3">
        <h1 className="text-lg font-extrabold text-stone-900">
          BAGIZ BAKERY — PABRIK ROTI BONNITA
        </h1>
        <p className="text-xs font-semibold text-stone-700">
          Daftar Kebutuhan Produksi Harian · Jadwal: {formatDateID(selectedDate)}
        </p>
        <p className="text-[11px] text-stone-500">
          Dicetak pada {formatDateTimeWIB(new Date().toISOString())}
        </p>
      </div>

      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            Rekap Kebutuhan Produksi Harian
          </h1>
          <p className="text-xs text-stone-500">
            Akumulasi otomatis varian roti dari pesanan berstatus Dikonfirmasi &amp; Diproduksi.
          </p>
        </div>

        <button
          type="button"
          disabled={productionRows.length === 0}
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
        >
          <Printer className="h-4 w-4" />
          Cetak Daftar Produksi
        </button>
      </div>

      {/* Controls */}
      <div className="no-print flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(todayWib)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              selectedDate === todayWib
                ? 'border-amber-700 bg-amber-700 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            Hari Ini ({formatDateID(todayWib)})
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(tomorrowWib)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              selectedDate === tomorrowWib
                ? 'border-amber-700 bg-amber-700 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            Besok ({formatDateID(tomorrowWib)})
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Pilih tanggal produksi"
            className="h-8 rounded-lg border border-stone-200 px-2.5 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
          <input
            type="checkbox"
            checked={includePending}
            onChange={(e) => setIncludePending(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-700"
          />
          Sertakan &quot;Menunggu Konfirmasi&quot;
        </label>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-stone-100" />
            ))}
          </div>
        ) : productionRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <ChefHat className="mx-auto h-10 w-10 text-stone-300" />
            <h2 className="mt-3 text-base font-bold text-stone-900">
              Belum Ada Jadwal Produksi pada {formatDateID(selectedDate)}
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Pesanan berstatus Dikonfirmasi atau Diproduksi pada tanggal ini akan otomatis terjumlah di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                  <th className="px-4 py-3">Varian Produk</th>
                  <th className="px-4 py-3">Satuan</th>
                  <th className="px-4 py-3 text-right">Qty Eceran</th>
                  <th className="px-4 py-3 text-right">Qty Grosir</th>
                  <th className="px-4 py-3 text-right">Jumlah Pesanan</th>
                  <th className="px-4 py-3 text-right">Total Produksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {productionRows.map((row) => (
                  <tr key={row.key} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-bold text-stone-900">{row.productName}</td>
                    <td className="px-4 py-3 text-xs text-stone-600">{row.unitLabel}</td>
                    <td className="tabular-nums px-4 py-3 text-right text-xs text-stone-600">
                      {row.retailQuantity}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-xs text-stone-600">
                      {row.wholesaleQuantity}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-xs text-stone-600">
                      {row.orderCount} pesanan
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-base font-extrabold text-amber-800">
                      {row.totalQuantity} {row.unitLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-stone-200 bg-stone-50 text-xs font-bold text-stone-900">
                  <td colSpan={5} className="px-4 py-3">
                    Total Keseluruhan Unit ({productionRows.length} varian)
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-sm font-extrabold">
                    {totalUnits} unit
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
