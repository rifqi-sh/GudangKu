import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  XCircle,
} from 'lucide-react';
import type {
  InventoryItem,
  StockTransaction,
  Supplier,
} from '../types/warehouse';
import {
  downloadCsv,
  formatDecimal,
  formatIDR,
  formatNumber,
  getPreviousCalendarMonthInfo,
  getRollingDaysRange,
  toLocalDateKey,
} from '../lib/format';
import { SkuThumbnail } from './SkuThumbnail';

export interface PlannedPurchaseLine {
  item: InventoryItem;
  supplierInfo?: Supplier;
  leadTimeDays: number;
  salesOut: number;
  dailyAvg: number;
  daysOfCover: number | null;
  targetStock: number;
  suggestedQty: number;
  plannedQty: number;
  estimatedCost: number;
  priority: 'critical' | 'reorder' | 'safe';
}

interface ProcurementViewProps {
  inventory: InventoryItem[];
  transactions: StockTransaction[];
  suppliers: Supplier[];
  onPrintPurchaseOrder: (
    lines: PlannedPurchaseLine[],
    basisLabel: string,
    targetDays: number
  ) => void;
}

type SalesBasis = 'prev_month' | '30d';

export function ProcurementView({
  inventory,
  transactions,
  suppliers,
  onPrintPurchaseOrder,
}: ProcurementViewProps) {
  const [salesBasis, setSalesBasis] = useState<SalesBasis>('prev_month');
  const [targetDays, setTargetDays] = useState<number>(30);
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [onlyNeedsRestock, setOnlyNeedsRestock] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [customQtyById, setCustomQtyById] = useState<Record<string, number>>(
    {}
  );
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});

  const prevMonthInfo = useMemo(() => getPreviousCalendarMonthInfo(), []);
  const rolling30Info = useMemo(() => getRollingDaysRange(30), []);

  const supplierByName = useMemo(() => {
    const map = new Map<string, Supplier>();
    suppliers.forEach((s) => {
      if (s.name) map.set(s.name.trim().toLowerCase(), s);
    });
    return map;
  }, [suppliers]);

  const supplierOptions = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((it) => {
      if (it.supplier.trim()) set.add(it.supplier.trim());
    });
    suppliers.forEach((s) => {
      if (s.name.trim()) set.add(s.name.trim());
    });
    return Array.from(set).sort();
  }, [inventory, suppliers]);

  const basisMeta = useMemo(() => {
    if (salesBasis === 'prev_month') {
      return {
        label: `Penjualan ${prevMonthInfo.label}`,
        shortLabel: prevMonthInfo.shortLabel,
        startKey: prevMonthInfo.startKey,
        endKey: prevMonthInfo.endKey,
        days: prevMonthInfo.daysInMonth,
      };
    }
    return {
      label: '30 Hari Terakhir',
      shortLabel: '30 Hari Terakhir',
      startKey: rolling30Info.startKey,
      endKey: rolling30Info.endKey,
      days: rolling30Info.days,
    };
  }, [salesBasis, prevMonthInfo, rolling30Info]);

  const outQtyBySku = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((tx) => {
      if (tx.type !== 'OUT') return;
      const key = toLocalDateKey(tx.timestamp);
      if (!key) return;
      if (key >= basisMeta.startKey && key <= basisMeta.endKey) {
        map.set(tx.sku, (map.get(tx.sku) || 0) + (Number(tx.qty) || 0));
      }
    });
    return map;
  }, [transactions, basisMeta]);

  const prevMonthTotalOutAll = useMemo(() => {
    let total = 0;
    transactions.forEach((tx) => {
      if (tx.type !== 'OUT') return;
      const key = toLocalDateKey(tx.timestamp);
      if (key >= prevMonthInfo.startKey && key <= prevMonthInfo.endKey) {
        total += Number(tx.qty) || 0;
      }
    });
    return total;
  }, [transactions, prevMonthInfo]);

  const rows = useMemo<PlannedPurchaseLine[]>(() => {
    const safeTargetDays = Math.max(1, targetDays || 30);
    return inventory
      .map((item) => {
        const supplierKey = item.supplier.trim().toLowerCase();
        const supplierInfo = supplierKey
          ? supplierByName.get(supplierKey)
          : undefined;
        const leadTimeDays = Math.max(1, Number(supplierInfo?.leadTimeDays) || 2);
        const salesOut = outQtyBySku.get(item.sku) || 0;
        const dailyAvg = salesOut / Math.max(1, basisMeta.days);
        const daysOfCover =
          dailyAvg > 0 ? Math.floor(item.stock / dailyAvg) : null;

        const demandTarget =
          dailyAvg > 0 ? Math.ceil(dailyAvg * (safeTargetDays + leadTimeDays)) : 0;
        const targetStock = Math.max(Number(item.minStock) || 0, demandTarget);
        const suggestedQty = Math.max(0, targetStock - (Number(item.stock) || 0));

        const plannedQty =
          customQtyById[item.id] !== undefined
            ? Math.max(0, customQtyById[item.id])
            : suggestedQty;

        let priority: 'critical' | 'reorder' | 'safe' = 'safe';
        if (
          item.stock <= 0 ||
          (daysOfCover !== null && daysOfCover <= leadTimeDays)
        ) {
          priority = 'critical';
        } else if (suggestedQty > 0 || item.stock <= item.minStock) {
          priority = 'reorder';
        }

        return {
          item,
          supplierInfo,
          leadTimeDays,
          salesOut,
          dailyAvg,
          daysOfCover,
          targetStock,
          suggestedQty,
          plannedQty,
          estimatedCost: plannedQty * (Number(item.unitPrice) || 0),
          priority,
        };
      })
      .sort((a, b) => {
        const order = { critical: 0, reorder: 1, safe: 2 };
        if (order[a.priority] !== order[b.priority]) {
          return order[a.priority] - order[b.priority];
        }
        return b.estimatedCost - a.estimatedCost || b.salesOut - a.salesOut;
      });
  }, [inventory, supplierByName, outQtyBySku, basisMeta.days, targetDays, customQtyById]);

  // Keep default selection synced to items that need restock when basis/target changes
  useEffect(() => {
    setSelectedMap((prev) => {
      const next: Record<string, boolean> = {};
      rows.forEach((r) => {
        if (prev[r.item.id] !== undefined) {
          next[r.item.id] = prev[r.item.id];
        } else {
          next[r.item.id] = r.plannedQty > 0;
        }
      });
      return next;
    });
  }, [rows.length]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (
        supplierFilter !== 'all' &&
        r.item.supplier.trim() !== supplierFilter
      ) {
        return false;
      }
      if (onlyNeedsRestock && r.priority === 'safe' && r.plannedQty <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        r.item.sku.toLowerCase().includes(q) ||
        r.item.name.toLowerCase().includes(q) ||
        r.item.supplier.toLowerCase().includes(q)
      );
    });
  }, [rows, supplierFilter, onlyNeedsRestock, search]);

  const selectedPurchaseRows = useMemo(
    () =>
      filteredRows.filter(
        (r) => selectedMap[r.item.id] && r.plannedQty > 0
      ),
    [filteredRows, selectedMap]
  );

  const summary = useMemo(() => {
    const needsCount = rows.filter((r) => r.priority !== 'safe').length;
    const totalSalesOut = rows.reduce((s, r) => s + r.salesOut, 0);
    const totalPlannedUnits = selectedPurchaseRows.reduce(
      (s, r) => s + r.plannedQty,
      0
    );
    const totalBudget = selectedPurchaseRows.reduce(
      (s, r) => s + r.estimatedCost,
      0
    );
    return { needsCount, totalSalesOut, totalPlannedUnits, totalBudget };
  }, [rows, selectedPurchaseRows]);

  const handleExportCsv = () => {
    downloadCsv(
      `rencana-restock-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        'Nama Barang',
        'Pemasok',
        'Lead Time (Hari)',
        'Stok Saat Ini',
        'Stok Minimum',
        `Keluar (${basisMeta.shortLabel})`,
        'Rata-rata / Hari',
        'Target Stok',
        'Saran Re-Stok',
        'Rencana Beli',
        'Harga Satuan',
        'Estimasi Biaya (Rp)',
      ],
      filteredRows.map((r) => [
        r.item.sku,
        r.item.name,
        r.item.supplier || '-',
        r.leadTimeDays,
        r.item.stock,
        r.item.minStock,
        r.salesOut,
        Number(r.dailyAvg.toFixed(2)),
        r.targetStock,
        r.suggestedQty,
        r.plannedQty,
        r.item.unitPrice,
        r.estimatedCost,
      ])
    );
  };

  const renderPriorityBadge = (row: PlannedPurchaseLine) => {
    if (row.priority === 'critical') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
          <XCircle className="w-3 h-3 shrink-0" />
          {row.item.stock <= 0 ? 'Habis' : 'Kritis'}
        </span>
      );
    }
    if (row.priority === 'reorder') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Perlu Order
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        Aman
      </span>
    );
  };

  const allFilteredChecked =
    filteredRows.length > 0 &&
    filteredRows.every((r) => Boolean(selectedMap[r.item.id]));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-900">
            Perencanaan Re-Stok &amp; Pembelian (PO)
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Hitung kebutuhan pembelian otomatis dari data penjualan{' '}
            <strong>{prevMonthInfo.label}</strong>, batas minimum stok, dan lead time pemasok
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onPrintPurchaseOrder(
                selectedPurchaseRows,
                basisMeta.shortLabel,
                targetDays
              )
            }
            disabled={selectedPurchaseRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Rencana PO</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            SKU Perlu Re-Stok
          </p>
          <p className="font-display text-lg font-bold text-red-600 mt-0.5 tabular-nums">
            {formatNumber(summary.needsCount)} SKU
          </p>
          <p className="text-[11px] text-zinc-400">
            Dari total {formatNumber(inventory.length)} SKU aktif
          </p>
        </div>

        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Basis: {basisMeta.shortLabel}
          </p>
          <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
            {formatNumber(summary.totalSalesOut)} unit keluar
          </p>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            {formatDecimal(summary.totalSalesOut / basisMeta.days)} unit/hari
          </p>
        </div>

        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Total Kebutuhan Beli
          </p>
          <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
            {formatNumber(summary.totalPlannedUnits)} unit
          </p>
          <p className="text-[11px] text-zinc-400">
            Cakupan {targetDays} hari + lead time
          </p>
        </div>

        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Estimasi Budget PO
          </p>
          <p className="font-display text-lg font-bold text-[#C85930] mt-0.5 tabular-nums">
            {formatIDR(summary.totalBudget)}
          </p>
          <p className="text-[11px] text-zinc-400">
            Untuk {selectedPurchaseRows.length} SKU terpilih
          </p>
        </div>
      </div>

      {/* Formula & Filter Toolbar */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari SKU, barang, pemasok..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              aria-label="Filter pemasok"
              className="px-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            >
              <option value="all">Semua Pemasok</option>
              {supplierOptions.map((sup) => (
                <option key={sup} value={sup}>
                  {sup}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center p-1 bg-[#F4F2EE] rounded-full">
              <button
                type="button"
                onClick={() => setSalesBasis('prev_month')}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                  salesBasis === 'prev_month'
                    ? 'bg-[#E87C52] text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Bulan Lalu ({prevMonthInfo.shortLabel})
              </button>
              <button
                type="button"
                onClick={() => setSalesBasis('30d')}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                  salesBasis === '30d'
                    ? 'bg-[#E87C52] text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                30 Hari Terakhir
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span className="font-medium whitespace-nowrap">Target Stok:</span>
              {[14, 30, 45, 60].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTargetDays(d)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                    targetDays === d
                      ? 'bg-[#FFF3ED] border-[#E87C52] text-[#C85930]'
                      : 'bg-white border-[#EAE6E0] text-zinc-600 hover:bg-[#FAF9F7]'
                  }`}
                >
                  {d} hr
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="180"
                value={targetDays}
                onChange={(e) =>
                  setTargetDays(Math.max(1, Number(e.target.value) || 30))
                }
                aria-label="Target hari stok kustom"
                className="w-14 px-2 py-1 text-xs font-mono text-center border border-[#EAE6E0] rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyNeedsRestock}
                onChange={(e) => setOnlyNeedsRestock(e.target.checked)}
                className="accent-[#E87C52]"
              />
              <span>Hanya yang perlu re-stok</span>
            </label>
          </div>
        </div>

        {salesBasis === 'prev_month' && prevMonthTotalOutAll === 0 && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF5EA] border border-[#EFE2C6] text-xs text-[#8A5D20] flex flex-wrap items-center justify-between gap-2">
            <span>
              Belum ada catatan barang keluar pada {prevMonthInfo.label}. Perhitungan sementara memakai batas stok minimum SKU, atau alihkan ke <strong>30 Hari Terakhir</strong>.
            </span>
            <button
              type="button"
              onClick={() => setSalesBasis('30d')}
              className="font-semibold underline shrink-0"
            >
              Pakai 30 Hari Terakhir
            </button>
          </div>
        )}
      </div>

      {/* Fixed-Fit Table (Zero Horizontal Scroll) */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <ShoppingCart className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-zinc-800">
              {onlyNeedsRestock
                ? 'Semua stok berada di atas kebutuhan target'
                : 'Tidak ada SKU sesuai filter'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Nonaktifkan filter &ldquo;Hanya yang perlu re-stok&rdquo; atau naikkan target cakupan hari untuk melihat seluruh SKU.
            </p>
            {onlyNeedsRestock && (
              <button
                type="button"
                onClick={() => setOnlyNeedsRestock(false)}
                className="mt-3 px-4 py-2 text-xs font-semibold text-[#E87C52] bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
              >
                Tampilkan Semua SKU
              </button>
            )}
          </div>
        ) : (
          <>
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-4 pr-1 w-[4%]">
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !allFilteredChecked;
                        setSelectedMap((prev) => {
                          const next = { ...prev };
                          filteredRows.forEach((r) => {
                            next[r.item.id] = nextVal;
                          });
                          return next;
                        });
                      }}
                      aria-label="Pilih semua SKU"
                      className={`w-4 h-4 rounded border flex items-center justify-center ${
                        allFilteredChecked
                          ? 'bg-[#E87C52] border-[#E87C52] text-white'
                          : 'border-zinc-300 bg-white'
                      }`}
                    >
                      {allFilteredChecked && <Check className="w-3 h-3" />}
                    </button>
                  </th>
                  <th className="py-3 px-2 w-[26%]">Barang &amp; Pemasok</th>
                  <th className="py-3 px-2 w-[12%] text-right">Stok Kini</th>
                  <th className="py-3 px-2 w-[15%] text-right">
                    Keluar ({basisMeta.shortLabel})
                  </th>
                  <th className="py-3 px-2 w-[14%] text-right">Target Ideal</th>
                  <th className="py-3 px-2 w-[15%] text-right">
                    Rencana Beli
                  </th>
                  <th className="py-3 pl-2 pr-5 w-[14%] text-right">
                    Est. Biaya
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filteredRows.map((row) => {
                  const isChecked = Boolean(selectedMap[row.item.id]);
                  const isEdited = customQtyById[row.item.id] !== undefined;
                  return (
                    <tr
                      key={row.item.id}
                      className={`hover:bg-[#FAF9F7] transition-colors ${
                        isChecked && row.plannedQty > 0 ? 'bg-[#FFF9F6]/60' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-1">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMap((prev) => ({
                              ...prev,
                              [row.item.id]: !isChecked,
                            }))
                          }
                          aria-label={`Pilih ${row.item.sku}`}
                          className={`w-4 h-4 rounded border flex items-center justify-center ${
                            isChecked
                              ? 'bg-[#E87C52] border-[#E87C52] text-white'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </button>
                      </td>

                      <td className="py-3.5 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SkuThumbnail
                            src={row.item.imageUrl}
                            alt={row.item.name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-zinc-900 truncate">
                              {row.item.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              <span className="font-mono text-zinc-700">
                                {row.item.sku}
                              </span>{' '}
                              · {row.item.supplier || 'Tanpa pemasok'} (LT{' '}
                              {row.leadTimeDays} hr)
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-zinc-900">
                          {formatNumber(row.item.stock)}{' '}
                          <span className="text-xs font-normal text-zinc-500">
                            {row.item.unit}
                          </span>
                        </div>
                        <div className="mt-0.5">{renderPriorityBadge(row)}</div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-zinc-900">
                          {formatNumber(row.salesOut)} {row.item.unit}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {formatDecimal(row.dailyAvg)}/hr
                          {row.daysOfCover !== null
                            ? ` · ~${row.daysOfCover} hr`
                            : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-zinc-800">
                          {formatNumber(row.targetStock)} {row.item.unit}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Min {formatNumber(row.item.minStock)} ·{' '}
                          {targetDays + row.leadTimeDays} hr
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min="0"
                            value={row.plannedQty}
                            onChange={(e) => {
                              const val = Math.max(
                                0,
                                Number(e.target.value) || 0
                              );
                              setCustomQtyById((prev) => ({
                                ...prev,
                                [row.item.id]: val,
                              }));
                              if (val > 0) {
                                setSelectedMap((prev) => ({
                                  ...prev,
                                  [row.item.id]: true,
                                }));
                              }
                            }}
                            aria-label={`Jumlah re-stok ${row.item.sku}`}
                            className={`w-16 px-2 py-1 text-xs font-mono font-bold text-right border rounded-lg tabular-nums ${
                              row.plannedQty > 0
                                ? 'border-[#E87C52] bg-[#FFF3ED]/60 text-[#C85930]'
                                : 'border-[#EAE6E0] text-zinc-500'
                            }`}
                          />
                          {isEdited && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustomQtyById((prev) => {
                                  const next = { ...prev };
                                  delete next[row.item.id];
                                  return next;
                                })
                              }
                              title={`Kembalikan ke saran (${row.suggestedQty})`}
                              className="p-1 text-zinc-400 hover:text-zinc-700 rounded"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums truncate">
                        {formatIDR(row.estimatedCost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-[#F3F0EB]">
              {filteredRows.map((row) => {
                const isChecked = Boolean(selectedMap[row.item.id]);
                return (
                  <div key={row.item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMap((prev) => ({
                            ...prev,
                            [row.item.id]: !isChecked,
                          }))
                        }
                        className="flex items-center gap-2.5 min-w-0 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'bg-[#E87C52] border-[#E87C52] text-white'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {row.item.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {row.item.sku} · {row.item.supplier || '-'}
                          </p>
                        </div>
                      </button>
                      {renderPriorityBadge(row)}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-[10px] text-zinc-400 block">
                          Stok Kini
                        </span>
                        <span className="font-mono font-semibold text-zinc-900">
                          {formatNumber(row.item.stock)} {row.item.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">
                          Keluar ({basisMeta.shortLabel})
                        </span>
                        <span className="font-mono font-semibold text-zinc-900">
                          {formatNumber(row.salesOut)} ({formatDecimal(row.dailyAvg)}/hr)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-zinc-400 block">
                          Est. Biaya
                        </span>
                        <span className="font-mono font-bold text-[#C85930]">
                          {formatIDR(row.estimatedCost)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-zinc-500">
                        Target {targetDays + row.leadTimeDays} hr:{' '}
                        <strong className="font-mono">
                          {formatNumber(row.targetStock)} {row.item.unit}
                        </strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-zinc-600">Beli:</span>
                        <input
                          type="number"
                          min="0"
                          value={row.plannedQty}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Number(e.target.value) || 0
                            );
                            setCustomQtyById((prev) => ({
                              ...prev,
                              [row.item.id]: val,
                            }));
                          }}
                          className="w-16 px-2 py-1 text-xs font-mono font-bold text-right border border-[#E87C52] rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
