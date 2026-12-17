import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Product, ProductCategory, PublicStoreInfo } from '../types/database';

interface PublicStoreData {
  storeInfo: PublicStoreInfo | null;
  categories: ProductCategory[];
  products: Product[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function usePublicStore(): PublicStoreData {
  const [storeInfo, setStoreInfo] = useState<PublicStoreInfo | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [storeRes, catRes, prodRes] = await Promise.all([
        supabase.rpc('get_public_store_info'),
        supabase
          .from('product_categories')
          .select('id, owner_id, name, sort_order, is_active, created_at')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('products')
          .select(
            'id, owner_id, category_id, name, slug, description, unit_label, retail_price, wholesale_price, min_wholesale_qty, min_order_qty, image_path, availability_status, is_active, is_featured, sort_order, created_at, updated_at, product_categories(id, name)',
          )
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
      ]);

      if (storeRes.error) throw storeRes.error;
      if (catRes.error) throw catRes.error;
      if (prodRes.error) throw prodRes.error;

      const storeRow = Array.isArray(storeRes.data) ? (storeRes.data[0] ?? null) : storeRes.data;
      setStoreInfo(storeRow as PublicStoreInfo | null);
      setCategories((catRes.data ?? []) as ProductCategory[]);

      const normalizedProducts = ((prodRes.data ?? []) as unknown as Product[]).map((p) => ({
        ...p,
        retail_price: Number(p.retail_price),
        wholesale_price: p.wholesale_price !== null ? Number(p.wholesale_price) : null,
        min_wholesale_qty: p.min_wholesale_qty !== null ? Number(p.min_wholesale_qty) : null,
        min_order_qty: Number(p.min_order_qty),
      }));
      setProducts(normalizedProducts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data toko dari Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  return {
    storeInfo,
    categories,
    products,
    loading,
    error,
    refetch: fetchAll,
  };
}
