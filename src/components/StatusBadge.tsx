import {
  CheckCircle2,
  Clock,
  CookingPot,
  PackageCheck,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  AVAILABILITY_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/formatting';
import type { AvailabilityStatus, OrderStatus, PaymentStatus } from '../types/database';

export function OrderStatusLabel({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    menunggu_konfirmasi: 'border-amber-200 bg-amber-50 text-amber-800',
    dikonfirmasi: 'border-sky-200 bg-sky-50 text-sky-800',
    diproduksi: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    siap: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    selesai: 'border-emerald-300 bg-emerald-100/70 text-emerald-900',
    dibatalkan: 'border-rose-200 bg-rose-50 text-rose-800',
  };

  const Icon =
    status === 'menunggu_konfirmasi'
      ? Clock
      : status === 'dikonfirmasi'
        ? CheckCircle2
        : status === 'diproduksi'
          ? CookingPot
          : status === 'siap'
            ? PackageCheck
            : status === 'selesai'
              ? CheckCircle2
              : XCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${styles[status]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{ORDER_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function PaymentStatusLabel({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, string> = {
    belum_bayar: 'border-stone-200 bg-stone-100 text-stone-700',
    menunggu_verifikasi: 'border-amber-200 bg-amber-50 text-amber-800',
    lunas: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    tempo: 'border-sky-200 bg-sky-50 text-sky-800',
  };

  const Icon =
    status === 'lunas'
      ? CheckCircle2
      : status === 'menunggu_verifikasi'
        ? Clock
        : status === 'tempo'
          ? ShieldAlert
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${styles[status]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{PAYMENT_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function AvailabilityLabel({ status }: { status: AvailabilityStatus }) {
  const colorClass =
    status === 'tersedia'
      ? 'text-emerald-700'
      : status === 'pre_order'
        ? 'text-amber-700'
        : 'text-rose-700';

  return <span className={`text-xs font-semibold whitespace-nowrap ${colorClass}`}>{AVAILABILITY_LABELS[status]}</span>;
}
