import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CartItem, Product } from '../types/database';

const CART_STORAGE_KEY = 'bagiz_bakery_cart_v1';

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (product: Product, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  syncCartProducts: (latestProducts: Product[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        item.product &&
        typeof item.product.id === 'string' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => loadStoredCart());
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Abaikan jika storage penuh
    }
  }, [items]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const addItem = useCallback((product: Product, quantity?: number) => {
    if (product.availability_status === 'habis' || !product.is_active) return;
    const initialQty = Math.max(product.min_order_qty, quantity ?? product.min_order_qty);

    setItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { product, quantity: item.quantity + (quantity ?? 1) }
            : item,
        );
      }
      return [...prev, { product, quantity: initialQty }];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((item) => item.product.id !== productId);
      }
      return prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.max(item.product.min_order_qty, Math.floor(quantity)) }
          : item,
      );
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const syncCartProducts = useCallback((latestProducts: Product[]) => {
    if (latestProducts.length === 0) return;
    const prodMap = new Map(latestProducts.map((p) => [p.id, p]));
    setItems((prev) =>
      prev
        .filter((item) => prodMap.has(item.product.id))
        .map((item) => {
          const updated = prodMap.get(item.product.id)!;
          return {
            product: updated,
            quantity: Math.max(updated.min_order_qty, item.quantity),
          };
        }),
    );
  }, []);

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        isDrawerOpen,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        syncCartProducts,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart harus digunakan di dalam CartProvider.');
  }
  return ctx;
}
