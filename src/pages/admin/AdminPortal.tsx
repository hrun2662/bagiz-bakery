import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { requireSupabase, supabase } from '../../lib/supabase';
import type { OrderRecord } from '../../types/database';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminOrdersPage } from './AdminOrdersPage';
import { AdminProductionPage } from './AdminProductionPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminSettingsPage } from './AdminSettingsPage';

export function AdminPortal() {
  const { user, loading: authLoading } = useAuth();
  const { showToast, playNotificationChime } = useToast();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [chimeEnabled, setChimeEnabled] = useState(true);

  const fetchOrders = useCallback(async () => {
    if (!user || !supabase) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('orders')
        .select('*, order_items(*)')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const normalized = ((data ?? []) as unknown as OrderRecord[]).map((o) => ({
        ...o,
        total_amount: Number(o.total_amount),
        total_items: Number(o.total_items),
        order_items: (o.order_items ?? []).map((item) => ({
          ...item,
          unit_price_snapshot: Number(item.unit_price_snapshot),
          quantity: Number(item.quantity),
          subtotal: Number(item.subtotal),
        })),
      }));
      setOrders(normalized);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : 'Gagal memuat daftar pesanan dari Supabase.',
      );
    } finally {
      setOrdersLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || !supabase) {
      setOrders([]);
      return;
    }

    void fetchOrders();

    const channel = supabase
      .channel(`admin-orders-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `owner_id=eq.${user.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newOrder = payload.new as Partial<OrderRecord>;
            showToast(
              'info',
              'Pesanan Baru Masuk',
              `${newOrder.order_code ?? 'Pesanan'} dari ${newOrder.customer_name ?? 'Pelanggan'}`,
            );
            if (chimeEnabled) {
              playNotificationChime();
            }
          }
          void fetchOrders();
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [user, fetchOrders, showToast, playNotificationChime, chimeEnabled]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 text-stone-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-700" />
        <span className="text-sm font-medium">Memeriksa sesi admin...</span>
      </div>
    );
  }

  if (!user) {
    return <AdminLoginPage />;
  }

  const pendingCount = orders.filter((o) => o.order_status === 'menunggu_konfirmasi').length;

  return (
    <AdminLayout
      pendingCount={pendingCount}
      chimeEnabled={chimeEnabled}
      onToggleChime={() => setChimeEnabled((prev) => !prev)}
    >
      <Routes>
        <Route index element={<Navigate to="pesanan" replace />} />
        <Route
          path="pesanan"
          element={
            <AdminOrdersPage
              orders={orders}
              loading={ordersLoading}
              error={ordersError}
              onRefresh={fetchOrders}
            />
          }
        />
        <Route
          path="produksi"
          element={<AdminProductionPage orders={orders} loading={ordersLoading} />}
        />
        <Route path="produk" element={<AdminProductsPage />} />
        <Route path="pengaturan" element={<AdminSettingsPage />} />
        <Route path="*" element={<Navigate to="pesanan" replace />} />
      </Routes>
    </AdminLayout>
  );
}
