-- ============================================================================
-- Bagiz Bakery (Pabrik Roti Bonnita)
-- Migrasi Modul Pemesanan Online, Katalog Produk, Price List, & Sinkronisasi
-- Jalankan file ini di Supabase SQL Editor SETELAH supabase/schema.sql
-- Idempoten & aman dijalankan ulang.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Helper Trigger updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1b. Tabel Keuangan Dasar (Aman jika schema.sql sudah ada maupun belum dijalankan)
CREATE TABLE IF NOT EXISTS public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'usaha' CHECK (scope IN ('usaha', 'pribadi')),
  balance NUMERIC(15,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('usaha_masuk', 'usaha_keluar', 'pribadi_masuk', 'pribadi_keluar')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('usaha_masuk', 'usaha_keluar', 'pribadi_masuk', 'pribadi_keluar')),
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  description TEXT,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source TEXT,
  external_order_id TEXT,
  contact_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.debts_receivables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('hutang', 'piutang')),
  counterparty_name TEXT NOT NULL,
  description TEXT,
  total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount > 0),
  paid_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'belum_lunas' CHECK (status IN ('belum_lunas', 'sebagian', 'lunas')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Pastikan RLS aktif & policy owner tersedia pada tabel keuangan jika belum ada
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts_receivables ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'wallets') THEN
    CREATE POLICY "Owner manages wallets" ON public.wallets
      FOR ALL TO authenticated
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'categories') THEN
    CREATE POLICY "Owner manages categories" ON public.categories
      FOR ALL TO authenticated
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'transactions') THEN
    CREATE POLICY "Owner manages transactions" ON public.transactions
      FOR ALL TO authenticated
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'debts_receivables') THEN
    CREATE POLICY "Owner manages debts_receivables" ON public.debts_receivables
      FOR ALL TO authenticated
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END
$$;

