import type { CartItem, CustomerType, FulfillmentMethod, PaymentMethod, PublicStoreInfo } from '../types/database';
import { getEarliestOrderDateJakarta } from './date';
import { computeCartSummary } from './pricing';

export interface CheckoutFormValues {
  customerName: string;
  customerPhone: string;
  customerType: CustomerType;
  fulfillmentMethod: FulfillmentMethod;
  deliveryAddress: string;
  requestedDate: string;
  requestedTimeSlot: string;
  paymentMethod: PaymentMethod;
  customerNotes: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateCheckoutForm(
  values: CheckoutFormValues,
  cartItems: CartItem[],
  storeInfo: PublicStoreInfo | null,
  now: Date = new Date(),
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!storeInfo) {
    errors.store = 'Informasi toko belum tersedia. Silakan muat ulang halaman.';
    return { valid: false, errors };
  }

  if (!storeInfo.is_order_open) {
    errors.store = storeInfo.closed_message || 'Pemesanan online sedang ditutup sementara oleh pemilik.';
  }

  if (cartItems.length === 0) {
    errors.cart = 'Keranjang belanja masih kosong.';
  } else {
    const summary = computeCartSummary(cartItems, storeInfo.min_order_qty);
    if (summary.invalidProductIds.length > 0) {
      errors.cart = 'Terdapat produk yang habis atau jumlahnya di bawah minimal order produk.';
    } else if (!summary.meetsStoreMinOrder) {
      errors.cart = `Total minimal pemesanan toko adalah ${storeInfo.min_order_qty} item.`;
    }
  }

  if (values.customerName.trim().length < 2) {
    errors.customerName = 'Nama lengkap minimal 2 karakter.';
  }

  const phoneDigits = values.customerPhone.replace(/[^0-9]/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 16) {
    errors.customerPhone = 'Masukkan nomor WhatsApp aktif yang valid (8–16 digit).';
  }

  if (values.fulfillmentMethod === 'kirim' && values.deliveryAddress.trim().length < 5) {
    errors.deliveryAddress = 'Alamat pengiriman wajib diisi lengkap untuk metode kirim.';
  }

  if (!values.requestedDate) {
    errors.requestedDate = 'Tanggal ambil/kirim wajib dipilih.';
  } else {
    const earliest = getEarliestOrderDateJakarta(storeInfo.lead_time_hours, now);
    if (values.requestedDate < earliest) {
      errors.requestedDate =
        storeInfo.lead_time_hours > 0
          ? `Minimal pemesanan ${storeInfo.lead_time_hours} jam sebelumnya (paling cepat ${earliest}).`
          : `Tanggal ambil/kirim minimal hari ini (${earliest}).`;
    }
  }

  if (values.paymentMethod === 'tempo' && !storeInfo.allow_tempo_payment) {
    errors.paymentMethod = 'Metode pembayaran tempo tidak aktif saat ini.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function validateImageFile(
  file: { type: string; size: number; name?: string },
  maxBytes: number,
): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return 'Format file harus JPG, PNG, atau WebP.';
  }
  if (file.size <= 0) {
    return 'File gambar kosong atau tidak terbaca.';
  }
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return `Ukuran file maksimal ${maxMb} MB.`;
  }
  return null;
}

export function buildPaymentProofPath(orderCode: string, mimeType: string, uniqueToken: string): string {
  const cleanCode = orderCode.trim().toUpperCase();
  const ext =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const safeToken = uniqueToken.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanCode}/${safeToken}.${ext}`;
}
