import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Edit2,
  FolderPlus,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ProductPlaceholderImage } from '../../components/ProductPlaceholderImage';
import { AvailabilityLabel } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatRupiah, slugifyProductName } from '../../lib/formatting';
import { compressImageForUpload } from '../../lib/imageUpload';
import { requireSupabase } from '../../lib/supabase';
import type { AvailabilityStatus, Product, ProductCategory } from '../../types/database';

interface ProductFormState {
  id?: string;
  name: string;
  slug: string;
  category_id: string;
  description: string;
  unit_label: string;
  retail_price: string;
  wholesale_price: string;
  min_wholesale_qty: string;
  min_order_qty: string;
  availability_status: AvailabilityStatus;
  is_active: boolean;
  is_featured: boolean;
  sort_order: string;
  image_path: string | null;
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  name: '',
  slug: '',
  category_id: '',
  description: '',
  unit_label: 'pcs',
  retail_price: '',
  wholesale_price: '',
  min_wholesale_qty: '',
  min_order_qty: '1',
  availability_status: 'tersedia',
  is_active: true,
  is_featured: false,
  sort_order: '0',
  image_path: null,
};

export function AdminProductsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'products' | 'categories'>('products');
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<ProductCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Product modal state
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodForm, setProdForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [savingProd, setSavingProd] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadCatalog = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const client = requireSupabase();
      const [cRes, pRes] = await Promise.all([
        client
          .from('product_categories')
          .select('*')
          .eq('owner_id', user.id)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        client
          .from('products')
          .select('*, product_categories(id, name)')
          .eq('owner_id', user.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false }),
      ]);

      if (cRes.error) throw cRes.error;
      if (pRes.error) throw pRes.error;

      setCategories((cRes.data ?? []) as ProductCategory[]);
      setProducts(
        ((pRes.data ?? []) as unknown as Product[]).map((p) => ({
          ...p,
          retail_price: Number(p.retail_price),
          wholesale_price: p.wholesale_price !== null ? Number(p.wholesale_price) : null,
          min_wholesale_qty: p.min_wholesale_qty !== null ? Number(p.min_wholesale_qty) : null,
          min_order_qty: Number(p.min_order_qty),
        })),
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Memuat Katalog',
        err instanceof Error ? err.message : 'Terjadi kesalahan memuat produk.',
      );
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // --- Category Handlers ---
  const openNewCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatSortOrder(String(categories.length));
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: ProductCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatSortOrder(String(cat.sort_order));
    setCatActive(cat.is_active);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !catName.trim()) return;
    setSavingCat(true);
    try {
      const client = requireSupabase();
      const payload = {
        owner_id: user.id,
        name: catName.trim(),
        sort_order: Number.parseInt(catSortOrder, 10) || 0,
        is_active: catActive,
      };
      if (editingCat) {
        const { error } = await client
          .from('product_categories')
          .update(payload)
          .eq('id', editingCat.id)
          .eq('owner_id', user.id);
        if (error) throw error;
        showToast('success', 'Kategori Diperbarui');
      } else {
        const { error } = await client.from('product_categories').insert(payload);
        if (error) throw error;
        showToast('success', 'Kategori Ditambahkan');
      }
      setCatModalOpen(false);
      await loadCatalog();
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Kategori', err instanceof Error ? err.message : '');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: ProductCategory) => {
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('product_categories')
        .delete()
        .eq('id', cat.id)
        .eq('owner_id', user!.id);
      if (error) throw error;
      showToast('success', 'Kategori Dihapus', `"${cat.name}" dihapus.`);
      await loadCatalog();
    } catch (err) {
      showToast('error', 'Gagal Menghapus Kategori', err instanceof Error ? err.message : '');
    }
  };

  // --- Product Handlers ---
  const openNewProduct = () => {
    setProdForm({
      ...EMPTY_PRODUCT_FORM,
      category_id: categories[0]?.id ?? '',
      sort_order: String(products.length),
    });
    setSlugTouched(false);
    setProdModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setProdForm({
      id: prod.id,
      name: prod.name,
      slug: prod.slug,
      category_id: prod.category_id ?? '',
      description: prod.description ?? '',
      unit_label: prod.unit_label,
      retail_price: String(prod.retail_price),
      wholesale_price: prod.wholesale_price !== null ? String(prod.wholesale_price) : '',
      min_wholesale_qty: prod.min_wholesale_qty !== null ? String(prod.min_wholesale_qty) : '',
      min_order_qty: String(prod.min_order_qty),
      availability_status: prod.availability_status,
      is_active: prod.is_active,
      is_featured: prod.is_featured,
      sort_order: String(prod.sort_order),
      image_path: prod.image_path,
    });
    setSlugTouched(true);
    setProdModalOpen(true);
  };

  const handleUploadProductImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setUploadingImage(true);
    try {
      const client = requireSupabase();
      const { blob, mimeType, ext } = await compressImageForUpload(file, {
        maxWidth: 1200,
        maxHeight: 1200,
        quality: 0.84,
        maxBytes: 5 * 1024 * 1024,
      });

      const baseSlug = slugifyProductName(prodForm.slug || prodForm.name || 'produk');
      const path = `${user.id}/${baseSlug}-${Date.now()}.${ext}`;

      const { error } = await client.storage
        .from('product-images')
        .upload(path, blob, { contentType: mimeType, upsert: false });
      if (error) throw error;

      // Hapus file gambar lama jika ada di folder owner
      if (prodForm.image_path && prodForm.image_path.startsWith(`${user.id}/`)) {
        await client.storage.from('product-images').remove([prodForm.image_path]);
      }

      setProdForm((prev) => ({ ...prev, image_path: path }));
      showToast('success', 'Foto Produk Diunggah');
    } catch (err) {
      showToast('error', 'Gagal Mengunggah Foto', err instanceof Error ? err.message : '');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveProductImage = async () => {
    if (!prodForm.image_path || !user) return;
    try {
      const client = requireSupabase();
      if (prodForm.image_path.startsWith(`${user.id}/`)) {
        await client.storage.from('product-images').remove([prodForm.image_path]);
      }
      setProdForm((prev) => ({ ...prev, image_path: null }));
      showToast('info', 'Foto dihapus dari formulir', 'Klik Simpan Produk untuk menerapkan.');
    } catch (err) {
      showToast('error', 'Gagal menghapus foto', err instanceof Error ? err.message : '');
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const retail = Number(prodForm.retail_price);
    const hasWholesalePrice = prodForm.wholesale_price.trim() !== '';
    const hasMinWholesaleQty = prodForm.min_wholesale_qty.trim() !== '';

    if (!prodForm.name.trim() || !prodForm.unit_label.trim()) {
      showToast('error', 'Data Produk Kurang', 'Nama produk dan satuan wajib diisi.');
      return;
    }
    if (!Number.isFinite(retail) || retail <= 0) {
      showToast('error', 'Harga Eceran Tidak Valid', 'Harga eceran harus lebih dari 0.');
      return;
    }
    if (hasWholesalePrice !== hasMinWholesaleQty) {
      showToast(
        'error',
        'Data Grosir Tidak Lengkap',
        'Harga grosir dan minimal kuantitas grosir harus diisi keduanya atau dikosongkan keduanya.',
      );
      return;
    }

    const wholesale = hasWholesalePrice ? Number(prodForm.wholesale_price) : null;
    const minWholesale = hasMinWholesaleQty ? Number.parseInt(prodForm.min_wholesale_qty, 10) : null;

    if (wholesale !== null && (wholesale <= 0 || wholesale > retail)) {
      showToast(
        'error',
        'Harga Grosir Tidak Valid',
        'Harga grosir harus lebih dari 0 dan tidak melebihi harga eceran.',
      );
      return;
    }
    if (minWholesale !== null && (!Number.isFinite(minWholesale) || minWholesale < 2)) {
      showToast('error', 'Minimal Grosir Tidak Valid', 'Minimal pembelian grosir minimal 2.');
      return;
    }

    const minOrder = Math.max(1, Number.parseInt(prodForm.min_order_qty, 10) || 1);
    const cleanSlug =
      slugifyProductName(prodForm.slug || prodForm.name) || `produk-${Date.now()}`;

    setSavingProd(true);
    try {
      const client = requireSupabase();
      const payload = {
        owner_id: user.id,
        category_id: prodForm.category_id || null,
        name: prodForm.name.trim(),
        slug: cleanSlug,
        description: prodForm.description.trim() || null,
        unit_label: prodForm.unit_label.trim(),
        retail_price: retail,
        wholesale_price: wholesale,
        min_wholesale_qty: minWholesale,
        min_order_qty: minOrder,
        image_path: prodForm.image_path,
        availability_status: prodForm.availability_status,
        is_active: prodForm.is_active,
        is_featured: prodForm.is_featured,
        sort_order: Number.parseInt(prodForm.sort_order, 10) || 0,
      };

      if (prodForm.id) {
        const { error } = await client
          .from('products')
          .update(payload)
          .eq('id', prodForm.id)
          .eq('owner_id', user.id);
        if (error) throw error;
        showToast('success', 'Produk Diperbarui');
      } else {
        const { error } = await client.from('products').insert(payload);
        if (error) throw error;
        showToast('success', 'Produk Ditambahkan');
      }

      setProdModalOpen(false);
      await loadCatalog();
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Produk', err instanceof Error ? err.message : '');
    } finally {
      setSavingProd(false);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('products')
        .delete()
        .eq('id', prod.id)
        .eq('owner_id', user!.id);
      if (error) {
        if (error.message.includes('violates foreign key constraint')) {
          throw new Error(
            'Produk sudah pernah dipesan pelanggan sehingga tidak dapat dihapus. Nonaktifkan status "Aktif" agar tidak tampil di katalog.',
          );
        }
        throw error;
      }
      if (prod.image_path && prod.image_path.startsWith(`${user!.id}/`)) {
        await client.storage.from('product-images').remove([prod.image_path]);
      }
      showToast('success', 'Produk Dihapus');
      await loadCatalog();
    } catch (err) {
      showToast('error', 'Tidak Dapat Menghapus', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            Manajemen Katalog &amp; Harga
          </h1>
          <p className="text-xs text-stone-500">
            Kelola produk Roti Bonnita, harga eceran &amp; grosir, ketersediaan, serta kategori.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewCategory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <FolderPlus className="h-4 w-4 text-amber-700" />
            Tambah Kategori
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
          >
            <Plus className="h-4 w-4" />
            Tambah Produk
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white p-1 self-start w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            activeTab === 'products' ? 'bg-amber-700 text-white' : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          Daftar Produk ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            activeTab === 'categories'
              ? 'bg-amber-700 text-white'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          Kategori ({categories.length})
        </button>
      </div>

      {activeTab === 'products' ? (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded bg-stone-100" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Package className="mx-auto h-10 w-10 text-stone-300" />
              <h2 className="mt-3 text-base font-bold text-stone-900">Belum Ada Produk</h2>
              <p className="mt-1 text-xs text-stone-500">
                Mulai tambahkan produk Roti Bonnita agar tampil di katalog publik dan price list resmi.
              </p>
              <button
                type="button"
                onClick={openNewProduct}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <Plus className="h-4 w-4" />
                Tambah Produk Pertama
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                    <th className="px-4 py-3 font-semibold">Produk</th>
                    <th className="px-4 py-3 font-semibold">Kategori</th>
                    <th className="px-4 py-3 text-right font-semibold">Eceran</th>
                    <th className="px-4 py-3 text-right font-semibold">Grosir</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {products.map((prod) => (
                    <tr key={prod.id} className="hover:bg-stone-50/80">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ProductPlaceholderImage
                            imagePath={prod.image_path}
                            alt={prod.name}
                            className="h-11 w-14 shrink-0 rounded-md border border-stone-200"
                          />
                          <div>
                            <p className="font-bold text-stone-900">{prod.name}</p>
                            <p className="text-[11px] text-stone-500">
                              Satuan: {prod.unit_label} · Min. {prod.min_order_qty}
                              {!prod.is_active ? ' · Nonaktif' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-stone-600">
                        {prod.product_categories?.name || '-'}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-stone-900 whitespace-nowrap">
                        {formatRupiah(prod.retail_price)}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-stone-700 whitespace-nowrap">
                        {prod.wholesale_price !== null
                          ? `${formatRupiah(prod.wholesale_price)} (min. ${prod.min_wholesale_qty})`
                          : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <AvailabilityLabel status={prod.availability_status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProduct(prod)}
                            aria-label={`Edit ${prod.name}`}
                            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-700 hover:bg-stone-100"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(prod)}
                            aria-label={`Hapus ${prod.name}`}
                            className="rounded-lg border border-stone-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          {categories.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-stone-800">Belum ada kategori produk.</p>
              <button
                type="button"
                onClick={openNewCategory}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <FolderPlus className="h-4 w-4" />
                Buat Kategori
              </button>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <th className="px-4 py-3 font-semibold">Nama Kategori</th>
                  <th className="px-4 py-3 text-right font-semibold">Urutan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-bold text-stone-900">{cat.name}</td>
                    <td className="tabular-nums px-4 py-3 text-right text-stone-600">
                      {cat.sort_order}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-semibold ${
                          cat.is_active ? 'text-emerald-700' : 'text-stone-500'
                        }`}
                      >
                        {cat.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          aria-label={`Edit kategori ${cat.name}`}
                          className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-700 hover:bg-stone-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat)}
                          aria-label={`Hapus kategori ${cat.name}`}
                          className="rounded-lg border border-stone-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-stone-900/50"
            onClick={() => setCatModalOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-xl border border-stone-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">
                {editingCat ? 'Edit Kategori' : 'Tambah Kategori'}
              </h2>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                aria-label="Tutup modal kategori"
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveCategory(e)} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="catName" className="block text-xs font-semibold text-stone-700">
                  Nama Kategori *
                </label>
                <input
                  id="catName"
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Contoh: Roti Manis"
                  className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="catSort" className="block text-xs font-semibold text-stone-700">
                  Urutan Tampil
                </label>
                <input
                  id="catSort"
                  type="number"
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 text-amber-700"
                />
                Tampilkan di katalog publik
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-lg border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {savingCat && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-stone-900/50"
            onClick={() => setProdModalOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-stone-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-bold text-stone-900">
                {prodForm.id ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                aria-label="Tutup modal produk"
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveProduct(e)} className="mt-4 space-y-4">
              {/* Foto Produk */}
              <div className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:flex-row sm:items-center">
                <ProductPlaceholderImage
                  imagePath={prodForm.image_path}
                  alt={prodForm.name || 'Preview Produk'}
                  className="h-24 w-32 shrink-0 rounded-lg border border-stone-200"
                />
                <div className="space-y-2">
                  <p className="text-xs font-bold text-stone-800">Foto Asli Produk</p>
                  <p className="text-[11px] text-stone-500">
                    JPG, PNG, atau WebP (dikompres otomatis sebelum unggah ke Supabase Storage).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800">
                      {uploadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>{prodForm.image_path ? 'Ganti Foto' : 'Unggah Foto'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={(e) => void handleUploadProductImage(e)}
                        className="sr-only"
                      />
                    </label>
                    {prodForm.image_path && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveProductImage()}
                        className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="prodName" className="block text-xs font-semibold text-stone-700">
                    Nama Produk *
                  </label>
                  <input
                    id="prodName"
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setProdForm((prev) => ({
                        ...prev,
                        name: nextName,
                        slug: slugTouched ? prev.slug : slugifyProductName(nextName),
                      }));
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodSlug" className="block text-xs font-semibold text-stone-700">
                    Slug URL *
                  </label>
                  <input
                    id="prodSlug"
                    type="text"
                    required
                    value={prodForm.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setProdForm((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 font-mono text-xs focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodCategory" className="block text-xs font-semibold text-stone-700">
                    Kategori
                  </label>
                  <select
                    id="prodCategory"
                    value={prodForm.category_id}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, category_id: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm focus:border-amber-700 focus:outline-none"
                  >
                    <option value="">Tanpa Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prodUnit" className="block text-xs font-semibold text-stone-700">
                    Satuan Produk * (pcs / pack / box)
                  </label>
                  <input
                    id="prodUnit"
                    type="text"
                    required
                    value={prodForm.unit_label}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, unit_label: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodRetail" className="block text-xs font-semibold text-stone-700">
                    Harga Eceran (Rp) *
                  </label>
                  <input
                    id="prodRetail"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={prodForm.retail_price}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, retail_price: e.target.value }))}
                    className="tabular-nums mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodMinOrder" className="block text-xs font-semibold text-stone-700">
                    Minimal Order Produk
                  </label>
                  <input
                    id="prodMinOrder"
                    type="number"
                    min="1"
                    required
                    value={prodForm.min_order_qty}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, min_order_qty: e.target.value }))}
                    className="tabular-nums mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodWholesale" className="block text-xs font-semibold text-stone-700">
                    Harga Grosir (Rp, Opsional)
                  </label>
                  <input
                    id="prodWholesale"
                    type="number"
                    min="1"
                    step="1"
                    value={prodForm.wholesale_price}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, wholesale_price: e.target.value }))}
                    placeholder="Kosongkan jika tidak ada"
                    className="tabular-nums mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodMinWholesale" className="block text-xs font-semibold text-stone-700">
                    Min. Qty Grosir (Min. 2, Opsional)
                  </label>
                  <input
                    id="prodMinWholesale"
                    type="number"
                    min="2"
                    value={prodForm.min_wholesale_qty}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, min_wholesale_qty: e.target.value }))
                    }
                    placeholder="Wajib jika harga grosir diisi"
                    className="tabular-nums mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prodStatus" className="block text-xs font-semibold text-stone-700">
                    Status Ketersediaan
                  </label>
                  <select
                    id="prodStatus"
                    value={prodForm.availability_status}
                    onChange={(e) =>
                      setProdForm((prev) => ({
                        ...prev,
                        availability_status: e.target.value as AvailabilityStatus,
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm focus:border-amber-700 focus:outline-none"
                  >
                    <option value="tersedia">Tersedia</option>
                    <option value="pre_order">Pre-Order</option>
                    <option value="habis">Habis</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prodSort" className="block text-xs font-semibold text-stone-700">
                    Urutan Tampil
                  </label>
                  <input
                    id="prodSort"
                    type="number"
                    value={prodForm.sort_order}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, sort_order: e.target.value }))}
                    className="tabular-nums mt-1 h-10 w-full rounded-lg border border-stone-200 px-3 text-sm focus:border-amber-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prodDesc" className="block text-xs font-semibold text-stone-700">
                  Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  id="prodDesc"
                  rows={2}
                  value={prodForm.description}
                  onChange={(e) => setProdForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
                  <input
                    type="checkbox"
                    checked={prodForm.is_active}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                    className="h-4 w-4 rounded border-stone-300 text-amber-700"
                  />
                  Produk Aktif (Tampil di Katalog &amp; Price List)
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
                  <input
                    type="checkbox"
                    checked={prodForm.is_featured}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, is_featured: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-stone-300 text-amber-700"
                  />
                  Tandai Produk Unggulan
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={() => setProdModalOpen(false)}
                  className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProd || uploadingImage}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {savingProd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
