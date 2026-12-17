import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatRupiah } from '../lib/formatting';
import { computeCartItemPricing, computeCartSummary } from '../lib/pricing';
import type { PublicStoreInfo } from '../types/database';
import { ProductPlaceholderImage } from './ProductPlaceholderImage';

interface CartDrawerProps {
  storeInfo: PublicStoreInfo | null;
}

export function CartDrawer({ storeInfo }: CartDrawerProps) {
  const { items, isDrawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();

  if (!isDrawerOpen) return null;

  const storeMinQty = storeInfo?.min_order_qty ?? 1;
  const summary = computeCartSummary(items, storeMinQty);

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-stone-900/40 backdrop-blur-[1px]"
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <aside
        aria-label="Keranjang Belanja"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-bold text-stone-900">Keranjang Pesanan</h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Tutup keranjang"
            className="rounded-lg p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-400">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-stone-800">Keranjang masih kosong</p>
              <p className="mt-1 max-w-xs text-xs text-stone-500">
                Pilih produk roti atau kue dari katalog untuk mulai membuat pesanan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-stone-200">
              {items.map(({ product, quantity }) => {
                const pricing = computeCartItemPricing(product, quantity);
                const canDecrement = quantity > product.min_order_qty;

                return (
                  <li key={product.id} className="py-4 first:pt-0">
                    <div className="flex gap-3.5">
                      <ProductPlaceholderImage
                        imagePath={product.image_path}
                        alt={product.name}
                        className="h-16 w-20 shrink-0 rounded-lg border border-stone-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-stone-900">{product.name}</p>
                          <button
                            type="button"
                            onClick={() => removeItem(product.id)}
                            aria-label={`Hapus ${product.name}`}
                            className="rounded p-1 text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                          <span className="tabular-nums font-medium text-stone-800">
                            {formatRupiah(pricing.unitPrice)} / {product.unit_label}
                          </span>
                          {pricing.tier === 'grosir' ? (
                            <span className="font-semibold text-emerald-700">· Harga Grosir Aktif</span>
                          ) : pricing.qtyUntilWholesale !== null ? (
                            <span className="text-amber-700">
                              · Tambah {pricing.qtyUntilWholesale} {product.unit_label} untuk harga grosir
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-3">
                          <div className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50">
                            <button
                              type="button"
                              disabled={!canDecrement}
                              onClick={() => updateQuantity(product.id, quantity - 1)}
                              aria-label={`Kurangi jumlah ${product.name}`}
                              className="flex h-8 w-8 items-center justify-center text-stone-700 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={product.min_order_qty}
                              value={quantity}
                              onChange={(e) => {
                                const val = Number.parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) {
                                  updateQuantity(product.id, val);
                                }
                              }}
                              aria-label={`Jumlah ${product.name}`}
                              className="tabular-nums h-8 w-12 border-x border-stone-200 bg-white text-center text-xs font-semibold text-stone-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, quantity + 1)}
                              aria-label={`Tambah jumlah ${product.name}`}
                              className="flex h-8 w-8 items-center justify-center text-stone-700 transition-colors hover:bg-stone-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <p className="tabular-nums text-sm font-bold text-stone-900">
                            {formatRupiah(pricing.subtotal)}
                          </p>
                        </div>
                        {product.min_order_qty > 1 && (
                          <p className="mt-1 text-[11px] text-stone-500">
                            Minimal order: {product.min_order_qty} {product.unit_label}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-stone-200 bg-stone-50 px-5 py-4">
            {summary.totalSavings > 0 && (
              <div className="mb-2 flex items-center justify-between text-xs text-emerald-700">
                <span>Hemat harga grosir</span>
                <span className="tabular-nums font-semibold">-{formatRupiah(summary.totalSavings)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-600">
                Estimasi Total ({summary.totalItems} item)
              </span>
              <span className="tabular-nums text-lg font-bold text-stone-900">
                {formatRupiah(summary.totalAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-stone-500">
              Total final diverifikasi otomatis oleh server saat pesanan dikirim.
            </p>
            {!summary.meetsStoreMinOrder && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Minimal pemesanan toko adalah {storeMinQty} item. Tambah {storeMinQty - summary.totalItems} item lagi.
              </p>
            )}
            <div className="mt-3.5 flex gap-2.5">
              <Link
                to="/checkout"
                onClick={closeDrawer}
                className="flex flex-1 items-center justify-center rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-800 whitespace-nowrap"
              >
                Lanjut ke Checkout
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
