import type { CartItem, OrderRecord, OrderStatus, PriceTier, Product } from '../types/database';

export interface ItemPricingResult {
  tier: PriceTier;
  unitPrice: number;
  subtotal: number;
  retailSubtotal: number;
  savings: number;
  qtyUntilWholesale: number | null;
}

export function computeCartItemPricing(product: Product, quantity: number): ItemPricingResult {
  const safeQty = Math.max(0, Math.floor(quantity));
  const hasWholesale =
    product.wholesale_price !== null &&
    product.min_wholesale_qty !== null &&
    product.wholesale_price > 0 &&
    product.min_wholesale_qty >= 2;

  const isWholesaleActive = hasWholesale && safeQty >= (product.min_wholesale_qty as number);
  const tier: PriceTier = isWholesaleActive ? 'grosir' : 'eceran';
  const unitPrice = isWholesaleActive ? (product.wholesale_price as number) : product.retail_price;
  const subtotal = Math.round(unitPrice * safeQty * 100) / 100;
  const retailSubtotal = Math.round(product.retail_price * safeQty * 100) / 100;
  const savings = Math.max(0, Math.round((retailSubtotal - subtotal) * 100) / 100);
  const qtyUntilWholesale =
    hasWholesale && !isWholesaleActive ? (product.min_wholesale_qty as number) - safeQty : null;

  return {
    tier,
    unitPrice,
    subtotal,
    retailSubtotal,
    savings,
    qtyUntilWholesale,
  };
}

export interface CartSummary {
  totalItems: number;
  totalAmount: number;
  totalSavings: number;
  meetsStoreMinOrder: boolean;
  invalidProductIds: string[];
}

export function computeCartSummary(items: CartItem[], storeMinOrderQty: number): CartSummary {
  let totalItems = 0;
  let totalAmount = 0;
  let totalSavings = 0;
  const invalidProductIds: string[] = [];

  for (const item of items) {
    const qty = Math.floor(item.quantity);
    if (qty < item.product.min_order_qty || item.product.availability_status === 'habis' || !item.product.is_active) {
      invalidProductIds.push(item.product.id);
    }
    const pricing = computeCartItemPricing(item.product, qty);
    totalItems += qty;
    totalAmount += pricing.subtotal;
    totalSavings += pricing.savings;
  }

  return {
    totalItems,
    totalAmount: Math.round(totalAmount * 100) / 100,
    totalSavings: Math.round(totalSavings * 100) / 100,
    meetsStoreMinOrder: totalItems >= Math.max(1, storeMinOrderQty) && totalItems > 0,
    invalidProductIds,
  };
}

export interface ProductionSummaryRow {
  key: string;
  productId: string;
  productName: string;
  unitLabel: string;
  totalQuantity: number;
  retailQuantity: number;
  wholesaleQuantity: number;
  orderCount: number;
}

export function aggregateProductionNeeds(
  orders: OrderRecord[],
  includedStatuses: OrderStatus[],
): ProductionSummaryRow[] {
  const statusSet = new Set<OrderStatus>(includedStatuses);
  const map = new Map<string, ProductionSummaryRow & { orderIds: Set<string> }>();

  for (const order of orders) {
    if (!statusSet.has(order.order_status)) continue;
    for (const item of order.order_items ?? []) {
      const key = `${item.product_id}::${item.unit_label_snapshot}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalQuantity += item.quantity;
        if (item.price_tier === 'grosir') {
          existing.wholesaleQuantity += item.quantity;
        } else {
          existing.retailQuantity += item.quantity;
        }
        existing.orderIds.add(order.id);
      } else {
        map.set(key, {
          key,
          productId: item.product_id,
          productName: item.product_name_snapshot,
          unitLabel: item.unit_label_snapshot,
          totalQuantity: item.quantity,
          retailQuantity: item.price_tier === 'eceran' ? item.quantity : 0,
          wholesaleQuantity: item.price_tier === 'grosir' ? item.quantity : 0,
          orderCount: 1,
          orderIds: new Set([order.id]),
        });
      }
    }
  }

  return Array.from(map.values())
    .map(({ orderIds, ...row }) => ({
      ...row,
      orderCount: orderIds.size,
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName, 'id'));
}
