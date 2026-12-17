import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPriceListText,
  formatRupiah,
  formatWhatsAppUrl,
  slugifyProductName,
} from './formatting';
import { aggregateProductionNeeds, computeCartItemPricing, computeCartSummary } from './pricing';
import {
  formatDateID,
  formatDateTimeWIB,
  getEarliestOrderDateJakarta,
  getJakartaDateString,
} from './date';
import { buildPaymentProofPath, validateCheckoutForm, validateImageFile } from './validation';
import type { OrderRecord, Product, ProductCategory, PublicStoreInfo } from '../types/database';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    owner_id: 'owner-1',
    category_id: 'cat-1',
    name: 'Roti Sobek Cokelat',
    slug: 'roti-sobek-cokelat',
    description: 'Lembut dan manis',
    unit_label: 'box',
    retail_price: 25000,
    wholesale_price: 22000,
    min_wholesale_qty: 10,
    min_order_qty: 1,
    image_path: null,
    availability_status: 'tersedia',
    is_active: true,
    is_featured: false,
    sort_order: 1,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeStore(overrides: Partial<PublicStoreInfo> = {}): PublicStoreInfo {
  return {
    id: 'store-1',
    store_name: 'Bagiz Bakery - Pabrik Roti Bonnita',
    brand_tagline: null,
    is_order_open: true,
    closed_message: null,
    address: 'Jl. Industri No. 1',
    opening_hours: '07.00 - 17.00 WIB',
    business_whatsapp: '081234567890',
    bank_account_info: 'BCA 1234567890',
    qris_image_path: null,
    allow_tempo_payment: false,
    min_order_qty: 1,
    lead_time_hours: 0,
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

test('formatRupiah formats Indonesian currency without decimals', () => {
  assert.equal(formatRupiah(15000), 'Rp 15.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(1250000), 'Rp 1.250.000');
  assert.equal(formatRupiah('4500.4'), 'Rp 4.500');
});

test('slugifyProductName produces clean URL-safe slugs', () => {
  assert.equal(slugifyProductName('Roti Tawar Kupas (Spesial)!'), 'roti-tawar-kupas-spesial');
});

test('formatWhatsAppUrl normalizes 08 Indonesian numbers to 628', () => {
  const url = formatWhatsAppUrl('0812-3456-7890', 'Halo Bagiz');
  assert.equal(url, 'https://wa.me/6281234567890?text=Halo%20Bagiz');
  assert.equal(formatWhatsAppUrl('', 'Halo'), null);
});

test('computeCartItemPricing switches from retail to wholesale at threshold', () => {
  const prod = makeProduct({ retail_price: 25000, wholesale_price: 22000, min_wholesale_qty: 10 });

  const under = computeCartItemPricing(prod, 9);
  assert.equal(under.tier, 'eceran');
  assert.equal(under.unitPrice, 25000);
  assert.equal(under.subtotal, 225000);
  assert.equal(under.qtyUntilWholesale, 1);

  const exact = computeCartItemPricing(prod, 10);
  assert.equal(exact.tier, 'grosir');
  assert.equal(exact.unitPrice, 22000);
  assert.equal(exact.subtotal, 220000);
  assert.equal(exact.savings, 30000);
  assert.equal(exact.qtyUntilWholesale, null);
});

test('computeCartSummary enforces store and product min_order_qty and availability', () => {
  const p1 = makeProduct({ id: 'p1', min_order_qty: 2, availability_status: 'tersedia' });
  const p2 = makeProduct({ id: 'p2', min_order_qty: 1, availability_status: 'habis' });

  const invalid = computeCartSummary(
    [
      { product: p1, quantity: 1 },
      { product: p2, quantity: 2 },
    ],
    5,
  );
  assert.deepEqual(invalid.invalidProductIds, ['p1', 'p2']);
  assert.equal(invalid.meetsStoreMinOrder, false);

  const valid = computeCartSummary([{ product: p1, quantity: 5 }], 5);
  assert.deepEqual(valid.invalidProductIds, []);
  assert.equal(valid.meetsStoreMinOrder, true);
  assert.equal(valid.totalItems, 5);
});

test('aggregateProductionNeeds sums items across selected statuses only', () => {
  const orders: OrderRecord[] = [
    {
      id: 'o1',
      owner_id: 'u1',
      order_code: 'BNT-20261217-AAAA',
      tracking_token: 'tok1',
      customer_name: 'Sari',
      customer_phone: '08123456789',
      customer_type: 'reseller',
      fulfillment_method: 'ambil_sendiri',
      delivery_address: null,
      requested_date: '2026-12-18',
      requested_time_slot: '08.00 - 10.00',
      payment_method: 'transfer',
      payment_status: 'lunas',
      order_status: 'dikonfirmasi',
      total_items: 10,
      total_amount: 220000,
      customer_notes: null,
      owner_notes: null,
      payment_proof_path: null,
      finance_transaction_id: null,
      finance_debt_id: null,
      finance_synced_at: null,
      created_at: '2026-12-17T01:00:00Z',
      updated_at: '2026-12-17T01:00:00Z',
      order_items: [
        {
          id: 'i1',
          product_id: 'p1',
          product_name_snapshot: 'Roti Sobek Cokelat',
          unit_label_snapshot: 'box',
          price_tier: 'grosir',
          unit_price_snapshot: 22000,
          quantity: 10,
          subtotal: 220000,
        },
      ],
    },
    {
      id: 'o2',
      owner_id: 'u1',
      order_code: 'BNT-20261217-BBBB',
      tracking_token: 'tok2',
      customer_name: 'Budi',
      customer_phone: '08123456780',
      customer_type: 'eceran',
      fulfillment_method: 'ambil_sendiri',
      delivery_address: null,
      requested_date: '2026-12-18',
      requested_time_slot: '08.00 - 10.00',
      payment_method: 'tunai',
      payment_status: 'belum_bayar',
      order_status: 'dibatalkan',
      total_items: 4,
      total_amount: 100000,
      customer_notes: null,
      owner_notes: null,
      payment_proof_path: null,
      finance_transaction_id: null,
      finance_debt_id: null,
      finance_synced_at: null,
      created_at: '2026-12-17T02:00:00Z',
      updated_at: '2026-12-17T02:00:00Z',
      order_items: [
        {
          id: 'i2',
          product_id: 'p1',
          product_name_snapshot: 'Roti Sobek Cokelat',
          unit_label_snapshot: 'box',
          price_tier: 'eceran',
          unit_price_snapshot: 25000,
          quantity: 4,
          subtotal: 100000,
        },
      ],
    },
  ];

  const rows = aggregateProductionNeeds(orders, ['dikonfirmasi', 'diproduksi']);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].totalQuantity, 10);
  assert.equal(rows[0].wholesaleQuantity, 10);
  assert.equal(rows[0].retailQuantity, 0);
  assert.equal(rows[0].orderCount, 1);
});

test('Jakarta date helpers compute WIB date and lead time correctly', () => {
  // 2026-12-17T18:00:00Z is 2026-12-18 01:00 WIB
  const utcEvening = new Date('2026-12-17T18:00:00Z');
  assert.equal(getJakartaDateString(utcEvening), '2026-12-18');
  assert.equal(getEarliestOrderDateJakarta(24, utcEvening), '2026-12-19');
  assert.equal(formatDateID('2026-12-18'), 'Jum, 18 Des 2026');
  assert.equal(formatDateTimeWIB('2026-12-17T18:30:00Z'), '18 Des 2026, 01:30 WIB');
});

test('validateCheckoutForm blocks invalid dates, missing address on delivery, and disabled tempo', () => {
  const now = new Date('2026-12-17T03:00:00Z'); // 10:00 WIB on 2026-12-17
  const store = makeStore({ lead_time_hours: 24, allow_tempo_payment: false });
  const prod = makeProduct();

  const res = validateCheckoutForm(
    {
      customerName: 'A',
      customerPhone: '123',
      customerType: 'eceran',
      fulfillmentMethod: 'kirim',
      deliveryAddress: '',
      requestedDate: '2026-12-17',
      requestedTimeSlot: '09.00 - 11.00',
      paymentMethod: 'tempo',
      customerNotes: '',
    },
    [{ product: prod, quantity: 2 }],
    store,
    now,
  );

  assert.equal(res.valid, false);
  assert.ok(res.errors.customerName);
  assert.ok(res.errors.customerPhone);
  assert.ok(res.errors.deliveryAddress);
  assert.ok(res.errors.requestedDate);
  assert.ok(res.errors.paymentMethod);
});

test('validateImageFile and buildPaymentProofPath enforce format, size, and order folder', () => {
  assert.equal(validateImageFile({ type: 'application/pdf', size: 1000 }, 3 * 1024 * 1024) !== null, true);
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 4 * 1024 * 1024 }, 3 * 1024 * 1024) !== null, true);
  assert.equal(validateImageFile({ type: 'image/webp', size: 500000 }, 3 * 1024 * 1024), null);

  assert.equal(
    buildPaymentProofPath('bnt-20261217-ab12', 'image/webp', 'proof-1'),
    'BNT-20261217-AB12/proof-1.webp',
  );
});

test('formatPriceListText formats real DB products grouped by category', () => {
  const categories: ProductCategory[] = [
    { id: 'cat-1', owner_id: 'o1', name: 'Roti Manis', sort_order: 1, is_active: true, created_at: '' },
  ];
  const products = [makeProduct()];
  const text = formatPriceListText('Bagiz Bakery - Pabrik Roti Bonnita', products, categories, '17 Des 2026');
  assert.ok(text.includes('BAGIZ BAKERY - PABRIK ROTI BONNITA'));
  assert.ok(text.includes('Roti Sobek Cokelat'));
  assert.ok(text.includes('Rp 25.000'));
  assert.ok(text.includes('Grosir: Rp 22.000 (min. 10 box)'));
});
