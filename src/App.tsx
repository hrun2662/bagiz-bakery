import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from './components/PublicLayout';
import { AuthProvider } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { usePublicStore } from './hooks/usePublicStore';
import { AdminPortal } from './pages/admin/AdminPortal';
import { CatalogPage } from './pages/public/CatalogPage';
import { CheckoutPage } from './pages/public/CheckoutPage';
import { OrderTrackingPage } from './pages/public/OrderTrackingPage';
import { PriceListPage } from './pages/public/PriceListPage';

function AppRoutes() {
  const { storeInfo, categories, products, loading, error, refetch } = usePublicStore();
  const { syncCartProducts } = useCart();

  useEffect(() => {
    if (products.length > 0) {
      syncCartProducts(products);
    }
  }, [products, syncCartProducts]);

  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicLayout storeInfo={storeInfo}>
            <CatalogPage
              storeInfo={storeInfo}
              categories={categories}
              products={products}
              loading={loading}
              error={error}
              onRetry={refetch}
            />
          </PublicLayout>
        }
      />
      <Route
        path="/price-list"
        element={
          <PublicLayout storeInfo={storeInfo}>
            <PriceListPage
              storeInfo={storeInfo}
              categories={categories}
              products={products}
              loading={loading}
            />
          </PublicLayout>
        }
      />
      <Route
        path="/checkout"
        element={
          <PublicLayout storeInfo={storeInfo}>
            <CheckoutPage storeInfo={storeInfo} />
          </PublicLayout>
        }
      />
      <Route
        path="/lacak"
        element={
          <PublicLayout storeInfo={storeInfo}>
            <OrderTrackingPage storeInfo={storeInfo} />
          </PublicLayout>
        }
      />
      <Route path="/admin/*" element={<AdminPortal />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <AppRoutes />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
