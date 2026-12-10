import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DateFilter,
  InventoryItem,
  MovementType,
  StockTransaction,
} from '../types/warehouse';
import {
  computeSkuSalesVelocity,
  downloadCsv,
  filterTransactionsByDate,
  formatDateTime,
  formatDecimal,
  formatIDR,
  formatNumber,
  getPeriodDaysCount,
} from '../lib/format';
import { DateFilterPicker } from './DateFilterPicker';

interface MovementsViewProps {
  transactions: StockTransaction[];
  inventory: InventoryItem[];
  dateFilter: DateFilter;
  onDateFilterChange: (next: DateFilter) => void;
  onRecordMovement: (defaultType?: MovementType) => void;
  onEditTransaction: (tx: StockTransaction) => void;
  onDeleteTransaction: (tx: StockTransaction) => Promise<void>;
  onPrintTransactionDoc: (tx: StockTransaction) => void;
}

export function MovementsView({
  transactions,
  inventory,
  dateFilter,
  onDateFilterChange,
  onRecordMovement,
  onEditTransaction,
  onDeleteTransaction,
  onPrintTransactionDoc,
}: MovementsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | MovementType>('ALL');
  const [confirmDeleteTx, setConfirmDeleteTx] =
    useState<StockTransaction | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const dateFiltered = useMemo(
    () => filterTransactionsByDate(transactions, dateFilter),
    [transactions, dateFilter]
  );

  const periodDays = useMemo(
    () => getPeriodDaysCount(dateFilter, transactions),
    [dateFilter, transactions]
  );

  const skuVelocities = useMemo(
    () => computeSkuSalesVelocity(inventory, dateFiltered, periodDays),
    [inventory, dateFiltered, periodDays]
  );

  const velocityBySku = useMemo(() => {
    const map = new Map<
      string,
      { totalOut: number; avgPerDay: number; daysOfCover: number | null; unit: string }
    >();
    skuVelocities.forEach((v) => {
      map.set(v.item.sku, {
        totalOut: v.totalOut,
        avgPerDay: v.avgPerDay,
        daysOfCover: v.daysOfCover,
        unit: v.item.unit,
      });
    });
    return map;
  }, [skuVelocities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateFiltered.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (!q) return true;
      return (
        tx.sku.toLowerCase().includes(q) ||
        tx.itemName.toLowerCase().includes(q) ||
        tx.reference.toLowerCase().includes(q) ||
        tx.pic.toLowerCase().includes(q) ||
        tx.notes.toLowerCase().includes(q)
      );
    });
  }, [dateFiltered, search, typeFilter]);

  const movementSummary = useMemo(() => {
    const priceBySku = new Map<string, number>();
    let totalUnits = 0;
    let totalAssetValue = 0;
    inventory.forEach((it) => {
      const stock = Number(it.stock) || 0;
      const price = Number(it.unitPrice) || 0;
      priceBySku.set(it.sku, price);
      totalUnits += stock;
      totalAssetValue += stock * price;
    });

    let inQty = 0;
    let inValue = 0;
    let outQty = 0;
    let outValue = 0;
    let returnGoodQty = 0;
    let returnDamagedQty = 0;

    filtered.forEach((tx) => {
      const qty = Number(tx.qty) || 0;
      const price = priceBySku.get(tx.sku) || 0;
      if (tx.type === 'IN') {
        inQty += qty;
        inValue += qty * price;
      } else if (tx.type === 'OUT') {
        outQty += qty;
        outValue += qty * price;
      } else if (tx.type === 'RETURN') {
        if (tx.returnCondition === 'DAMAGED') returnDamagedQty += qty;
        else returnGoodQty += qty;
      }
    });

    return {
      totalUnits,
      totalAssetValue,
      inQty,
      inValue,
      outQty,
      outValue,
      returnGoodQty,
      returnDamagedQty,
    };
  }, [inventory, filtered]);

  const handleExportCsv = () => {
    downloadCsv(
      `mutasi-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Waktu',
        'Tipe',
        'Kondisi Retur',
        'SKU',
        'Nama Barang',
        'Qty',
        'Stok Awal',
        'Stok Akhir',
        'Rata-rata Jual / Hari (SKU)',
        'Referensi',
        'PIC',
        'Catatan',
      ],
      filtered.map((t) => {
        const vel = velocityBySku.get(t.sku);
        const condLabel =
          t.type === 'RETURN'
            ? t.returnCondition === 'DAMAGED'
              ? 'Rusak (Karantina)'
              : 'Baik (Layak)'
            : '-';
        return [
          t.timestamp,
          t.type,
          condLabel,
          t.sku,
          t.itemName,
          t.qty,
          t.stockBefore,
          t.stockAfter,
          vel ? Number(vel.avgPerDay.toFixed(2)) : 0,
          t.reference,
          t.pic,
          t.notes,
        ];
      })
    );
  };

  const renderTypeLabel = (tx: StockTransaction) => {
    if (tx.type === 'IN') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
          Masuk
        </span>
      );
    }
    if (tx.type === 'OUT') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          Keluar
        </span>
      );
    }
    if (tx.type === 'RETURN') {
      const isDamaged = tx.returnCondition === 'DAMAGED';
      return (
        <div className="leading-tight">
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              isDamaged ? 'text-red-700' : 'text-teal-700'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            Retur
          </span>
          <p
            className={`text-[11px] font-medium ${
              isDamaged ? 'text-red-600' : 'text-teal-600'
            }`}
          >
            {isDamaged ? 'Rusak (Karantina)' : 'Baik (Layak)'}
          </p>
        </div>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        Opname
      </span>
    );
  };

  const renderQtyChange = (tx: StockTransaction) => {
    if (tx.type === 'IN') {
      return {
        text: `+${formatNumber(tx.qty)}`,
        color: 'text-emerald-600',
      };
    }
    if (tx.type === 'OUT') {
      return {
        text: `-${formatNumber(tx.qty)}`,
        color: 'text-red-600',
      };
    }
    if (tx.type === 'RETURN') {
      if (tx.returnCondition === 'DAMAGED') {
        return {
          text: `${formatNumber(tx.qty)} karantina`,
          color: 'text-red-600',
        };
      }
      return {
        text: `+${formatNumber(tx.qty)} layak`,
        color: 'text-teal-700',
      };
    }
    return {
      text: `Set ${formatNumber(tx.stockAfter)}`,
      color: 'text-amber-600',
    };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-900">
            Riwayat Mutasi Stok &amp; Retur
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Jejak audit barang masuk, keluar, penerimaan retur (layak &amp; karantina), opname, dan rata-rata penjualan per SKU
          </p>
        </div>

        <div className="self-start sm:self-auto">
          <DateFilterPicker
            dateFilter={dateFilter}
            onDateFilterChange={onDateFilterChange}
            popoverAlign="left"
          />
        </div>
      </div>

      <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU, no. dokumen PO/DO, PIC..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          <div className="inline-flex flex-wrap items-center p-1 bg-[#F4F2EE] rounded-2xl sm:rounded-full self-start sm:self-auto">
            {(
              [
                ['ALL', 'Semua'],
                ['IN', 'Masuk'],
                ['OUT', 'Keluar'],
                ['RETURN', 'Retur'],
                ['ADJUST', 'Opname'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === key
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
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor Log</span>
          </button>
          <button
            type="button"
            onClick={() => onRecordMovement('IN')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Mutasi</span>
          </button>
        </div>
      </div>

      {/* Live Stock, Return & Movement Value Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Total Unit Gudang
          </p>
          <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
            {formatNumber(movementSummary.totalUnits)} unit
          </p>
        </div>
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Nilai Aset Gudang
          </p>
          <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
            {formatIDR(movementSummary.totalAssetValue)}
          </p>
        </div>
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Masuk (Filter Aktif)
          </p>
          <p className="font-display text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">
            +{formatNumber(movementSummary.inQty)} unit
          </p>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            +{formatIDR(movementSummary.inValue)}
          </p>
        </div>
        <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Keluar (Filter Aktif)
          </p>
          <p className="font-display text-lg font-bold text-red-600 mt-0.5 tabular-nums">
            -{formatNumber(movementSummary.outQty)} unit
          </p>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            -{formatIDR(movementSummary.outValue)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500">
            Retur (Layak / Karantina)
          </p>
          <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
            {formatNumber(
              movementSummary.returnGoodQty + movementSummary.returnDamagedQty
            )}{' '}
            unit
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            <span className="text-teal-700 font-medium">
              +{formatNumber(movementSummary.returnGoodQty)} baik
            </span>{' '}
            ·{' '}
            <span className="text-red-600 font-medium">
              {formatNumber(movementSummary.returnDamagedQty)} rusak
            </span>
          </p>
        </div>
      </div>

      {/* Data Container (Zero Horizontal Scroll) */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-zinc-800">
              Tidak ada mutasi stok pada periode ini
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Ubah periode tanggal atau catat transaksi mutasi barang baru.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {dateFilter.mode !== 'all' && (
                <button
                  type="button"
                  onClick={() =>
                    onDateFilterChange({ ...dateFilter, mode: 'all' })
                  }
                  className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
                >
                  Tampilkan Semua Periode
                </button>
              )}
              <button
                type="button"
                onClick={() => onRecordMovement('IN')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Mutasi</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Fixed-Fit Table (Zero Horizontal Scroll) */}
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-2 w-[23%]">Barang &amp; Waktu</th>
                  <th className="py-3 px-2 w-[12%]">Jenis</th>
                  <th className="py-3 px-2 w-[13%] text-right">
                    Perubahan &amp; Saldo
                  </th>
                  <th className="py-3 px-2 w-[13%] text-right">
                    Rata² Jual / SKU
                  </th>
                  <th className="py-3 px-2 w-[14%]">Referensi &amp; PIC</th>
                  <th className="py-3 px-2 w-[13%]">Catatan</th>
                  <th className="py-3 pl-2 pr-5 w-[12%] text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filtered.map((tx) => {
                  const qtyDisplay = renderQtyChange(tx);
                  const vel = velocityBySku.get(tx.sku);
                  return (
                    <tr key={tx.id} className="hover:bg-[#FAF9F7]">
                      <td className="py-3.5 pl-5 pr-2">
                        <div className="font-semibold text-zinc-900 truncate">
                          {tx.itemName}
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5 tabular-nums truncate">
                          <span className="font-mono text-zinc-700">
                            {tx.sku}
                          </span>{' '}
                          · {formatDateTime(tx.timestamp)}
                        </div>
                      </td>

                      <td className="py-3.5 px-2">{renderTypeLabel(tx)}</td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className={`font-semibold text-xs ${qtyDisplay.color}`}>
                          {qtyDisplay.text}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {formatNumber(tx.stockBefore)} &rarr;{' '}
                          <strong className="text-zinc-800">
                            {formatNumber(tx.stockAfter)}
                          </strong>
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-xs text-zinc-900">
                          {formatDecimal(vel?.avgPerDay || 0)}{' '}
                          <span className="font-sans font-normal text-zinc-500">
                            {vel?.unit || 'unit'}/hr
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Keluar {formatNumber(vel?.totalOut || 0)}
                        </div>
                      </td>

                      <td className="py-3.5 px-2">
                        <div className="font-mono text-xs text-zinc-800 truncate">
                          {tx.reference || '-'}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          PIC: {tx.pic || '-'}
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-xs text-zinc-600 truncate">
                        {tx.notes || '-'}
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onPrintTransactionDoc(tx)}
                            aria-label={`Cetak bukti mutasi ${tx.sku}`}
                            title="Cetak Bukti Mutasi / Surat Jalan"
                            className="p-1.5 text-zinc-600 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] hover:text-zinc-900 rounded-lg transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditTransaction(tx)}
                            aria-label={`Edit mutasi ${tx.sku}`}
                            title="Edit transaksi mutasi"
                            className="p-1.5 text-zinc-600 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] hover:text-[#E87C52] rounded-lg transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setConfirmDeleteTx(tx);
                            }}
                            aria-label={`Hapus mutasi ${tx.sku}`}
                            title="Batalkan / Hapus transaksi mutasi"
                            className="p-1.5 text-zinc-400 bg-white border border-[#EAE6E0] hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
              {filtered.map((tx) => {
                const qtyDisplay = renderQtyChange(tx);
                const vel = velocityBySku.get(tx.sku);
                return (
                  <div key={tx.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {tx.itemName}
                        </p>
                        <p className="text-xs text-zinc-500 tabular-nums truncate">
                          <span className="font-mono text-zinc-700">
                            {tx.sku}
                          </span>{' '}
                          · {formatDateTime(tx.timestamp)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${qtyDisplay.color}`}
                        >
                          {qtyDisplay.text}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {formatNumber(tx.stockBefore)} &rarr;{' '}
                          {formatNumber(tx.stockAfter)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderTypeLabel(tx)}
                        <span className="truncate">
                          · {tx.reference || 'Tanpa ref'} · Rata²{' '}
                          {formatDecimal(vel?.avgPerDay || 0)} {vel?.unit || 'unit'}/hr
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPrintTransactionDoc(tx)}
                          aria-label={`Cetak bukti mutasi ${tx.sku}`}
                          className="p-1.5 text-zinc-600 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-lg"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          aria-label={`Edit mutasi ${tx.sku}`}
                          className="p-1.5 text-zinc-600 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setConfirmDeleteTx(tx);
                          }}
                          aria-label={`Hapus mutasi ${tx.sku}`}
                          className="p-1.5 text-zinc-400 bg-white border border-[#EAE6E0] hover:text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {tx.notes && (
                      <p className="text-xs text-zinc-500 truncate">{tx.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* In-app Delete / Rollback Confirmation Modal */}
      {confirmDeleteTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8]">
              <h3 className="font-display text-base font-bold text-zinc-900">
                Batalkan &amp; Hapus Transaksi?
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!deleteBusy) setConfirmDeleteTx(null);
                }}
                aria-label="Tutup konfirmasi"
                className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="p-3 bg-[#FAF9F7] border border-[#EAE6E0] rounded-xl text-xs space-y-1">
                <p className="font-semibold text-zinc-900">
                  {confirmDeleteTx.itemName} ({confirmDeleteTx.sku})
                </p>
                <p className="text-zinc-600">
                  Jenis:{' '}
                  <strong>
                    {confirmDeleteTx.type === 'IN'
                      ? 'Barang Masuk'
                      : confirmDeleteTx.type === 'OUT'
                      ? 'Barang Keluar'
                      : confirmDeleteTx.type === 'RETURN'
                      ? confirmDeleteTx.returnCondition === 'DAMAGED'
                        ? 'Retur Rusak (Karantina)'
                        : 'Retur Baik (Layak)'
                      : 'Stock Opname'}
                  </strong>{' '}
                  · Qty:{' '}
                  <strong className="font-mono">
                    {formatNumber(confirmDeleteTx.qty)}
                  </strong>
                </p>
                {confirmDeleteTx.reference && (
                  <p className="text-zinc-500 font-mono">
                    Ref: {confirmDeleteTx.reference}
                  </p>
                )}
              </div>

              <p className="text-xs text-zinc-600 leading-relaxed">
                Menghapus transaksi ini akan mengembalikan (rollback) saldo stok barang sesuai posisi sebelum transaksi dicatat.
              </p>

              {deleteError && (
                <p className="text-xs font-medium text-red-600">{deleteError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0EDE8]">
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => setConfirmDeleteTx(null)}
                  className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={async () => {
                    setDeleteBusy(true);
                    setDeleteError('');
                    try {
                      await onDeleteTransaction(confirmDeleteTx);
                      setConfirmDeleteTx(null);
                    } catch (err) {
                      setDeleteError(
                        err instanceof Error
                          ? err.message
                          : 'Gagal menghapus transaksi.'
                      );
                    } finally {
                      setDeleteBusy(false);
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-xl"
                >
                  {deleteBusy ? 'Memproses...' : 'Hapus & Rollback Stok'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
