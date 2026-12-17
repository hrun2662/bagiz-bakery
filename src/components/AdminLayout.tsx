import { type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ChefHat,
  ClipboardList,
  ExternalLink,
  LogOut,
  Package,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AdminLayoutProps {
  pendingCount: number;
  chimeEnabled: boolean;
  onToggleChime: () => void;
  children: ReactNode;
}

export function AdminLayout({
  pendingCount,
  chimeEnabled,
  onToggleChime,
  children,
}: AdminLayoutProps) {
  const { user, signOut } = useAuth();

  const navItems = [
    {
      to: '/admin/pesanan',
      label: 'Pesanan',
      fullLabel: 'Pesanan Masuk',
      icon: ClipboardList,
      badge: pendingCount > 0 ? pendingCount : null,
    },
    {
      to: '/admin/produksi',
      label: 'Produksi',
      fullLabel: 'Rekap Produksi',
      icon: ChefHat,
      badge: null,
    },
    {
      to: '/admin/produk',
      label: 'Produk',
      fullLabel: 'Katalog & Harga',
      icon: Package,
      badge: null,
    },
    {
      to: '/admin/pengaturan',
      label: 'Toko',
      fullLabel: 'Pengaturan Toko',
      icon: Settings,
      badge: null,
    },
  ];

  return (
    <div className="flex min-h-screen bg-stone-50 text-stone-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="border-b border-stone-200 px-5 py-4">
          <p className="text-base font-extrabold tracking-tight text-stone-900">Bagiz Bakery</p>
          <p className="text-xs text-stone-500">Panel Pemilik · Roti Bonnita</p>
        </div>

        <nav aria-label="Navigasi Admin" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-amber-50 text-amber-800'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.fullLabel}</span>
                </span>
                {item.badge !== null && (
                  <span className="tabular-nums rounded bg-amber-700 px-2 py-0.5 text-[11px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-stone-200 p-3 space-y-2">
          <Link
            to="/"
            className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <span>Lihat Portal Publik</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <div className="rounded-lg px-3 py-2">
            <p className="truncate text-xs font-medium text-stone-700">{user?.email}</p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-extrabold text-stone-900 lg:hidden">Bagiz Admin</span>
            <span className="hidden text-xs font-medium text-stone-500 lg:inline">
              Dashboard Pemesanan &amp; Produksi Pabrik Roti Bonnita
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleChime}
              title={chimeEnabled ? 'Matikan suara notifikasi pesanan baru' : 'Aktifkan suara notifikasi pesanan baru'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap"
            >
              {chimeEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-amber-700" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-stone-400" />
              )}
              <span className="hidden sm:inline">{chimeEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
            </button>

            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 lg:hidden"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Katalog</span>
            </Link>

            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Keluar dari akun admin"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation (compact <= 56px) */}
      <nav
        aria-label="Navigasi Admin Seluler"
        className="no-print fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 border-t border-stone-200 bg-white lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-amber-700' : 'text-stone-500'
                }`
              }
            >
              <div className="relative">
                <Icon className="h-4 w-4" />
                {item.badge !== null && (
                  <span className="tabular-nums absolute -right-3 -top-1.5 rounded-full bg-amber-700 px-1 text-[9px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
