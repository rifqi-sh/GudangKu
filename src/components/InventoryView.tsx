import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  DateFilter,
  InventoryItem,
  StockTransaction,
} from '../types/warehouse';
import {
  computeSkuSalesVelocity,
  downloadCsv,
  filterTransactionsByDate,
  formatDateFilterLabel,
  formatDecimal,
  formatIDR,
  formatNumber,
  getPeriodDaysCount,
  getStockHealth,
} from '../lib/format';
import { SkuThumbnail } from './SkuThumbnail';

interface InventoryViewProps {
  inventory: InventoryItem[];
  transactions: StockTransaction[];
  dateFilter: DateFilter;
  loading: boolean;
  initialCategoryFilter?: string;
  onAddItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => void;
  onQuickMove: (item: InventoryItem, type: 'IN' | 'OUT') => void;
  onPrintLabels: (selectedIds?: string[]) => void;
  onImportCsv: () => void;
}

type HealthFilter = 'all' | 'safe' | 'low' | 'empty';

export function InventoryView({
  inventory,
  transactions,
  dateFilter,
  loading,
  initialCategoryFilter = 'all',
  onAddItem,
  onEditItem,
  onDeleteItem,
  onQuickMove,
  onPrintLabels,
  onImportCsv,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');

  useEffect(() => {
    setCategoryFilter(initialCategoryFilter);
  }, [initialCategoryFilter]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((i) => {
      if (i.category) set.add(i.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const velocityBySku = useMemo(() => {
    const filteredTx = filterTransactionsByDate(transactions, dateFilter);
    const days = getPeriodDaysCount(dateFilter, transactions);
    const velocities = computeSkuSalesVelocity(inventory, filteredTx, days);
    const map = new Map<
      string,
      { avgPerDay: number; totalOut: number; daysOfCover: number | null }
    >();
    velocities.forEach((v) => {
      map.set(v.item.sku, {
        avgPerDay: v.avgPerDay,
        totalOut: v.totalOut,
        daysOfCover: v.daysOfCover,
      });
    });
    return map;
  }, [inventory, transactions, dateFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (healthFilter !== 'all' && getStockHealth(item) !== healthFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q)
      );
    });
  }, [inventory, search, categoryFilter, healthFilter]);

  const filteredTotalUnits = useMemo(
    () => filtered.reduce((sum, item) => sum + (Number(item.stock) || 0), 0),
    [filtered]
  );

  const filteredTotalValue = useMemo(
    () =>
      filtered.reduce(
        (sum, item) =>
          sum + (Number(item.stock) || 0) * (Number(item.unitPrice) || 0),
        0
      ),
    [filtered]
  );

  const handleExportCsv = () => {
    downloadCsv(
      `inventaris-gudang-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        'Nama Barang',
        'Kategori',
        'Lokasi Rak',
        'Satuan',
        'Stok',
        'Stok Minimum',
        'Rata-rata Keluar/Hari',
        'Harga Satuan',
        'Pemasok',
      ],
      filtered.map((item) => {
        const vel = velocityBySku.get(item.sku);
        return [
          item.sku,
          item.name,
          item.category,
          item.location,
          item.unit,
          item.stock,
          item.minStock,
          Number((vel?.avgPerDay || 0).toFixed(2)),
          item.unitPrice,
          item.supplier,
        ];
      })
    );
  };

  const renderStatus = (health: 'safe' | 'low' | 'empty') => {
    if (health === 'safe') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Aman
        </span>
      );
    }
    if (health === 'low') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Menipis
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700">
        <XCircle className="w-3 h-3 shrink-0" />
        Habis
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-900">
            Inventaris SKU
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Daftar barang aktif, lokasi rak, rata-rata keluar harian ({formatDateFilterLabel(dateFilter)}), dan batas minimum stok
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="px-3.5 py-2 bg-white border border-[#EAE6E0] rounded-xl">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Total Unit
            </span>
            <span className="font-display text-sm font-bold text-zinc-900 tabular-nums">
              {formatNumber(filteredTotalUnits)} unit
            </span>
          </div>
          <div className="px-3.5 py-2 bg-white border border-[#EAE6E0] rounded-xl">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Nilai Aset
            </span>
            <span className="font-display text-sm font-bold text-zinc-900 tabular-nums">
              {formatIDR(filteredTotalValue)}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Toolbar */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU, nama barang, rak..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 bg-[#F4F2EE] rounded-full self-start sm:self-auto">
            {(
              [
                ['all', 'Semua'],
                ['safe', 'Aman'],
                ['low', 'Menipis'],
                ['empty', 'Habis'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHealthFilter(key)}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  healthFilter === key
                    ? 'bg-[#E87C52] text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onImportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onPrintLabels()}
            disabled={inventory.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Cetak Label</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={onAddItem}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah SKU</span>
          </button>
        </div>
      </div>

      {/* Data Container (No Horizontal Sliding) */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-[#F3F0EB]">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 px-5 flex items-center gap-4">
                <div className="h-9 w-9 bg-[#F4F2EE] rounded-xl animate-pulse shrink-0" />
                <div className="h-3.5 flex-1 bg-[#F4F2EE] rounded animate-pulse" />
                <div className="h-3.5 w-20 bg-[#F4F2EE] rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-zinc-800">
              Tidak ada barang yang sesuai filter
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Ubah kata kunci pencarian atau tambahkan SKU baru ke database gudang.
            </p>
            <button
              type="button"
              onClick={onAddItem}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Barang Pertama</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Fixed-Fit Table (Zero Horizontal Scroll) */}
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-3 w-[32%]">Barang &amp; SKU</th>
                  <th className="py-3 px-2 w-[11%]">Rak</th>
                  <th className="py-3 px-2 w-[13%] text-right">Stok</th>
                  <th className="py-3 px-2 w-[13%] text-right">Rata² / Hari</th>
                  <th className="py-3 px-2 w-[14%] text-right">Harga</th>
                  <th className="py-3 pl-2 pr-5 w-[17%] text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filtered.map((item) => {
                  const health = getStockHealth(item);
                  const vel = velocityBySku.get(item.sku);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#FAF9F7] transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Klik untuk ubah gambar atau detail SKU"
                            className="shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/30"
                          >
                            <SkuThumbnail
                              src={item.imageUrl}
                              alt={item.name}
                              size="md"
                            />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-zinc-900 truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-zinc-500 mt-0.5 truncate">
                              <span className="font-mono text-zinc-700">
                                {item.sku}
                              </span>{' '}
                              · {item.category}
                              {item.supplier ? ` · ${item.supplier}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-2 font-mono text-xs text-zinc-600 truncate">
                        {item.location || '-'}
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div>
                          <span className="font-semibold text-zinc-900">
                            {formatNumber(item.stock)}
                          </span>{' '}
                          <span className="text-xs text-zinc-500">{item.unit}</span>
                        </div>
                        <div className="mt-0.5">{renderStatus(health)}</div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-zinc-900">
                          {formatDecimal(vel?.avgPerDay || 0)}
                          <span className="text-xs font-normal text-zinc-500">
                            /hr
                          </span>
                        </div>
                        {vel?.daysOfCover !== null &&
                          vel?.daysOfCover !== undefined && (
                            <div
                              className={`text-[11px] truncate ${
                                vel.daysOfCover <= 3
                                  ? 'text-red-600 font-medium'
                                  : vel.daysOfCover <= 7
                                  ? 'text-amber-600 font-medium'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {vel.daysOfCover === 0
                                ? 'Habis'
                                : `~${vel.daysOfCover} hr lagi`}
                            </div>
                          )}
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-zinc-700 truncate">
                        {formatIDR(item.unitPrice)}
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => onQuickMove(item, 'IN')}
                            title="Barang Masuk"
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                          >
                            <ArrowDownLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickMove(item, 'OUT')}
                            title="Barang Keluar"
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintLabels([item.id])}
                            title="Cetak Label Barcode"
                            aria-label={`Cetak label ${item.sku}`}
                            className="p-1.5 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg transition-colors"
                          >
                            <ScanBarcode className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Edit Barang"
                            className="p-1.5 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            title="Hapus Barang"
                            className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile Stacked Rows (Zero Horizontal Scroll) */}
            <div className="md:hidden divide-y divide-[#F3F0EB]">
              {filtered.map((item) => {
                const health = getStockHealth(item);
                const vel = velocityBySku.get(item.sku);
                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="shrink-0 rounded-xl"
                        >
                          <SkuThumbnail
                            src={item.imageUrl}
                            alt={item.name}
                            size="md"
                          />
                        </button>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">
                            <span className="font-mono text-zinc-700">
                              {item.sku}
                            </span>{' '}
                            · {item.location || 'Tanpa rak'}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0">{renderStatus(health)}</div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs pt-1">
                      <div className="flex items-center gap-4 tabular-nums">
                        <div>
                          <span className="text-zinc-400 block text-[11px]">
                            Stok
                          </span>
                          <span className="font-mono font-semibold text-zinc-900">
                            {formatNumber(item.stock)} {item.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-400 block text-[11px]">
                            Rata²/Hari
                          </span>
                          <span className="font-mono font-semibold text-zinc-900">
                            {formatDecimal(vel?.avgPerDay || 0)}/hr
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-400 block text-[11px]">
                            Harga
                          </span>
                          <span className="font-mono text-zinc-700">
                            {formatIDR(item.unitPrice)}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onQuickMove(item, 'IN')}
                          title="Barang Masuk"
                          className="p-2 text-emerald-700 hover:bg-emerald-50 rounded-lg"
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickMove(item, 'OUT')}
                          title="Barang Keluar"
                          className="p-2 text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintLabels([item.id])}
                          title="Cetak Label"
                          className="p-2 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg"
                        >
                          <ScanBarcode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          title="Edit"
                          className="p-2 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item)}
                          title="Hapus"
                          className="p-2 text-zinc-400 hover:text-red-600 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
