import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Database,
  Download,
  Eye,
  EyeOff,
  Package,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  DataSourceMode,
  DateFilter,
  InventoryItem,
  NavSection,
  StockTransaction,
} from '../types/warehouse';
import {
  createDefaultDateFilter,
  downloadCsv,
  filterTransactionsByDate,
  formatDateFilterLabel,
  formatDateTime,
  formatIDR,
  formatNumber,
  getStockHealth,
} from '../lib/format';
import { SkuThumbnail } from './SkuThumbnail';
import { DateFilterPicker } from './DateFilterPicker';
import { MovementActivityChart } from './MovementActivityChart';

interface OverviewViewProps {
  inventory: InventoryItem[];
  transactions: StockTransaction[];
  mode: DataSourceMode;
  spreadsheetName?: string;
  dateFilter: DateFilter;
  onDateFilterChange: (next: DateFilter) => void;
  onNavigate: (section: NavSection, categoryFilter?: string) => void;
  onQuickMove: (item: InventoryItem | null, type: 'IN' | 'OUT') => void;
}

export function OverviewView({
  inventory,
  transactions,
  mode,
  spreadsheetName,
  dateFilter,
  onDateFilterChange,
  onNavigate,
  onQuickMove,
}: OverviewViewProps) {
  const [heroMetric, setHeroMetric] = useState<'value' | 'units'>('value');
  const [hideValue, setHideValue] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const inventoryBySku = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    inventory.forEach((it) => map.set(it.sku, it));
    return map;
  }, [inventory]);

  const totalSku = inventory.length;
  const totalUnits = inventory.reduce(
    (sum, item) => sum + (Number(item.stock) || 0),
    0
  );
  const totalValue = inventory.reduce(
    (sum, item) =>
      sum + (Number(item.stock) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  const alertItems = inventory.filter(
    (item) => getStockHealth(item) !== 'safe'
  );

  // Transactions filtered by applied date / period
  const filteredTransactions = useMemo(
    () => filterTransactionsByDate(transactions, dateFilter),
    [transactions, dateFilter]
  );

  const inboundQty = filteredTransactions
    .filter((t) => t.type === 'IN')
    .reduce((sum, t) => sum + (Number(t.qty) || 0), 0);
  const outboundQty = filteredTransactions
    .filter((t) => t.type === 'OUT')
    .reduce((sum, t) => sum + (Number(t.qty) || 0), 0);

  const inboundValue = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === 'IN')
        .reduce((sum, t) => {
          const price = Number(inventoryBySku.get(t.sku)?.unitPrice) || 0;
          return sum + (Number(t.qty) || 0) * price;
        }, 0),
    [filteredTransactions, inventoryBySku]
  );

  const outboundValue = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === 'OUT')
        .reduce((sum, t) => {
          const price = Number(inventoryBySku.get(t.sku)?.unitPrice) || 0;
          return sum + (Number(t.qty) || 0) * price;
        }, 0),
    [filteredTransactions, inventoryBySku]
  );

  // Category breakdown
  const categories = useMemo(() => {
    const map = new Map<
      string,
      { units: number; value: number; skus: number }
    >();
    for (const item of inventory) {
      const cat = item.category || 'Umum';
      const stock = Number(item.stock) || 0;
      const unitPrice = Number(item.unitPrice) || 0;
      const prev = map.get(cat) || { units: 0, value: 0, skus: 0 };
      map.set(cat, {
        units: prev.units + stock,
        value: prev.value + stock * unitPrice,
        skus: prev.skus + 1,
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[1].value - a[1].value);
  }, [inventory]);

  const todayLabel = useMemo(() => {
    const now = new Date();
    const weekday = new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
    })
      .format(now)
      .toUpperCase();
    const datePart = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
      .format(now)
      .toUpperCase();
    return `${weekday} · ${datePart}`;
  }, []);

  const handleExportSummary = () => {
    downloadCsv(
      `ringkasan-gudang-${new Date().toISOString().slice(0, 10)}.csv`,
      ['SKU', 'Nama Barang', 'Kategori', 'Stok', 'Satuan', 'Nilai Total'],
      inventory.map((it) => [
        it.sku,
        it.name,
        it.category,
        it.stock,
        it.unit,
        it.stock * it.unitPrice,
      ])
    );
  };

  const resetDateFilter = () => {
    onDateFilterChange(createDefaultDateFilter());
  };

  return (
    <div className="space-y-6">
      {/* Top Switcher & Interactive Date/Period Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#F4F2EE] border border-[#EAE6E0] rounded-full">
          <button
            type="button"
            onClick={() => setHeroMetric('value')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
              heroMetric === 'value'
                ? 'bg-[#E87C52] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Nilai Aset
          </button>
          <button
            type="button"
            onClick={() => setHeroMetric('units')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
              heroMetric === 'units'
                ? 'bg-[#E87C52] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Total Unit
          </button>
        </div>

        {/* Date & Period Picker */}
        <DateFilterPicker
          dateFilter={dateFilter}
          onDateFilterChange={onDateFilterChange}
        />
      </div>

      {/* Editorial Greeting Header */}
      <div>
        <p className="text-[11px] font-medium tracking-wider text-zinc-400 tabular-nums">
          {todayLabel}
        </p>
        <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900">
          Halo,{' '}
          <span className="font-editorial text-[#E87C52] font-semibold">
            rifqi.
          </span>
        </h2>
      </div>

      {/* Crisp White Integration Notice Banner */}
      {!bannerDismissed && (
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFF3ED] text-[#E87C52] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">
                {mode === 'google-sheets'
                  ? `Terhubung: ${spreadsheetName || 'Google Sheets'}`
                  : 'Mode Sandbox Lokal · Belum terhubung ke Sheets'}
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                {mode === 'google-sheets'
                  ? 'Seluruh mutasi stok otomatis tersinkron ke Google Sheets via Vercel API.'
                  : 'Hubungkan Google Apps Script agar stok tersimpan di Google Sheets & Vercel.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('integration')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {mode === 'google-sheets' ? 'Kelola' : 'Hubungkan'}
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Tutup pemberitahuan"
              className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Hero Summary + Pastel Quick Actions + Filtered Movements Preview */}
        <div className="lg:col-span-7 space-y-5">
          {/* Hero Summary Card */}
          <section className="bg-white border border-[#EAE6E0] rounded-2xl p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div className="relative flex items-center justify-center">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
                <span className="font-medium tracking-wide uppercase">
                  {heroMetric === 'value'
                    ? 'Total Nilai Gudang'
                    : 'Total Unit Fisik'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EA] text-[#9A6B2F] font-semibold tabular-nums">
                  {formatNumber(totalSku)} SKU
                </span>
              </div>

              <button
                type="button"
                onClick={() => setHideValue((v) => !v)}
                aria-label={
                  hideValue ? 'Tampilkan angka utama' : 'Sembunyikan angka utama'
                }
                className="absolute right-0 p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg transition-colors"
              >
                {hideValue ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="mt-4 pb-6 text-center border-b border-[#F0EDE8]">
              <p className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-900 tabular-nums">
                {hideValue
                  ? '••••••••'
                  : heroMetric === 'value'
                  ? formatIDR(totalValue)
                  : `${formatNumber(totalUnits)} unit`}
              </p>
              <p className="mt-2 text-xs text-zinc-500 tabular-nums">
                {hideValue
                  ? 'Ringkasan angka disembunyikan'
                  : heroMetric === 'value'
                  ? `Total Unit Fisik: ${formatNumber(totalUnits)} unit`
                  : `Total Nilai Aset: ${formatIDR(totalValue)}`}
              </p>
            </div>

            {/* 2-Column Split Inside Hero Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#F0EDE8] pt-5">
              <div className="pb-4 sm:pb-0 sm:pr-5 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#F6F4F0] text-zinc-600 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      Status Batas Stok
                    </p>
                    <p className="text-sm font-semibold text-zinc-900 mt-0.5 tabular-nums">
                      {alertItems.length > 0
                        ? `${alertItems.length} SKU perlu restock`
                        : 'Semua SKU dalam batas aman'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E87C52] hover:text-[#D76B42] self-start"
                  >
                    <span>Atur stok</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('procurement')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-[#E87C52] self-start"
                  >
                    <span>Hitung Re-Stok</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-4 sm:pt-0 sm:pl-5 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF3ED] text-[#E87C52] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      Arus Mutasi ({formatDateFilterLabel(dateFilter)})
                    </p>
                    <p className="text-sm font-semibold text-zinc-900 mt-0.5 tabular-nums">
                      +{formatNumber(inboundQty)} masuk · -
                      {formatNumber(outboundQty)} keluar
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                      Nilai keluar: -{formatIDR(outboundValue)}
                      {inboundValue > 0
                        ? ` · Masuk: +${formatIDR(inboundValue)}`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('movements')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E87C52] hover:text-[#D76B42] self-start"
                >
                  <span>Bandingkan log</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Dual Pastel Quick-Action Cards (Yellow & Soft Lavender) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onQuickMove(null, 'IN')}
              disabled={inventory.length === 0}
              className="group text-left bg-[#FCE277] hover:bg-[#FAD857] disabled:opacity-60 rounded-2xl p-5 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-white/90 text-zinc-900 flex items-center justify-center shrink-0 shadow-xs">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-zinc-900">
                    Barang Masuk
                  </p>
                  <p className="text-xs text-zinc-700 mt-0.5 truncate">
                    Terima PO &amp; tambah stok
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-800 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => onQuickMove(null, 'OUT')}
              disabled={inventory.length === 0}
              className="group text-left bg-[#E5DDFB] hover:bg-[#D8CCFA] disabled:opacity-60 rounded-2xl p-5 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-white/90 text-zinc-900 flex items-center justify-center shrink-0 shadow-xs">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-zinc-900">
                    Barang Keluar
                  </p>
                  <p className="text-xs text-zinc-700 mt-0.5 truncate">
                    Kirim order &amp; kurangi stok
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-800 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {/* Filtered Movements Card (Reacts directly to Date & Period Picker) */}
          <section className="bg-white border border-[#EAE6E0] rounded-2xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="font-display text-base font-bold text-zinc-900">
                  Mutasi Barang · {formatDateFilterLabel(dateFilter)}
                </h3>
                <p className="text-xs text-zinc-500 tabular-nums">
                  {filteredTransactions.length} transaksi ditemukan pada periode ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('movements')}
                className="text-xs font-semibold text-[#E87C52] hover:text-[#D76B42] whitespace-nowrap shrink-0"
              >
                Lihat Semua
              </button>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-zinc-500">
                  Tidak ada mutasi barang pada tanggal atau periode{' '}
                  <strong>{formatDateFilterLabel(dateFilter)}</strong>.
                </p>
                <button
                  type="button"
                  onClick={resetDateFilter}
                  className="text-xs font-semibold text-[#E87C52] hover:underline"
                >
                  Kembali ke 7 Hari Terakhir
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F0EB]">
                {filteredTransactions.slice(0, 5).map((tx) => {
                  const matchedItem = inventoryBySku.get(tx.sku);
                  return (
                    <div
                      key={tx.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SkuThumbnail
                          src={matchedItem?.imageUrl}
                          alt={tx.itemName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {tx.itemName}
                          </p>
                          <p className="text-xs text-zinc-500 tabular-nums truncate">
                            <span className="font-mono">{tx.sku}</span> ·{' '}
                            {formatDateTime(tx.timestamp)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${
                            tx.type === 'IN'
                              ? 'text-emerald-600'
                              : tx.type === 'OUT'
                              ? 'text-red-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {tx.type === 'IN'
                            ? `+${formatNumber(tx.qty)}`
                            : tx.type === 'OUT'
                            ? `-${formatNumber(tx.qty)}`
                            : `=${formatNumber(tx.stockAfter)}`}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {tx.reference || 'Tanpa ref'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Category Breakdown */}
        <div className="lg:col-span-5 space-y-5">
          {/* Category Breakdown Card */}
          <section className="bg-white border border-[#EAE6E0] rounded-2xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-zinc-900">
                Stok per kategori
              </h3>
              <button
                type="button"
                onClick={handleExportSummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor CSV</span>
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Total nilai &amp; jumlah SKU per kelompok barang
            </p>

            {categories.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Belum ada kategori barang terdaftar.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#F3F0EB]">
                {categories.map(([catName, info]) => (
                  <button
                    key={catName}
                    type="button"
                    onClick={() => onNavigate('inventory', catName)}
                    className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F7] -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#F4F2EE] text-zinc-700 flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {catName}
                        </p>
                        <p className="text-xs text-zinc-500 tabular-nums">
                          {info.skus} SKU · {formatNumber(info.units)} unit
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-display text-sm font-bold text-zinc-900 tabular-nums">
                        {formatIDR(info.value)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-zinc-400" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="mt-4 w-full py-2.5 px-4 text-xs font-semibold text-[#E87C52] bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <span>Kelola semua inventaris SKU</span>
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </section>
        </div>
      </div>

      {/* Bottom Full-Width Movement Activity Chart */}
      <MovementActivityChart
        transactions={filteredTransactions}
        dateFilter={dateFilter}
        inboundQty={inboundQty}
        outboundQty={outboundQty}
        onNavigateMovements={() => onNavigate('movements')}
      />
    </div>
  );
}