-- 2. Tabel store_settings (Identitas & Aturan Pemesanan Toko)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL DEFAULT 'Bagiz Bakery - Pabrik Roti Bonnita',
  brand_tagline TEXT,
  is_order_open BOOLEAN NOT NULL DEFAULT true,
  closed_message TEXT,
  address TEXT,
  opening_hours TEXT,
  business_whatsapp TEXT,
  bank_account_info TEXT,
  qris_image_path TEXT,
  allow_tempo_payment BOOLEAN NOT NULL DEFAULT false,
  min_order_qty INT NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
  lead_time_hours INT NOT NULL DEFAULT 0 CHECK (lead_time_hours >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_store_settings_updated_at ON public.store_settings;
CREATE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Tabel product_categories (Kategori Roti/Produk)
CREATE TABLE IF NOT EXISTS public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_categories_owner_sort
  ON public.product_categories (owner_id, is_active, sort_order, name);

-- 4. Tabel products (Katalog Produk & Price List Bertingkat)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  unit_label TEXT NOT NULL,
  retail_price NUMERIC(15,2) NOT NULL CHECK (retail_price > 0),
  wholesale_price NUMERIC(15,2) CHECK (
    wholesale_price IS NULL OR (wholesale_price > 0 AND wholesale_price <= retail_price)
  ),
  min_wholesale_qty INT CHECK (min_wholesale_qty IS NULL OR min_wholesale_qty >= 2),
  min_order_qty INT NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
  image_path TEXT,
  availability_status TEXT NOT NULL DEFAULT 'tersedia'
    CHECK (availability_status IN ('tersedia', 'pre_order', 'habis')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT products_wholesale_pair_check CHECK (
    (wholesale_price IS NULL AND min_wholesale_qty IS NULL)
    OR (wholesale_price IS NOT NULL AND min_wholesale_qty IS NOT NULL)
  ),
  CONSTRAINT products_owner_slug_unique UNIQUE (owner_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_products_public_catalog
  ON public.products (is_active, category_id, sort_order, name);

CREATE INDEX IF NOT EXISTS idx_products_owner
  ON public.products (owner_id, sort_order, created_at DESC);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Tabel orders (Antrean Pesanan Terpusat)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_code TEXT UNIQUE NOT NULL,
  tracking_token TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_type TEXT NOT NULL DEFAULT 'eceran'
    CHECK (customer_type IN ('eceran', 'reseller', 'acara')),
  fulfillment_method TEXT NOT NULL
    CHECK (fulfillment_method IN ('ambil_sendiri', 'kirim')),
  delivery_address TEXT,
  requested_date DATE NOT NULL,
  requested_time_slot TEXT,
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('tunai', 'transfer', 'qris', 'tempo')),
  payment_status TEXT NOT NULL DEFAULT 'belum_bayar'
    CHECK (payment_status IN ('belum_bayar', 'menunggu_verifikasi', 'lunas', 'tempo')),
  order_status TEXT NOT NULL DEFAULT 'menunggu_konfirmasi'
    CHECK (order_status IN ('menunggu_konfirmasi', 'dikonfirmasi', 'diproduksi', 'siap', 'selesai', 'dibatalkan')),
  total_items INT NOT NULL CHECK (total_items > 0),
  total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount > 0),
  customer_notes TEXT,
  owner_notes TEXT,
  payment_proof_path TEXT,
  finance_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  finance_debt_id UUID REFERENCES public.debts_receivables(id) ON DELETE SET NULL,
  finance_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_owner_status_date
  ON public.orders (owner_id, order_status, requested_date, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_code_token
  ON public.orders (order_code, tracking_token);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Tabel order_items (Snapshot Item Pesanan)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL,
  unit_label_snapshot TEXT NOT NULL,
  price_tier TEXT NOT NULL CHECK (price_tier IN ('eceran', 'grosir')),
  unit_price_snapshot NUMERIC(15,2) NOT NULL CHECK (unit_price_snapshot > 0),
  quantity INT NOT NULL CHECK (quantity > 0),
  subtotal NUMERIC(15,2) NOT NULL CHECK (subtotal > 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

-- 7. Integrasi Anti-Duplikasi pada Tabel Keuangan (transactions)
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS external_order_id TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS contact_name TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_external_order_unique
  ON public.transactions (user_id, external_order_id)
  WHERE external_order_id IS NOT NULL;

-- ============================================================================
-- 8. Row Level Security (RLS) Ketat — Zero-Trust
-- ============================================================================
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- store_settings: hanya owner terautentikasi (publik wajib lewat RPC get_public_store_info)
DROP POLICY IF EXISTS "Owner manages store_settings" ON public.store_settings;
CREATE POLICY "Owner manages store_settings"
  ON public.store_settings
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- product_categories: publik hanya boleh baca kategori aktif; owner penuh
DROP POLICY IF EXISTS "Public reads active product_categories" ON public.product_categories;
CREATE POLICY "Public reads active product_categories"
  ON public.product_categories
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Owner manages product_categories" ON public.product_categories;
CREATE POLICY "Owner manages product_categories"
  ON public.product_categories
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- products: publik hanya boleh baca produk aktif; owner penuh
DROP POLICY IF EXISTS "Public reads active products" ON public.products;
CREATE POLICY "Public reads active products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Owner manages products" ON public.products;
CREATE POLICY "Owner manages products"
  ON public.products
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- orders: TIDAK ADA akses SELECT/INSERT/UPDATE/DELETE publik (hanya owner via auth.uid())
DROP POLICY IF EXISTS "Owner selects orders" ON public.orders;
CREATE POLICY "Owner selects orders"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner updates orders" ON public.orders;
CREATE POLICY "Owner updates orders"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner deletes orders" ON public.orders;
CREATE POLICY "Owner deletes orders"
  ON public.orders
  FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- order_items: TIDAK ADA akses publik (hanya owner via orders.owner_id)
DROP POLICY IF EXISTS "Owner manages order_items" ON public.order_items;
CREATE POLICY "Owner manages order_items"
  ON public.order_items
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- 9. Fungsi RPC SECURITY DEFINER
-- ============================================================================

-- 9a. get_public_store_info(): mengembalikan info toko publik tanpa owner_id
CREATE OR REPLACE FUNCTION public.get_public_store_info()
RETURNS TABLE (
  id UUID,
  store_name TEXT,
  brand_tagline TEXT,
  is_order_open BOOLEAN,
  closed_message TEXT,
  address TEXT,
  opening_hours TEXT,
  business_whatsapp TEXT,
  bank_account_info TEXT,
  qris_image_path TEXT,
  allow_tempo_payment BOOLEAN,
  min_order_qty INT,
  lead_time_hours INT,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.store_name,
    s.brand_tagline,
    s.is_order_open,
    s.closed_message,
    s.address,
    s.opening_hours,
    s.business_whatsapp,
    s.bank_account_info,
    s.qris_image_path,
    s.allow_tempo_payment,
    s.min_order_qty,
    s.lead_time_hours,
    s.updated_at
  FROM public.store_settings s
  ORDER BY s.updated_at DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_store_info() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_store_info() TO anon, authenticated;

-- 9b. create_public_order(p_payload JSONB): hitung ulang harga & validasi murni di server
CREATE OR REPLACE FUNCTION public.create_public_order(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_store public.store_settings%ROWTYPE;
  v_customer_name TEXT;
  v_customer_phone TEXT;
  v_customer_type TEXT;
  v_fulfillment_method TEXT;
  v_delivery_address TEXT;
  v_requested_date DATE;
  v_requested_time_slot TEXT;
  v_payment_method TEXT;
  v_customer_notes TEXT;
  v_items JSONB;
  v_raw_elem JSONB;
  v_agg RECORD;
  v_product public.products%ROWTYPE;
  v_price_tier TEXT;
  v_unit_price NUMERIC(15,2);
  v_subtotal NUMERIC(15,2);
  v_total_items INT := 0;
  v_total_amount NUMERIC(15,2) := 0;
  v_earliest_date DATE;
  v_order_id UUID;
  v_order_code TEXT;
  v_tracking_token TEXT;
  v_payment_status TEXT;
  v_date_prefix TEXT;
  v_attempt INT := 0;
  v_saved_items JSONB := '[]'::JSONB;
BEGIN
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Payload pesanan tidak valid.';
  END IF;

  SELECT * INTO v_store
  FROM public.store_settings
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengaturan toko belum dikonfigurasi oleh pemilik.';
  END IF;

  IF v_store.is_order_open IS DISTINCT FROM true THEN
    RAISE EXCEPTION '%', COALESCE(NULLIF(trim(v_store.closed_message), ''), 'Pemesanan online sedang ditutup sementara.');
  END IF;

  v_customer_name := trim(COALESCE(p_payload->>'customer_name', ''));
  v_customer_phone := trim(COALESCE(p_payload->>'customer_phone', ''));
  v_customer_type := COALESCE(NULLIF(trim(p_payload->>'customer_type'), ''), 'eceran');
  v_fulfillment_method := trim(COALESCE(p_payload->>'fulfillment_method', ''));
  v_delivery_address := NULLIF(trim(COALESCE(p_payload->>'delivery_address', '')), '');
  v_requested_time_slot := NULLIF(trim(COALESCE(p_payload->>'requested_time_slot', '')), '');
  v_payment_method := trim(COALESCE(p_payload->>'payment_method', ''));
  v_customer_notes := NULLIF(trim(COALESCE(p_payload->>'customer_notes', '')), '');
  v_items := p_payload->'items';

  IF length(v_customer_name) < 2 THEN
    RAISE EXCEPTION 'Nama pemesan wajib diisi.';
  END IF;

  IF length(regexp_replace(v_customer_phone, '[^0-9]', '', 'g')) < 8 THEN
    RAISE EXCEPTION 'Nomor WhatsApp tidak valid.';
  END IF;

  IF v_customer_type NOT IN ('eceran', 'reseller', 'acara') THEN
    RAISE EXCEPTION 'Tipe pemesan tidak valid.';
  END IF;

  IF v_fulfillment_method NOT IN ('ambil_sendiri', 'kirim') THEN
    RAISE EXCEPTION 'Metode pengambilan/pengiriman tidak valid.';
  END IF;

  IF v_fulfillment_method = 'kirim' AND v_delivery_address IS NULL THEN
    RAISE EXCEPTION 'Alamat pengiriman wajib diisi untuk metode kirim.';
  END IF;

  BEGIN
    v_requested_date := (p_payload->>'requested_date')::DATE;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Tanggal ambil/kirim tidak valid.';
  END;

  IF v_requested_date IS NULL THEN
    RAISE EXCEPTION 'Tanggal ambil/kirim wajib dipilih.';
  END IF;

  v_earliest_date := ((now() AT TIME ZONE 'Asia/Jakarta') + make_interval(hours => v_store.lead_time_hours))::DATE;
  IF v_requested_date < v_earliest_date THEN
    RAISE EXCEPTION 'Tanggal paling cepat untuk pemesanan adalah %.', to_char(v_earliest_date, 'DD-MM-YYYY');
  END IF;

  IF v_payment_method NOT IN ('tunai', 'transfer', 'qris', 'tempo') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  IF v_payment_method = 'tempo' AND v_store.allow_tempo_payment IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Pembayaran tempo tidak diaktifkan oleh pemilik toko.';
  END IF;

  IF v_items IS NULL OR jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang pesanan tidak boleh kosong.';
  END IF;

  -- Validasi tiap elemen mentah agar tidak ada quantity <= 0
  FOR v_raw_elem IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    IF (v_raw_elem->>'product_id') IS NULL OR COALESCE((v_raw_elem->>'quantity')::INT, 0) <= 0 THEN
      RAISE EXCEPTION 'Data item pesanan tidak valid.';
    END IF;
  END LOOP;

  -- Generate order_code unik & tracking_token kriptografis
  v_date_prefix := 'BNT-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-';
  v_tracking_token := encode(gen_random_bytes(16), 'hex');
  v_payment_status := CASE WHEN v_payment_method = 'tempo' THEN 'tempo' ELSE 'belum_bayar' END;

  LOOP
    v_attempt := v_attempt + 1;
    v_order_code := v_date_prefix || upper(substring(encode(gen_random_bytes(3), 'hex') FROM 1 FOR 4));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.order_code = v_order_code);
    IF v_attempt >= 10 THEN
      RAISE EXCEPTION 'Gagal membuat kode pesanan unik. Silakan coba lagi.';
    END IF;
  END LOOP;

  -- Hitung total awal dari produk aktif milik owner toko
  FOR v_agg IN
    SELECT
      (elem->>'product_id')::UUID AS product_id,
      SUM((elem->>'quantity')::INT)::INT AS quantity
    FROM jsonb_array_elements(v_items) AS elem
    GROUP BY (elem->>'product_id')::UUID
  LOOP
    SELECT * INTO v_product
    FROM public.products p
    WHERE p.id = v_agg.product_id
      AND p.owner_id = v_store.owner_id
      AND p.is_active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Salah satu produk tidak ditemukan atau sudah nonaktif.';
    END IF;

    IF v_product.availability_status = 'habis' THEN
      RAISE EXCEPTION 'Produk "%" sedang habis dan tidak dapat dipesan.', v_product.name;
    END IF;

    IF v_agg.quantity < v_product.min_order_qty THEN
      RAISE EXCEPTION 'Minimal order untuk "%" adalah % %.', v_product.name, v_product.min_order_qty, v_product.unit_label;
    END IF;

    IF v_product.wholesale_price IS NOT NULL
       AND v_product.min_wholesale_qty IS NOT NULL
       AND v_agg.quantity >= v_product.min_wholesale_qty THEN
      v_price_tier := 'grosir';
      v_unit_price := v_product.wholesale_price;
    ELSE
      v_price_tier := 'eceran';
      v_unit_price := v_product.retail_price;
    END IF;

    v_subtotal := ROUND(v_unit_price * v_agg.quantity, 2);
    v_total_items := v_total_items + v_agg.quantity;
    v_total_amount := v_total_amount + v_subtotal;
  END LOOP;

  IF v_total_items < v_store.min_order_qty THEN
    RAISE EXCEPTION 'Total minimal pemesanan toko adalah % item.', v_store.min_order_qty;
  END IF;

  INSERT INTO public.orders (
    owner_id,
    order_code,
    tracking_token,
    customer_name,
    customer_phone,
    customer_type,
    fulfillment_method,
    delivery_address,
    requested_date,
    requested_time_slot,
    payment_method,
    payment_status,
    order_status,
    total_items,
    total_amount,
    customer_notes
  ) VALUES (
    v_store.owner_id,
    v_order_code,
    v_tracking_token,
    v_customer_name,
    v_customer_phone,
    v_customer_type,
    v_fulfillment_method,
    v_delivery_address,
    v_requested_date,
    v_requested_time_slot,
    v_payment_method,
    v_payment_status,
    'menunggu_konfirmasi',
    v_total_items,
    v_total_amount,
    v_customer_notes
  )
  RETURNING id INTO v_order_id;

  -- Insert order_items snapshot
  FOR v_agg IN
    SELECT
      (elem->>'product_id')::UUID AS product_id,
      SUM((elem->>'quantity')::INT)::INT AS quantity
    FROM jsonb_array_elements(v_items) AS elem
    GROUP BY (elem->>'product_id')::UUID
  LOOP
    SELECT * INTO v_product
    FROM public.products p
    WHERE p.id = v_agg.product_id AND p.owner_id = v_store.owner_id;

    IF v_product.wholesale_price IS NOT NULL
       AND v_product.min_wholesale_qty IS NOT NULL
       AND v_agg.quantity >= v_product.min_wholesale_qty THEN
      v_price_tier := 'grosir';
      v_unit_price := v_product.wholesale_price;
    ELSE
      v_price_tier := 'eceran';
      v_unit_price := v_product.retail_price;
    END IF;

    v_subtotal := ROUND(v_unit_price * v_agg.quantity, 2);

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name_snapshot,
      unit_label_snapshot,
      price_tier,
      unit_price_snapshot,
      quantity,
      subtotal
    ) VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      v_product.unit_label,
      v_price_tier,
      v_unit_price,
      v_agg.quantity,
      v_subtotal
    );

    v_saved_items := v_saved_items || jsonb_build_object(
      'product_id', v_product.id,
      'product_name_snapshot', v_product.name,
      'unit_label_snapshot', v_product.unit_label,
      'price_tier', v_price_tier,
      'unit_price_snapshot', v_unit_price,
      'quantity', v_agg.quantity,
      'subtotal', v_subtotal
    );
  END LOOP;

  RETURN jsonb_build_object(
    'order_code', v_order_code,
    'tracking_token', v_tracking_token,
    'customer_name', v_customer_name,
    'customer_phone', v_customer_phone,
    'customer_type', v_customer_type,
    'fulfillment_method', v_fulfillment_method,
    'delivery_address', v_delivery_address,
    'requested_date', v_requested_date,
    'requested_time_slot', v_requested_time_slot,
    'payment_method', v_payment_method,
    'payment_status', v_payment_status,
    'order_status', 'menunggu_konfirmasi',
    'total_items', v_total_items,
    'total_amount', v_total_amount,
    'customer_notes', v_customer_notes,
    'items', v_saved_items,
    'created_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_order(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_order(JSONB) TO anon, authenticated;

-- 9c. get_order_status(p_order_code TEXT, p_tracking_token TEXT)
CREATE OR REPLACE FUNCTION public.get_order_status(
  p_order_code TEXT,
  p_tracking_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_items JSONB;
BEGIN
  IF trim(COALESCE(p_order_code, '')) = '' OR trim(COALESCE(p_tracking_token, '')) = '' THEN
    RAISE EXCEPTION 'Kode pesanan dan token pelacakan wajib diisi.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.order_code = upper(trim(p_order_code))
    AND o.tracking_token = trim(p_tracking_token);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan atau kode pelacakan tidak cocok.';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'product_id', oi.product_id,
        'product_name_snapshot', oi.product_name_snapshot,
        'unit_label_snapshot', oi.unit_label_snapshot,
        'price_tier', oi.price_tier,
        'unit_price_snapshot', oi.unit_price_snapshot,
        'quantity', oi.quantity,
        'subtotal', oi.subtotal
      )
      ORDER BY oi.product_name_snapshot
    ),
    '[]'::JSONB
  )
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN jsonb_build_object(
    'order_code', v_order.order_code,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'customer_type', v_order.customer_type,
    'fulfillment_method', v_order.fulfillment_method,
    'delivery_address', v_order.delivery_address,
    'requested_date', v_order.requested_date,
    'requested_time_slot', v_order.requested_time_slot,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'order_status', v_order.order_status,
    'total_items', v_order.total_items,
    'total_amount', v_order.total_amount,
    'customer_notes', v_order.customer_notes,
    'has_payment_proof', (v_order.payment_proof_path IS NOT NULL),
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_order_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_status(TEXT, TEXT) TO anon, authenticated;

-- 9d. attach_payment_proof(p_order_code TEXT, p_tracking_token TEXT, p_file_path TEXT)
CREATE OR REPLACE FUNCTION public.attach_payment_proof(
  p_order_code TEXT,
  p_tracking_token TEXT,
  p_file_path TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_order_code, '')));
  v_token TEXT := trim(COALESCE(p_tracking_token, ''));
  v_path TEXT := trim(COALESCE(p_file_path, ''));
  v_order public.orders%ROWTYPE;
