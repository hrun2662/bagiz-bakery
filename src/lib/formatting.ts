import type {
  AvailabilityStatus,
  CustomerType,
  FulfillmentMethod,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductCategory,
} from '../types/database';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  menunggu_konfirmasi: 'Menunggu Konfirmasi',
  dikonfirmasi: 'Dikonfirmasi',
  diproduksi: 'Diproduksi',
  siap: 'Siap Diambil / Dikirim',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  belum_bayar: 'Belum Bayar',
  menunggu_verifikasi: 'Menunggu Verifikasi',
  lunas: 'Lunas',
  tempo: 'Tempo / Piutang',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  transfer: 'Transfer Bank',
  qris: 'QRIS',
  tempo: 'Tempo',
};

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  tersedia: 'Tersedia',
  pre_order: 'Pre-Order',
  habis: 'Habis',
};

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  eceran: 'Eceran',
  reseller: 'Reseller',
  acara: 'Pesanan Acara',
};

export const FULFILLMENT_LABELS: Record<FulfillmentMethod, string> = {
  ambil_sendiri: 'Ambil Sendiri',
  kirim: 'Kirim ke Alamat',
};

export function formatRupiah(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : (value ?? 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  const rounded = Math.round(num);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function slugifyProductName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function normalizeIndonesianPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function formatWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  const normalized = normalizeIndonesianPhone(phone);
  if (normalized.length < 9) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatPriceListText(
  storeName: string,
  products: Product[],
  categories: ProductCategory[],
  generatedLabel?: string,
): string {
  const lines: string[] = [];
  lines.push(`*PRICE LIST RESMI — ${storeName.toUpperCase()}*`);
  if (generatedLabel) {
    lines.push(`Diperbarui: ${generatedLabel}`);
  }
  lines.push('');

  const catMap = new Map<string, string>();
  for (const cat of categories) {
    catMap.set(cat.id, cat.name);
  }

  const grouped = new Map<string, Product[]>();
  for (const prod of products) {
    const catName = (prod.category_id && catMap.get(prod.category_id)) || prod.product_categories?.name || 'Produk Lainnya';
    const list = grouped.get(catName) ?? [];
    list.push(prod);
    grouped.set(catName, list);
  }

  for (const [catName, items] of grouped.entries()) {
    lines.push(`*${catName}*`);
    for (const item of items) {
      const statusSuffix =
        item.availability_status === 'habis'
          ? ' [Habis]'
          : item.availability_status === 'pre_order'
            ? ' [Pre-Order]'
            : '';
      const wholesalePart =
        item.wholesale_price !== null && item.min_wholesale_qty !== null
          ? ` | Grosir: ${formatRupiah(item.wholesale_price)} (min. ${item.min_wholesale_qty} ${item.unit_label})`
          : '';
      lines.push(
        `- ${item.name} (${item.unit_label}): ${formatRupiah(item.retail_price)}${wholesalePart}${statusSuffix}`,
      );
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
