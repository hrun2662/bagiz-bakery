import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import type { PublicStoreInfo } from '../types/database';
import { CartDrawer } from './CartDrawer';

interface PublicLayoutProps {
  storeInfo: PublicStoreInfo | null;
  children: ReactNode;
}

export function PublicLayout({ storeInfo, children }: PublicLayoutProps) {
  const { totalCount, openDrawer } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Katalog' },
    { to: '/price-list', label: 'Price List' },
    { to: '/lacak', label: 'Lacak Pesanan' },
    { to: '/admin', label: 'Admin' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header className="no-print sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            className="text-base font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0 sm:text-lg"
          >
            Bagiz Bakery
          </Link>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label="Navigasi Utama" className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-amber-700 underline decoration-amber-700 underline-offset-8'
                      : 'text-stone-600 hover:text-stone-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openDrawer}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-800 whitespace-nowrap shrink-0 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Keranjang</span>
              <span className="tabular-nums rounded bg-amber-800/80 px-1.5 py-0.5 text-[11px] font-bold text-white">
                {totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Menu Seluler"
            className="border-t border-stone-200 bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-amber-50 text-amber-800' : 'text-stone-700 hover:bg-stone-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-stone-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-semibold text-stone-800">
              {storeInfo?.store_name || 'Bagiz Bakery - Pabrik Roti Bonnita'}
            </p>
            {storeInfo?.address && <p className="mt-0.5">{storeInfo.address}</p>}
            {storeInfo?.opening_hours && <p className="mt-0.5">Jam Operasional: {storeInfo.opening_hours}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/" className="hover:text-stone-800">
              Katalog Produk
            </Link>
            <Link to="/price-list" className="hover:text-stone-800">
              Price List Resmi
            </Link>
            <Link to="/lacak" className="hover:text-stone-800">
              Lacak Pesanan
            </Link>
            <Link to="/admin" className="hover:text-stone-800">
              Portal Pemilik
            </Link>
          </div>
        </div>
      </footer>

      <CartDrawer storeInfo={storeInfo} />
    </div>
  );
}
