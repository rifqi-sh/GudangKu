import type { DateFilter, InventoryItem, StockTransaction } from '../types/warehouse';

export function formatIDR(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value || 0);
}

export function formatDecimal(value: number, maxDigits = 1): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(value || 0);
}

export function formatDateTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function toLocalDateKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(dateKey: string): string {
  if (!dateKey) return '-';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
  }).format(dt);
}

export function createDefaultDateFilter(): DateFilter {
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  const weekAgo = new Date(today);
  weekAgo.setDate(today.getDate() - 6);
  return {
    mode: '7d',
    singleDate: todayKey,
    startDate: toLocalDateKey(weekAgo),
    endDate: todayKey,
  };
}

export function getResolvedDateRange(filter: DateFilter): {
  startKey: string | null;
  endKey: string | null;
} {
  const today = new Date();
  const todayKey = toLocalDateKey(today);

  if (filter.mode === 'all') {
    return { startKey: null, endKey: null };
  }
  if (filter.mode === 'single') {
    const target = filter.singleDate || todayKey;
    return { startKey: target, endKey: target };
  }
  if (filter.mode === '7d') {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { startKey: toLocalDateKey(start), endKey: todayKey };
  }
  if (filter.mode === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { startKey: toLocalDateKey(start), endKey: toLocalDateKey(end) };
  }
  const s = filter.startDate || todayKey;
  const e = filter.endDate || s;
  return s <= e ? { startKey: s, endKey: e } : { startKey: e, endKey: s };
}

export function getPeriodDaysCount(
  filter: DateFilter,
  transactions: StockTransaction[]
): number {
  const { startKey, endKey } = getResolvedDateRange(filter);
  if (startKey && endKey) {
    const [sy, sm, sd] = startKey.split('-').map(Number);
    const [ey, em, ed] = endKey.split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    const diff =
      Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, diff);
  }

  // 'all' mode: span from earliest transaction to latest (or today)
  const keys = transactions
    .map((t) => toLocalDateKey(t.timestamp))
    .filter(Boolean)
    .sort();
  if (keys.length === 0) return 1;
  const [sy, sm, sd] = keys[0].split('-').map(Number);
  const lastKey = keys[keys.length - 1];
  const todayKey = toLocalDateKey(new Date());
  const effectiveEnd = lastKey > todayKey ? lastKey : todayKey;
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const diff =
    Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diff);
}

export interface SkuSalesVelocity {
  item: InventoryItem;
  totalOut: number;
  avgPerDay: number;
  daysOfCover: number | null;
}

export function computeSkuSalesVelocity(
  inventory: InventoryItem[],
  filteredTransactions: StockTransaction[],
  periodDays: number
): SkuSalesVelocity[] {
  const outBySku = new Map<string, number>();
  filteredTransactions.forEach((tx) => {
    if (tx.type === 'OUT') {
      outBySku.set(tx.sku, (outBySku.get(tx.sku) || 0) + tx.qty);
    }
  });

  const days = Math.max(1, periodDays);
  return inventory
    .map((item) => {
      const totalOut = outBySku.get(item.sku) || 0;
      const avgPerDay = totalOut / days;
      const daysOfCover =
        avgPerDay > 0 ? Math.floor(item.stock / avgPerDay) : null;
      return {
        item,
        totalOut,
        avgPerDay,
        daysOfCover,
      };
    })
    .sort((a, b) => b.avgPerDay - a.avgPerDay || b.item.stock - a.item.stock);
}

export function filterTransactionsByDate(
  transactions: StockTransaction[],
  filter: DateFilter
): StockTransaction[] {
  const { startKey, endKey } = getResolvedDateRange(filter);
  if (!startKey || !endKey) return transactions;

  return transactions.filter((tx) => {
    const key = toLocalDateKey(tx.timestamp);
    if (!key) return false;
    return key >= startKey && key <= endKey;
  });
}

export function getPreviousCalendarMonthInfo(referenceDate = new Date()): {
  label: string;
  shortLabel: string;
  startKey: string;
  endKey: string;
  daysInMonth: number;
} {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() - 1,
    1
  );
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    0
  );
  const label = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(start);
  const shortLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
  }).format(start);

  return {
    label,
    shortLabel,
    startKey: toLocalDateKey(start),
    endKey: toLocalDateKey(end),
    daysInMonth: end.getDate(),
  };
}

export function getRollingDaysRange(
  days: number,
  referenceDate = new Date()
): { startKey: string; endKey: string; days: number } {
  const safeDays = Math.max(1, Math.round(days));
  const endKey = toLocalDateKey(referenceDate);
  const start = new Date(referenceDate);
  start.setDate(referenceDate.getDate() - (safeDays - 1));
  return {
    startKey: toLocalDateKey(start),
    endKey,
    days: safeDays,
  };
}

export function formatDateFilterLabel(filter: DateFilter): string {
  if (filter.mode === 'all') return 'Semua Periode';
  if (filter.mode === '7d') return '7 Hari Terakhir';
  if (filter.mode === 'month') {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'short',
      year: 'numeric',
    })
      .format(new Date())
      .toUpperCase();
  }
  if (filter.mode === 'single') {
    return formatShortDate(filter.singleDate || toLocalDateKey(new Date()));
  }
  const { startKey, endKey } = getResolvedDateRange(filter);
  if (!startKey || !endKey) return 'Periode Kustom';
  if (startKey === endKey) return formatShortDate(startKey);
  return `${formatShortDate(startKey)} – ${formatShortDate(endKey)}`;
}

export type StockHealth = 'safe' | 'low' | 'empty';

export function getStockHealth(
  item: Pick<InventoryItem, 'stock' | 'minStock'>
): StockHealth {
  if (item.stock <= 0) return 'empty';
  if (item.stock <= item.minStock) return 'low';
  return 'safe';
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export async function compressImageFile(
  file: File,
  maxSize = 200,
  quality = 0.8
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak didukung browser.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal memproses gambar.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}
