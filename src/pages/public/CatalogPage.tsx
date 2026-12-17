import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  Croissant,
  FileSpreadsheet,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Store,
} from 'lucide-react';
import { ProductPlaceholderImage } from '../../components/ProductPlaceholderImage';
import { AvailabilityLabel } from '../../components/StatusBadge';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatRupiah } from '../../lib/formatting';
import type { AvailabilityStatus, Product, ProductCategory, PublicStoreInfo } from '../../types/database';

interface CatalogPageProps {
  storeInfo: PublicStoreInfo | null;
  categories: ProductCategory[];
  products: Product[];
  loading: boolean;
  error: string | null;
  onRetry: () => Promise<void>;
}

export function CatalogPage({
  storeInfo,
  categories,
  products,
  loading,
  error,
  onRetry,
}: CatalogPageProps) {
  const { items, addItem, openDrawer } = useCart();
  const { showToast } = useToast();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AvailabilityStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.product.id, item.quantity);
    }
    return map;
  }, [items]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((prod) => {
      if (selectedCategoryId !== 'all' && prod.category_id !== selectedCategoryId) {
        return false;
      }
      if (statusFilter !== 'all' && prod.availability_status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = `${prod.name} ${prod.description ?? ''} ${prod.product_categories?.name ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategoryId, statusFilter, searchQuery]);

  const isOrderOpen = storeInfo ? storeInfo.is_order_open : true;

  const handleAddToCart = (product: Product) => {
    if (!isOrderOpen) {
      showToast(
        'error',
        'Pemesanan sedang ditutup',
        storeInfo?.closed_message || 'Silakan coba kembali saat toko buka.',
      );
      return;
    }
    addItem(product);
    showToast('success', 'Ditambahkan ke keranjang', `${product.name} berhasil ditambahkan.`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Store Identity Section */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                <Store className="h-3.5 w-3.5" />
                Pabrik Roti Bonnita
              </span>
              <span aria-hidden="true">·</span>
              {storeInfo ? (
                <span
                  className={`font-semibold ${
                    storeInfo.is_order_open ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {storeInfo.is_order_open ? 'Buka Pesanan Online' : 'Tutup Sementara'}
                </span>
              ) : (
                <span className="text-stone-500">Pemesanan Online Resmi</span>
              )}
            </div>

            <h1 className="mt-2 text-2xl font-bold text-stone-900 text-balance sm:text-3xl">
              {storeInfo?.store_name || 'Bagiz Bakery — Pabrik Roti Bonnita'}
            </h1>

            {storeInfo?.brand_tagline && (
              <p className="mt-1.5 text-sm text-stone-600 sm:text-base">{storeInfo.brand_tagline}</p>
            )}

            {(storeInfo?.address || storeInfo?.opening_hours || (storeInfo && storeInfo.lead_time_hours > 0)) && (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600">
                {storeInfo.address && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-stone-400" />
                    {storeInfo.address}
                  </span>
                )}
                {storeInfo.opening_hours && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-stone-400" />
                    {storeInfo.opening_hours}
                  </span>
                )}
                {storeInfo.lead_time_hours > 0 && (
                  <span className="tabular-nums">
                    Pre-order min. {storeInfo.lead_time_hours} jam sebelumnya
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/price-list"
              className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-amber-700" />
              Lihat Price List Resmi
            </Link>
          </div>
        </div>

        {storeInfo && !storeInfo.is_order_open && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Pemesanan Online Sedang Tutup Sementara</p>
              <p className="mt-0.5 text-xs text-rose-700">
                {storeInfo.closed_message ||
                  'Anda tetap dapat melihat katalog dan price list, namun pengiriman pesanan baru sedang dinonaktifkan sementara.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Search & Filters */}
      <section className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama roti atau produk..."
            aria-label="Cari produk"
            className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white p-1 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Semua Status' },
              { id: 'tersedia', label: 'Tersedia' },
              { id: 'pre_order', label: 'Pre-Order' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === opt.id
                  ? 'bg-amber-700 text-white'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Horizontal Category Filter Bar */}
      {categories.length > 0 && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategoryId === cat.id
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* Main Catalog Area */}
      <section className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="aspect-[4/3] w-full animate-pulse rounded-lg bg-stone-200/70" />
                <div className="mt-4 h-3 w-24 animate-pulse rounded bg-stone-200" />
                <div className="mt-2 h-5 w-3/4 animate-pulse rounded bg-stone-200" />
                <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-stone-200" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" />
            <h2 className="mt-3 text-base font-bold text-stone-900">Gagal Memuat Katalog</h2>
            <p className="mt-1 text-sm text-stone-600">{error}</p>
            <button
              type="button"
              onClick={() => void onRetry()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-400">
              <Croissant className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-bold text-stone-900">Katalog Produk Belum Tersedia</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-stone-600">
              Katalog produk belum tersedia. Daftar produk dan price list Roti Bonnita sedang disiapkan oleh pemilik.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                to="/lacak"
                className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Lacak Pesanan
              </Link>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-stone-800">
              Tidak ada produk yang cocok dengan pencarian atau filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="mt-3 rounded-lg border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const qtyInCart = cartQtyMap.get(product.id) ?? 0;
              const isOutOfStock = product.availability_status === 'habis';
              const disabled = isOutOfStock || !isOrderOpen;
              const categoryName = product.product_categories?.name || 'Produk Roti';

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <ProductPlaceholderImage
                    imagePath={product.image_path}
                    alt={product.name}
                    className="aspect-[4/3] w-full border-b border-stone-100"
                  />

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                      <span className="truncate">
                        {categoryName} <span aria-hidden="true">·</span> {product.unit_label}
                      </span>
                      <AvailabilityLabel status={product.availability_status} />
                    </div>

                    <h2 className="mt-1.5 text-base font-bold text-stone-900">{product.name}</h2>

                    {product.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-auto pt-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <p className="tabular-nums text-lg font-extrabold text-stone-900">
                            {formatRupiah(product.retail_price)}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Harga eceran per {product.unit_label}
                            {product.min_order_qty > 1 ? ` · Min. ${product.min_order_qty}` : ''}
                          </p>
                        </div>
                      </div>

                      {product.wholesale_price !== null && product.min_wholesale_qty !== null && (
                        <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-medium text-emerald-800 tabular-nums">
                          Grosir {formatRupiah(product.wholesale_price)} min. {product.min_wholesale_qty}{' '}
                          {product.unit_label}
                        </p>
                      )}

                      <div className="mt-3.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleAddToCart(product)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
                        >
                          {isOutOfStock ? (
                            <span>Habis</span>
                          ) : !isOrderOpen ? (
                            <span>Pesanan Tutup</span>
                          ) : (
                            <>
                              <Plus className="h-4 w-4" />
                              <span>Keranjang</span>
                            </>
                          )}
                        </button>

                        {qtyInCart > 0 && (
                          <button
                            type="button"
                            onClick={openDrawer}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span className="tabular-nums">{qtyInCart}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