BEGIN
  IF v_code = '' OR v_token = '' OR v_path = '' THEN
    RAISE EXCEPTION 'Data bukti pembayaran tidak lengkap.';
  END IF;

  IF position('..' IN v_path) > 0 OR NOT (v_path LIKE v_code || '/%') THEN
    RAISE EXCEPTION 'Path file bukti pembayaran tidak valid.';
  END IF;

  IF NOT (lower(v_path) ~ '\.(jpg|jpeg|png|webp)$') THEN
    RAISE EXCEPTION 'Format bukti pembayaran harus JPG, PNG, atau WebP.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.order_code = v_code
    AND o.tracking_token = v_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan atau token pelacakan tidak cocok.';
  END IF;

  IF v_order.order_status = 'dibatalkan' THEN
    RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat menerima bukti pembayaran.';
  END IF;

  UPDATE public.orders
  SET
    payment_proof_path = v_path,
    payment_status = CASE
      WHEN payment_status = 'lunas' THEN 'lunas'
      ELSE 'menunggu_verifikasi'
    END
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'order_code', v_order.order_code,
    'payment_status', v_order.payment_status,
    'has_payment_proof', true,
    'updated_at', v_order.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.attach_payment_proof(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attach_payment_proof(TEXT, TEXT, TEXT) TO anon, authenticated;

-- 9e. sync_order_to_finance(): sinkronisasi satu klik ke tabel keuangan (wallets, categories, transactions, debts_receivables)
CREATE OR REPLACE FUNCTION public.sync_order_to_finance(
  p_order_id UUID,
  p_wallet_id UUID,
  p_category_id UUID,
  p_mode TEXT,
  p_due_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders%ROWTYPE;
  v_wallet RECORD;
  v_category RECORD;
  v_tx_id UUID;
  v_debt_id UUID;
  v_tx_date DATE := (now() AT TIME ZONE 'Asia/Jakarta')::DATE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak. Silakan login terlebih dahulu.';
  END IF;

  IF p_mode NOT IN ('lunas', 'tempo') THEN
    RAISE EXCEPTION 'Mode sinkronisasi keuangan tidak valid.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id AND o.owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan atau bukan milik Anda.';
  END IF;

  IF v_order.order_status = 'dibatalkan' THEN
    RAISE EXCEPTION 'Pesanan yang dibatalkan tidak dapat dicatat ke pembukuan keuangan.';
  END IF;

  IF v_order.finance_synced_at IS NOT NULL THEN
    RAISE EXCEPTION 'Pesanan ini sudah pernah dicatat ke pembukuan keuangan.';
  END IF;

  IF p_mode = 'lunas' THEN
    IF p_wallet_id IS NULL OR p_category_id IS NULL THEN
      RAISE EXCEPTION 'Dompet usaha dan kategori pemasukan wajib dipilih.';
    END IF;

    SELECT id, scope INTO v_wallet
    FROM public.wallets w
    WHERE w.id = p_wallet_id AND w.user_id = v_uid;

    IF NOT FOUND OR v_wallet.scope IS DISTINCT FROM 'usaha' THEN
      RAISE EXCEPTION 'Dompet yang dipilih harus dompet dengan ruang lingkup usaha.';
    END IF;

    SELECT id, type INTO v_category
    FROM public.categories c
    WHERE c.id = p_category_id AND c.user_id = v_uid;

    IF NOT FOUND OR v_category.type IS DISTINCT FROM 'usaha_masuk' THEN
      RAISE EXCEPTION 'Kategori yang dipilih harus kategori pemasukan usaha (usaha_masuk).';
    END IF;

    INSERT INTO public.transactions (
      user_id,
      wallet_id,
      category_id,
      type,
      amount,
      description,
      transaction_date,
      source,
      external_order_id,
      contact_name
    ) VALUES (
      v_uid,
      p_wallet_id,
      p_category_id,
      'usaha_masuk',
      v_order.total_amount,
      'Pesanan Online ' || v_order.order_code || ' - ' || v_order.customer_name,
      v_tx_date,
      'web_order',
      v_order.order_code,
      v_order.customer_name
    )
    RETURNING id INTO v_tx_id;

    UPDATE public.orders
    SET
      payment_status = 'lunas',
      finance_transaction_id = v_tx_id,
      finance_synced_at = now()
    WHERE id = v_order.id
    RETURNING * INTO v_order;

    RETURN jsonb_build_object(
      'mode', 'lunas',
      'order_id', v_order.id,
      'finance_transaction_id', v_tx_id,
      'finance_synced_at', v_order.finance_synced_at
    );
  ELSE
    INSERT INTO public.debts_receivables (
      user_id,
      record_type,
      counterparty_name,
      description,
      total_amount,
      paid_amount,
      due_date,
      status
    ) VALUES (
      v_uid,
      'piutang',
      v_order.customer_name,
      'Order ' || v_order.order_code,
      v_order.total_amount,
      0,
      p_due_date,
      'belum_lunas'
    )
    RETURNING id INTO v_debt_id;

    UPDATE public.orders
    SET
      payment_status = 'tempo',
      finance_debt_id = v_debt_id,
      finance_synced_at = now()
    WHERE id = v_order.id
    RETURNING * INTO v_order;

    RETURN jsonb_build_object(
      'mode', 'tempo',
      'order_id', v_order.id,
      'finance_debt_id', v_debt_id,
      'finance_synced_at', v_order.finance_synced_at
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_order_to_finance(UUID, UUID, UUID, TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_order_to_finance(UUID, UUID, UUID, TEXT, DATE) TO authenticated;

-- ============================================================================
-- 10. Storage Buckets & Kebijakan RLS Storage
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('store-assets', 'store-assets', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('payment-proofs', 'payment-proofs', false, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Bucket product-images
DROP POLICY IF EXISTS "Public reads product-images" ON storage.objects;
CREATE POLICY "Public reads product-images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Owner inserts product-images" ON storage.objects;
CREATE POLICY "Owner inserts product-images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner updates product-images" ON storage.objects;
CREATE POLICY "Owner updates product-images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner deletes product-images" ON storage.objects;
CREATE POLICY "Owner deletes product-images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Bucket store-assets
DROP POLICY IF EXISTS "Public reads store-assets" ON storage.objects;
CREATE POLICY "Public reads store-assets"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'store-assets');

DROP POLICY IF EXISTS "Owner inserts store-assets" ON storage.objects;
CREATE POLICY "Owner inserts store-assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner updates store-assets" ON storage.objects;
CREATE POLICY "Owner updates store-assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner deletes store-assets" ON storage.objects;
CREATE POLICY "Owner deletes store-assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Bucket payment-proofs (PRIVAT: anon hanya boleh INSERT ke folder {order_code}/*, tanpa SELECT/LIST/DELETE)
DROP POLICY IF EXISTS "Public uploads payment-proofs by order_code folder" ON storage.objects;
CREATE POLICY "Public uploads payment-proofs by order_code folder"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[1] ~ '^BNT-[0-9]{8}-[A-Z0-9]{4}$'
    AND array_length(storage.foldername(name), 1) = 1
  );

DROP POLICY IF EXISTS "Owner reads payment-proofs" ON storage.objects;
CREATE POLICY "Owner reads payment-proofs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.order_code = (storage.foldername(name))[1]
        AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owner deletes payment-proofs" ON storage.objects;
CREATE POLICY "Owner deletes payment-proofs"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.order_code = (storage.foldername(name))[1]
        AND o.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- 11. Supabase Realtime Publication untuk Tabel orders
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'orders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    END IF;
  END IF;
END
$$;
