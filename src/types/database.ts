export type AvailabilityStatus = 'tersedia' | 'pre_order' | 'habis';
export type CustomerType = 'eceran' | 'reseller' | 'acara';
export type FulfillmentMethod = 'ambil_sendiri' | 'kirim';
export type PaymentMethod = 'tunai' | 'transfer' | 'qris' | 'tempo';
export type PaymentStatus = 'belum_bayar' | 'menunggu_verifikasi' | 'lunas' | 'tempo';
export type OrderStatus =
  | 'menunggu_konfirmasi'
  | 'dikonfirmasi'
  | 'diproduksi'
  | 'siap'
  | 'selesai'
  | 'dibatalkan';
export type PriceTier = 'eceran' | 'grosir';

export interface PublicStoreInfo {
  id: string;
  store_name: string;
  brand_tagline: string | null;
  is_order_open: boolean;
  closed_message: string | null;
  address: string | null;
  opening_hours: string | null;
  business_whatsapp: string | null;
  bank_account_info: string | null;
  qris_image_path: string | null;
  allow_tempo_payment: boolean;
  min_order_qty: number;
  lead_time_hours: number;
  updated_at: string;
}

export interface StoreSettings extends PublicStoreInfo {
  owner_id: string;
}

export interface ProductCategory {
  id: string;
  owner_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  owner_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  unit_label: string;
  retail_price: number;
  wholesale_price: number | null;
  min_wholesale_qty: number | null;
  min_order_qty: number;
  image_path: string | null;
  availability_status: AvailabilityStatus;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  product_categories?: { id: string; name: string } | null;
}

export interface OrderItem {
  id: string;
  order_id?: string;
  product_id: string;
  product_name_snapshot: string;
  unit_label_snapshot: string;
  price_tier: PriceTier;
  unit_price_snapshot: number;
  quantity: number;
  subtotal: number;
}

export interface OrderRecord {
  id: string;
  owner_id: string;
  order_code: string;
  tracking_token: string;
  customer_name: string;
  customer_phone: string;
  customer_type: CustomerType;
  fulfillment_method: FulfillmentMethod;
  delivery_address: string | null;
  requested_date: string;
  requested_time_slot: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  total_items: number;
  total_amount: number;
  customer_notes: string | null;
  owner_notes: string | null;
  payment_proof_path: string | null;
  finance_transaction_id: string | null;
  finance_debt_id: string | null;
  finance_synced_at: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
}

export interface PublicOrderTracking {
  order_code: string;
  tracking_token?: string;
  customer_name: string;
  customer_phone: string;
  customer_type: CustomerType;
  fulfillment_method: FulfillmentMethod;
  delivery_address: string | null;
  requested_date: string;
  requested_time_slot: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  total_items: number;
  total_amount: number;
  customer_notes: string | null;
  has_payment_proof: boolean;
  created_at: string;
  updated_at?: string;
  items: OrderItem[];
}

export interface FinanceWallet {
  id: string;
  name: string;
  scope: string;
  balance?: number;
}

export interface FinanceCategory {
  id: string;
  name: string;
  type: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
