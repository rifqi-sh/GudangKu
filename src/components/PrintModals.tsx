import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Printer, X } from 'lucide-react';
import type { InventoryItem, StockTransaction } from '../types/warehouse';
import { formatDateTime, formatIDR, formatNumber } from '../lib/format';
import { BarcodeSvg } from './BarcodeSvg';

function triggerPortalPrint() {
  document.body.classList.add('is-printing');
  const cleanup = () => {
    document.body.classList.remove('is-printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  // Small delay ensures React Portal DOM is painted before print dialog opens
  requestAnimationFrame(() => {
    window.print();
    setTimeout(cleanup, 1000);
  });
}

/* -------------------------------------------------------------------------- */
/* 1. Print SKU & Shelf Barcode Labels Modal                                  */
/* -------------------------------------------------------------------------- */

interface PrintLabelsModalProps {
  open: boolean;
  inventory: InventoryItem[];
  initialSelectedIds?: string[];
  onClose: () => void;
}

export function PrintLabelsModal({
  open,
  inventory,
  initialSelectedIds,
  onClose,
}: PrintLabelsModalProps) {
  const [countsById, setCountsById] = useState<Record<string, number>>({});
  const [labelSize, setLabelSize] = useState<'medium' | 'compact'>('medium');
  const [showLocation, setShowLocation] = useState(true);
  const [showPrice, setShowPrice] = useState(false);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, number> = {};
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      initialSelectedIds.forEach((id) => {
        next[id] = 1;
      });
    } else {
      inventory.slice(0, 6).forEach((item) => {
        next[item.id] = 1;
      });
    }
    setCountsById(next);
  }, [open, initialSelectedIds, inventory]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('is-printing');
    };
  }, []);

  const expandedLabels = useMemo(() => {
    const list: { item: InventoryItem; copyIdx: number }[] = [];
    inventory.forEach((item) => {
      const count = Math.max(0, Math.min(40, countsById[item.id] || 0));
      for (let i = 0; i < count; i++) {
        list.push({ item, copyIdx: i + 1 });
      }
    });
    return list;
  }, [inventory, countsById]);

  if (!open) return null;

  const selectedCount = Object.values(countsById).filter((c) => c > 0).length;

  const toggleItem = (id: string) => {
    setCountsById((prev) => ({
      ...prev,
      [id]: prev[id] > 0 ? 0 : 1,
    }));
  };

  const setItemCount = (id: string, val: number) => {
    setCountsById((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(40, val || 0)),
    }));
  };

  const selectAll = () => {
    const next: Record<string, number> = {};
    inventory.forEach((it) => {
      next[it.id] = countsById[it.id] > 0 ? countsById[it.id] : 1;
    });
    setCountsById(next);
  };

  const clearAll = () => {
    setCountsById({});
  };

  const renderLabelGrid = (isPrintSheet: boolean) => (
    <div
      className={`grid gap-3 ${
        labelSize === 'compact'
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2'
      } ${isPrintSheet ? 'bg-white p-1' : ''}`}
    >
      {expandedLabels.map(({ item, copyIdx }) => (
        <div
          key={`${item.id}-${copyIdx}`}
          className={`border border-zinc-300 rounded-lg bg-white flex flex-col justify-between break-inside-avoid ${
            labelSize === 'compact' ? 'p-2.5' : 'p-3.5'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p
              className={`font-display font-bold text-zinc-900 leading-tight line-clamp-2 ${
                labelSize === 'compact' ? 'text-[11px]' : 'text-xs'
              }`}
            >
              {item.name}
            </p>
            {showLocation && item.location && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-zinc-100 text-zinc-700 rounded shrink-0">
                {item.location}
              </span>
            )}
          </div>

          <div className="my-2">
            <BarcodeSvg
              value={item.sku}
              height={labelSize === 'compact' ? 32 : 42}
              className="w-full h-auto"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-700">
            <span className="font-bold tracking-wider">{item.sku}</span>
            <span className="text-zinc-500">
              {showPrice ? formatIDR(item.unitPrice) : item.unit}
            </span>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-4xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Cetak Label Barcode SKU &amp; Rak
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Barcode Code-128 siap dipindai menggunakan scanner USB / Bluetooth di laptop Anda
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal cetak label"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#F0EDE8]">
            {/* Left: SKU Picker & Label Options */}
            <div className="lg:col-span-5 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-800">
                  Pilih Barang ({selectedCount} SKU · {expandedLabels.length} stiker)
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={selectAll}
                    className="font-semibold text-[#E87C52] hover:underline"
                  >
                    Pilih Semua
                  </button>
                  <span className="text-zinc-300">|</span>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-zinc-500 hover:text-zinc-800"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto border border-[#EAE6E0] rounded-xl divide-y divide-[#F3F0EB]">
                {inventory.map((item) => {
                  const count = countsById[item.id] || 0;
                  const checked = count > 0;
                  return (
                    <div
                      key={item.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#FAF9F7]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#E87C52] border-[#E87C52] text-white'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-500 truncate">
                            {item.sku} · {item.location || '-'}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-zinc-400">Qty</span>
                        <input
                          type="number"
                          min="0"
                          max="40"
                          value={count}
                          onChange={(e) =>
                            setItemCount(item.id, Number(e.target.value))
                          }
                          aria-label={`Jumlah label ${item.sku}`}
                          className="w-12 px-1.5 py-1 text-xs font-mono text-center border border-[#EAE6E0] rounded-lg"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#F0EDE8]">
                <p className="text-xs font-semibold text-zinc-800">
                  Pengaturan Label
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLabelSize('medium')}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      labelSize === 'medium'
                        ? 'bg-[#FFF3ED] border-[#E87C52] text-[#C85930]'
                        : 'bg-white border-[#EAE6E0] text-zinc-600'
                    }`}
                  >
                    Standar Rak (2 Kolom)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLabelSize('compact')}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      labelSize === 'compact'
                        ? 'bg-[#FFF3ED] border-[#E87C52] text-[#C85930]'
                        : 'bg-white border-[#EAE6E0] text-zinc-600'
                    }`}
                  >
                    Kompak Stiker (3 Kolom)
                  </button>
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-xs text-zinc-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showLocation}
                      onChange={(e) => setShowLocation(e.target.checked)}
                      className="accent-[#E87C52]"
                    />
                    <span>Tampilkan Lokasi Rak</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPrice}
                      onChange={(e) => setShowPrice(e.target.checked)}
                      className="accent-[#E87C52]"
                    />
                    <span>Tampilkan Harga</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Right: Live Printable Sheet Preview */}
            <div className="lg:col-span-7 p-4 bg-[#FAF9F7]">
              <p className="text-xs font-semibold text-zinc-500 mb-3">
                Pratinjau Kertas Label ({expandedLabels.length} stiker)
              </p>
              {expandedLabels.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-zinc-500 border border-dashed border-[#EAE6E0] rounded-xl bg-white">
                  Centang minimal 1 SKU di sebelah kiri untuk mencetak label barcode.
                </div>
              ) : (
                renderLabelGrid(false)
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F0EDE8] bg-white shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={expandedLabels.length === 0}
              onClick={triggerPortalPrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      </div>

      {createPortal(
        <div id="print-portal" className="hidden print:block bg-white text-black">
          {renderLabelGrid(true)}
        </div>,
        document.body
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Print Movement / PO / Delivery Order Document Modal                     */
/* -------------------------------------------------------------------------- */

interface PrintDocumentModalProps {
  open: boolean;
  transactions: StockTransaction[];
  inventory: InventoryItem[];
  onClose: () => void;
}

export function PrintDocumentModal({
  open,
  transactions,
  inventory,
  onClose,
}: PrintDocumentModalProps) {
  useEffect(() => {
    return () => {
      document.body.classList.remove('is-printing');
    };
  }, []);

  const itemMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    inventory.forEach((it) => map.set(it.sku, it));
    return map;
  }, [inventory]);

  if (!open || transactions.length === 0) return null;

  const primary = transactions[0];
  const types = Array.from(new Set(transactions.map((t) => t.type)));
  const docTitle =
    types.length === 1 && types[0] === 'IN'
      ? 'BUKTI PENERIMAAN BARANG GUDANG'
      : types.length === 1 && types[0] === 'OUT'
      ? 'SURAT JALAN / PENGELUARAN BARANG'
      : types.length === 1 && types[0] === 'RETURN'
      ? 'BUKTI PENERIMAAN BARANG RETUR'
      : types.length === 1 && types[0] === 'ADJUST'
      ? 'BERITA ACARA STOCK OPNAME'
      : 'BUKTI MUTASI STOK GUDANG';

  const totalUnits = transactions.reduce(
    (sum, t) => sum + (Number(t.qty) || 0),
    0
  );
  const totalValue = transactions.reduce((sum, t) => {
    const unitPrice = Number(itemMap.get(t.sku)?.unitPrice) || 0;
    return sum + (Number(t.qty) || 0) * unitPrice;
  }, 0);

  const renderDocumentBody = () => (
    <div className="bg-white text-zinc-900 p-6 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-zinc-900">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-zinc-900">
            GudangLaju WMS
          </p>
          <h4 className="font-display text-xl font-bold text-zinc-900 mt-1">
            {docTitle}
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            Dokumen Resmi Pencatatan Arus Barang Gudang
          </p>
        </div>

        <div className="text-xs space-y-1 sm:text-right font-mono">
          <div>
            <span className="text-zinc-500">No. Dokumen: </span>
            <strong className="text-zinc-900">
              {primary.reference || primary.id.toUpperCase()}
            </strong>
          </div>
          <div>
            <span className="text-zinc-500">Waktu: </span>
            <span className="text-zinc-800">
              {formatDateTime(primary.timestamp)}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">PIC: </span>
            <span className="text-zinc-800">{primary.pic || 'Admin Gudang'}</span>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-zinc-300 bg-zinc-50 text-zinc-600">
            <th className="py-2.5 px-2 w-8">No</th>
            <th className="py-2.5 px-2">SKU &amp; Barcode</th>
            <th className="py-2.5 px-2">Nama Barang</th>
            <th className="py-2.5 px-2">Jenis</th>
            <th className="py-2.5 px-2 text-right">Qty</th>
            <th className="py-2.5 px-2 text-right">Saldo</th>
            <th className="py-2.5 px-2 text-right">Estimasi Nilai</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200">
          {transactions.map((tx, idx) => {
            const matched = itemMap.get(tx.sku);
            const estValue =
              (Number(tx.qty) || 0) * (Number(matched?.unitPrice) || 0);
            return (
              <tr key={tx.id}>
                <td className="py-2.5 px-2 font-mono text-zinc-500">
                  {idx + 1}
                </td>
                <td className="py-2.5 px-2">
                  <div className="w-24 mb-1">
                    <BarcodeSvg value={tx.sku} height={22} className="w-full" />
                  </div>
                  <span className="font-mono font-semibold text-zinc-900">
                    {tx.sku}
                  </span>
                </td>
                <td className="py-2.5 px-2">
                  <div className="font-semibold text-zinc-900">
                    {tx.itemName}
                  </div>
                  {tx.notes && (
                    <div className="text-[11px] text-zinc-500">{tx.notes}</div>
                  )}
                </td>
                <td className="py-2.5 px-2 font-semibold">
                  {tx.type === 'IN'
                    ? 'Masuk'
                    : tx.type === 'OUT'
                    ? 'Keluar'
                    : tx.type === 'RETURN'
                    ? tx.returnCondition === 'DAMAGED'
                      ? 'Retur (Rusak/Karantina)'
                      : 'Retur (Baik/Layak)'
                    : 'Opname'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums">
                  {formatNumber(tx.qty)} {matched?.unit || 'unit'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-zinc-600 tabular-nums">
                  {formatNumber(tx.stockBefore)} &rarr;{' '}
                  {formatNumber(tx.stockAfter)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                  {formatIDR(estValue)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-zinc-900 font-bold bg-zinc-50">
            <td colSpan={4} className="py-2.5 px-2 text-right">
              TOTAL ({transactions.length} SKU)
            </td>
            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
              {formatNumber(totalUnits)}
            </td>
            <td className="py-2.5 px-2" />
            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
              {formatIDR(totalValue)}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Signatures */}
      <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
        <div>
          <p className="text-zinc-500">Dibuat Oleh (Admin Gudang)</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="font-semibold text-zinc-800 mt-1.5">
            {primary.pic || 'Admin Gudang'}
          </p>
        </div>
        <div>
          <p className="text-zinc-500">Diperiksa Oleh (Supervisor)</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="text-zinc-400 mt-1.5">( ................................ )</p>
        </div>
        <div>
          <p className="text-zinc-500">Diserahkan / Diterima Oleh</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="text-zinc-400 mt-1.5">( ................................ )</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-4xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Pratinjau Dokumen Bukti Mutasi / Surat Jalan
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Menampilkan {transactions.length} baris transaksi
                {primary.reference ? ` untuk dokumen ${primary.reference}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau dokumen"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#F4F2EE] p-4 sm:p-6">
            <div className="border border-[#EAE6E0] rounded-xl overflow-hidden shadow-xs">
              {renderDocumentBody()}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F0EDE8] bg-white shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={triggerPortalPrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      </div>

      {createPortal(
        <div id="print-portal" className="hidden print:block bg-white text-black">
          {renderDocumentBody()}
        </div>,
        document.body
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Print Restock / Purchase Order Plan Modal                               */
/* -------------------------------------------------------------------------- */

export interface PrintablePoLine {
  item: InventoryItem;
  leadTimeDays: number;
  salesOut: number;
  plannedQty: number;
  estimatedCost: number;
}

interface PrintPurchaseOrderModalProps {
  open: boolean;
  lines: PrintablePoLine[];
  basisLabel: string;
  targetDays: number;
  onClose: () => void;
}

export function PrintPurchaseOrderModal({
  open,
  lines,
  basisLabel,
  targetDays,
  onClose,
}: PrintPurchaseOrderModalProps) {
  useEffect(() => {
    return () => {
      document.body.classList.remove('is-printing');
    };
  }, []);

  if (!open || lines.length === 0) return null;

  const totalUnits = lines.reduce((s, l) => s + l.plannedQty, 0);
  const totalBudget = lines.reduce((s, l) => s + l.estimatedCost, 0);
  const poDate = new Date();
  const poNo = `PO-PLAN-${poDate.toISOString().slice(0, 10).replace(/-/g, '')}`;

  const renderPoBody = () => (
    <div className="bg-white text-zinc-900 p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-zinc-900">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-zinc-900">
            GudangLaju WMS
          </p>
          <h4 className="font-display text-xl font-bold text-zinc-900 mt-1">
            RENCANA PEMBELIAN &amp; RE-STOK (PO)
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            Basis Perhitungan: {basisLabel} · Target Cakupan {targetDays} Hari + Lead Time
          </p>
        </div>

        <div className="text-xs space-y-1 sm:text-right font-mono">
          <div>
            <span className="text-zinc-500">No. Dokumen: </span>
            <strong className="text-zinc-900">{poNo}</strong>
          </div>
          <div>
            <span className="text-zinc-500">Tanggal: </span>
            <span className="text-zinc-800">
              {formatDateTime(poDate.toISOString())}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">Total Item: </span>
            <strong className="text-zinc-900">{lines.length} SKU</strong>
          </div>
        </div>
      </div>

      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-zinc-300 bg-zinc-50 text-zinc-600">
            <th className="py-2.5 px-2 w-8">No</th>
            <th className="py-2.5 px-2">SKU &amp; Nama Barang</th>
            <th className="py-2.5 px-2">Pemasok</th>
            <th className="py-2.5 px-2 text-right">Stok Kini</th>
            <th className="py-2.5 px-2 text-right">Keluar ({basisLabel})</th>
            <th className="py-2.5 px-2 text-right">Order Qty</th>
            <th className="py-2.5 px-2 text-right">Harga Satuan</th>
            <th className="py-2.5 px-2 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200">
          {lines.map((line, idx) => (
            <tr key={line.item.id}>
              <td className="py-2.5 px-2 font-mono text-zinc-500">{idx + 1}</td>
              <td className="py-2.5 px-2">
                <div className="font-semibold text-zinc-900">
                  {line.item.name}
                </div>
                <div className="font-mono text-[11px] text-zinc-500">
                  {line.item.sku}
                </div>
              </td>
              <td className="py-2.5 px-2 text-zinc-700">
                {line.item.supplier || '-'} (LT {line.leadTimeDays} hr)
              </td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                {formatNumber(line.item.stock)} {line.item.unit}
              </td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                {formatNumber(line.salesOut)} {line.item.unit}
              </td>
              <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums">
                {formatNumber(line.plannedQty)} {line.item.unit}
              </td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                {formatIDR(line.item.unitPrice)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono font-semibold tabular-nums">
                {formatIDR(line.estimatedCost)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-zinc-900 font-bold bg-zinc-50">
            <td colSpan={5} className="py-2.5 px-2 text-right">
              TOTAL RENCANA PEMBELIAN ({lines.length} SKU)
            </td>
            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
              {formatNumber(totalUnits)}
            </td>
            <td className="py-2.5 px-2" />
            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
              {formatIDR(totalBudget)}
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
        <div>
          <p className="text-zinc-500">Disusun Oleh (Admin Gudang)</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="text-zinc-400 mt-1.5">( ................................ )</p>
        </div>
        <div>
          <p className="text-zinc-500">Disetujui Oleh (Manager / Owner)</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="text-zinc-400 mt-1.5">( ................................ )</p>
        </div>
        <div>
          <p className="text-zinc-500">Bagian Pembelian / Finance</p>
          <div className="h-16 border-b border-zinc-300 mt-4" />
          <p className="text-zinc-400 mt-1.5">( ................................ )</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-4xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Pratinjau Rencana Pembelian (PO)
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                {lines.length} SKU terpilih · Estimasi total {formatIDR(totalBudget)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau PO"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#F4F2EE] p-4 sm:p-6">
            <div className="border border-[#EAE6E0] rounded-xl overflow-hidden shadow-xs">
              {renderPoBody()}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F0EDE8] bg-white shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={triggerPortalPrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      </div>

      {createPortal(
        <div id="print-portal" className="hidden print:block bg-white text-black">
          {renderPoBody()}
        </div>,
        document.body
      )}
    </>
  );
}
