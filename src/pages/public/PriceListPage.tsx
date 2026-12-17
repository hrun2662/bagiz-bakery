import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, FileSpreadsheet, Printer, Search } from 'lucide-react';
import { AvailabilityLabel } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeWIB } from '../../lib/date';
import { formatPriceListText, formatRupiah } from '../../lib/formatting';
import type { Product, ProductCategory, PublicStoreInfo } from '../../types/database';

interface PriceListPageProps {
  storeInfo: PublicStoreInfo | null;
  categories: ProductCategory[];
  products: Product[];
  loading: boolean;
}

export function PriceListPage({ storeInfo, categories, products, loading }: PriceListPageProps) {
  const { showToast } = useToast();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((prod) => {
      if (selectedCategoryId !== 'all' && prod.category_id !== selectedCategoryId) {
        return false;
      }
      if (q) {
        const haystack = `${prod.name} ${prod.unit_label} ${prod.product_categories?.name ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const storeTitle = storeInfo?.store_name || 'Bagiz Bakery — Pabrik Roti Bonnita';
  const printTimestamp = formatDateTimeWIB(new Date().toISOString());

  const handleCopyText = async () => {
    if (filteredProducts.length === 0) return;
    const text = formatPriceListText(storeTitle, filteredProducts, categories, printTimestamp);
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', 'Price list disalin', 'Daftar harga resmi siap ditempel ke WhatsApp atau catatan.');
    } catch {
      showToast('error', 'Gagal menyalin', 'Browser tidak mengizinkan akses clipboard otomatis.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Official Print Kop (hanya muncul saat cetak / Save PDF) */}
      <div className="print-only mb-6 hidden border-b-2 border-stone-800 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-stone-900">
              BAGIZ BAKERY — PABRIK ROTI BONNITA
            </h1>
            <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-stone-700">
              Price List Resmi Produk &amp; Harga Grosir / Reseller
            </p>
            {storeInfo?.address && <p className="mt-1 text-xs text-stone-600">{storeInfo.address}</p>}
            {storeInfo?.opening_hours && (
              <p className="text-xs text-stone-600">Jam Operasional: {storeInfo.opening_hours}</p>
            )}
          </div>
          <div className="text-right text-xs text-stone-600">
            <p className="font-semibold text-stone-800">Tanggal Cetak</p>
            <p className="tabular-nums">{printTimestamp}</p>
          </div>
        </div>
      </div>

      {/* Screen Header & Actions */}
      <div className="no-print flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-xs font-semibold text-amber-700">Daftar Harga Resmi</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-stone-900">
            Price List {storeInfo?.store_name || 'Bagiz Bakery — Roti Bonnita'}
          </h1>
          <p className="mt-1 text-xs text-stone-600">
            Harga eceran dan grosir/reseller diperbarui langsung dari sistem toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={filteredProducts.length === 0}
            onClick={() => void handleCopyText()}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Copy className="h-4 w-4 text-amber-700" />
            Salin Price List (Teks)
          </button>
          <button
            type="button"
            disabled={filteredProducts.length === 0}
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="no-print mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk di price list..."
            aria-label="Cari produk di price list"
            className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              selectedCategoryId === 'all'
                ? 'border-amber-700 bg-amber-700 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            Semua Kategori
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                selectedCategoryId === cat.id
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Price List Table */}
      <div className="mt-5 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-10 w-full animate-pulse rounded bg-stone-100" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-400">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-bold text-stone-900">Price List Belum Tersedia</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-stone-600">
              Katalog produk belum tersedia. Daftar produk dan price list Roti Bonnita sedang disiapkan oleh pemilik.
            </p>
            <div className="no-print mt-5 flex justify-center gap-3">
              <Link
                to="/"
                className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Kembali ke Katalog
              </Link>
              <Link
                to="/admin/produk"
                className="rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Kelola Produk (Admin)
              </Link>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-stone-800">
              Tidak ada item yang sesuai dengan pencarian Anda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Nama Produk</th>
                  <th className="px-4 py-3">Satuan</th>
                  <th className="px-4 py-3 text-right">Harga Eceran</th>
                  <th className="px-4 py-3 text-right">Harga Grosir</th>
                  <th className="px-4 py-3 text-right">Min. Grosir</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredProducts.map((prod) => (
                  <tr key={prod.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 text-xs text-stone-600 whitespace-nowrap">
                      {prod.product_categories?.name || 'Umum'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-stone-900">
                      <div>{prod.name}</div>
                      {prod.min_order_qty > 1 && (
                        <div className="text-[11px] font-normal text-stone-500">
                          Min. order {prod.min_order_qty} {prod.unit_label}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600 whitespace-nowrap">
                      {prod.unit_label}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-stone-900 whitespace-nowrap">
                      {formatRupiah(prod.retail_price)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                      {prod.wholesale_price !== null ? formatRupiah(prod.wholesale_price) : '-'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-xs text-stone-600 whitespace-nowrap">
                      {prod.min_wholesale_qty !== null
                        ? `${prod.min_wholesale_qty} ${prod.unit_label}`
                        : '-'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <AvailabilityLabel status={prod.availability_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filteredProducts.length > 0 && (
        <p className="mt-4 text-xs text-stone-500">
          Catatan: Harga grosir otomatis berlaku apabila jumlah pembelian per varian mencapai minimal grosir. Total akhir diverifikasi otomatis oleh sistem saat checkout.
        </p>
      )}
    </div>
  );
}
