import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Download,
  RotateCcw,
  ScanBarcode,
  Search,
  TrendingDown,
  Zap,
} from 'lucide-react';
import type { InventoryItem, StockTransaction } from '../types/warehouse';
import {
  downloadCsv,
  formatDecimal,
  formatIDR,
  formatNumber,
  getRollingDaysRange,
  toLocalDateKey,
} from '../lib/format';
import { SkuThumbnail } from './SkuThumbnail';

interface OpnameAndAnalysisViewProps {
  inventory: InventoryItem[];
  transactions: StockTransaction[];
  busy: boolean;
  defaultPic?: string;
  onApplyOpnameBatch: (
    items: { itemId: string; qty: number }[],
    reference: string,
    pic: string,
    notes: string
  ) => Promise<void>;
}

type ActiveSubTab = 'opname' | 'analysis';
type AnalysisWindow = 30 | 60 | 90 | 'all';
type VelocityFilter = 'all' | 'fast' | 'slow' | 'dead';
type AbcFilter = 'all' | 'A' | 'B' | 'C';

export function OpnameAndAnalysisView({
  inventory,
  transactions,
  busy,
  defaultPic = 'Admin Gudang',
  onApplyOpnameBatch,
}: OpnameAndAnalysisViewProps) {
  const [subTab, setSubTab] = useState<ActiveSubTab>('opname');

  /* ------------------------- Sub-tab 1: Stock Opname ------------------------ */
  const [opnameSearch, setOpnameSearch] = useState('');
  const [opnameCategory, setOpnameCategory] = useState('all');
  const [physicalById, setPhysicalById] = useState<Record<string, number>>({});
  const [scanCode, setScanCode] = useState('');
  const [scanMsg, setScanMsg] = useState('');
  const [opnameRef, setOpnameRef] = useState(
    () => `SO-${new Date().toISOString().slice(0, 10)}`
  );
  const [opnamePic, setOpnamePic] = useState(defaultPic || 'Admin Gudang');
  const [opnameNotes, setOpnameNotes] = useState('Audit stock opname berkala');
  const [opnameError, setOpnameError] = useState('');

  useEffect(() => {
    setPhysicalById((prev) => {
      const next: Record<string, number> = {};
      inventory.forEach((it) => {
        next[it.id] =
          prev[it.id] !== undefined ? prev[it.id] : Number(it.stock) || 0;
      });
      return next;
    });
  }, [inventory]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((it) => {
      if (it.category) set.add(it.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const filteredOpnameItems = useMemo(() => {
    const q = opnameSearch.trim().toLowerCase();
    return inventory.filter((it) => {
      if (opnameCategory !== 'all' && it.category !== opnameCategory) {
        return false;
      }
      if (!q) return true;
      return (
        it.sku.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.location.toLowerCase().includes(q)
      );
    });
  }, [inventory, opnameSearch, opnameCategory]);

  const opnameVariance = useMemo(() => {
    let changedSkus = 0;
    let plusUnits = 0;
    let plusValue = 0;
    let minusUnits = 0;
    let minusValue = 0;
    const changedItems: { itemId: string; qty: number }[] = [];

    inventory.forEach((it) => {
      const sys = Number(it.stock) || 0;
      const phys =
        physicalById[it.id] !== undefined ? Number(physicalById[it.id]) : sys;
      const diff = phys - sys;
      const price = Number(it.unitPrice) || 0;
      if (diff !== 0) {
        changedSkus++;
        changedItems.push({ itemId: it.id, qty: Math.max(0, phys) });
        if (diff > 0) {
          plusUnits += diff;
          plusValue += diff * price;
        } else {
          minusUnits += Math.abs(diff);
          minusValue += Math.abs(diff) * price;
        }
      }
    });

    return {
      changedSkus,
      changedItems,
      plusUnits,
      plusValue,
      minusUnits,
      minusValue,
      netValue: plusValue - minusValue,
    };
  }, [inventory, physicalById]);

  const handleOpnameScan = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return;
    setOpnameError('');
    const exact = inventory.find((it) => it.sku.toLowerCase() === q);
    const target =
      exact ||
      inventory.find(
        (it) =>
          it.sku.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)
      );
    if (!target) {
      setScanMsg('');
      setOpnameError(`SKU "${raw}" tidak ditemukan di inventaris.`);
      return;
    }
    setPhysicalById((prev) => {
      const current = prev[target.id] ?? 0;
      return { ...prev, [target.id]: current + 1 };
    });
    setScanMsg(`+1 hitung fisik untuk [${target.sku}] ${target.name}`);
    setScanCode('');
  };

  const resetAllToSystem = () => {
    const next: Record<string, number> = {};
    inventory.forEach((it) => {
      next[it.id] = Number(it.stock) || 0;
    });
    setPhysicalById(next);
    setScanMsg('Stok fisik dikembalikan sesuai stok sistem.');
    setOpnameError('');
  };

  const resetFilteredToZero = () => {
    setPhysicalById((prev) => {
      const next = { ...prev };
      filteredOpnameItems.forEach((it) => {
        next[it.id] = 0;
      });
      return next;
    });
    setScanMsg(
      'Stok fisik baris tampil diset ke 0. Siap untuk scan hitung ulang dari nol.'
    );
    setOpnameError('');
  };

  const handleCommitOpname = async () => {
    if (opnameVariance.changedItems.length === 0) return;
    setOpnameError('');
    try {
      await onApplyOpnameBatch(
        opnameVariance.changedItems,
        opnameRef.trim() || `SO-${new Date().toISOString().slice(0, 10)}`,
        opnamePic.trim() || 'Admin Gudang',
        opnameNotes.trim() || 'Penyesuaian hasil stock opname'
      );
    } catch (err) {
      setOpnameError(
        err instanceof Error ? err.message : 'Gagal menerapkan stock opname.'
      );
    }
  };

  /* -------------------- Sub-tab 2: Turnover & Dead Stock -------------------- */
  const [analysisWindow, setAnalysisWindow] = useState<AnalysisWindow>(60);
  const [velocityFilter, setVelocityFilter] = useState<VelocityFilter>('all');
  const [abcFilter, setAbcFilter] = useState<AbcFilter>('all');
  const [analysisSearch, setAnalysisSearch] = useState('');

  const analysisRows = useMemo(() => {
    const range =
      analysisWindow === 'all' ? null : getRollingDaysRange(analysisWindow);
    const outMap = new Map<string, number>();
    const outFreqMap = new Map<string, number>();

    transactions.forEach((tx) => {
      if (tx.type !== 'OUT') return;
      if (range) {
        const key = toLocalDateKey(tx.timestamp);
        if (!key || key < range.startKey || key > range.endKey) return;
      }
      outMap.set(tx.sku, (outMap.get(tx.sku) || 0) + (Number(tx.qty) || 0));
      outFreqMap.set(tx.sku, (outFreqMap.get(tx.sku) || 0) + 1);
    });

    const periodDays = range ? range.days : 90;

    // ABC Valuation (Pareto based on current asset value)
    const totalWarehouseAsset = inventory.reduce(
      (s, it) => s + (Number(it.stock) || 0) * (Number(it.unitPrice) || 0),
      0
    );
    const sortedByAsset = [...inventory].sort(
      (a, b) =>
        (Number(b.stock) || 0) * (Number(b.unitPrice) || 0) -
        (Number(a.stock) || 0) * (Number(a.unitPrice) || 0)
    );
    const abcById = new Map<string, 'A' | 'B' | 'C'>();
    let cumVal = 0;
    sortedByAsset.forEach((it) => {
      const val = (Number(it.stock) || 0) * (Number(it.unitPrice) || 0);
      cumVal += val;
      const pct = totalWarehouseAsset > 0 ? cumVal / totalWarehouseAsset : 1;
      if (pct <= 0.8 || abcById.size === 0) {
        abcById.set(it.id, 'A');
      } else if (pct <= 0.95) {
        abcById.set(it.id, 'B');
      } else {
        abcById.set(it.id, 'C');
      }
    });

    // Determine median daily outbound among active SKUs to classify Fast vs Slow
    const activeOuts = inventory
      .map((it) => outMap.get(it.sku) || 0)
      .filter((v) => v > 0)
      .sort((a, b) => a - b);
    const medianOut =
      activeOuts.length > 0
        ? activeOuts[Math.floor(activeOuts.length / 2)]
        : 0;

    return inventory
      .map((item) => {
        const totalOut = outMap.get(item.sku) || 0;
        const txCount = outFreqMap.get(item.sku) || 0;
        const avgPerDay = totalOut / periodDays;
        const assetValue =
          (Number(item.stock) || 0) * (Number(item.unitPrice) || 0);
        const daysOfCover =
          avgPerDay > 0 ? Math.floor(item.stock / avgPerDay) : null;

        let velocity: 'fast' | 'slow' | 'dead' = 'slow';
        let recommendation = 'Pantau pergerakan berkala';
        if (totalOut === 0) {
          velocity = 'dead';
          recommendation =
            item.stock > 0
              ? 'Modal tertahan: pertimbangkan promo/bundling atau retur pemasok'
              : 'Belum ada penjualan pada periode ini';
        } else if (
          totalOut >= Math.max(5, medianOut) ||
          (daysOfCover !== null && daysOfCover <= 21)
        ) {
          velocity = 'fast';
          recommendation = 'Jaga stok aman & prioritaskan jadwal re-stok';
        } else {
          velocity = 'slow';
          recommendation = 'Order dalam jumlah kecil sesuai permintaan';
        }

        return {
          item,
          totalOut,
          txCount,
          avgPerDay,
          assetValue,
          daysOfCover,
          abcClass: abcById.get(item.id) || 'C',
          velocity,
          recommendation,
        };
      })
      .sort((a, b) => {
        const rank = { dead: 0, fast: 1, slow: 2 };
        if (velocityFilter === 'dead' || abcFilter !== 'all') {
          return b.assetValue - a.assetValue;
        }
        if (rank[a.velocity] !== rank[b.velocity]) {
          return rank[a.velocity] - rank[b.velocity];
        }
        return b.assetValue - a.assetValue;
      });
  }, [inventory, transactions, analysisWindow, velocityFilter, abcFilter]);

  const filteredAnalysis = useMemo(() => {
    const q = analysisSearch.trim().toLowerCase();
    return analysisRows.filter((r) => {
      if (abcFilter !== 'all' && r.abcClass !== abcFilter) {
        return false;
      }
      if (velocityFilter !== 'all' && r.velocity !== velocityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.item.sku.toLowerCase().includes(q) ||
        r.item.name.toLowerCase().includes(q) ||
        r.item.category.toLowerCase().includes(q)
      );
    });
  }, [analysisRows, abcFilter, velocityFilter, analysisSearch]);

  const analysisSummary = useMemo(() => {
    let fastCount = 0;
    let slowCount = 0;
    let deadCount = 0;
    let deadAssetValue = 0;
    let classACount = 0;
    let classBCount = 0;
    let classCCount = 0;
    let classAValue = 0;
    let totalAsset = 0;

    analysisRows.forEach((r) => {
      totalAsset += r.assetValue;
      if (r.abcClass === 'A') {
        classACount++;
        classAValue += r.assetValue;
      } else if (r.abcClass === 'B') {
        classBCount++;
      } else {
        classCCount++;
      }
      if (r.velocity === 'fast') fastCount++;
      else if (r.velocity === 'slow') slowCount++;
      else {
        deadCount++;
        deadAssetValue += r.assetValue;
      }
    });

    const classAPct =
      totalAsset > 0 ? Math.round((classAValue / totalAsset) * 100) : 0;

    return {
      fastCount,
      slowCount,
      deadCount,
      deadAssetValue,
      classACount,
      classBCount,
      classCCount,
      classAPct,
    };
  }, [analysisRows]);

  const handleExportAnalysis = () => {
    downloadCsv(
      `analisis-perputaran-stok-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        'Nama Barang',
        'Kategori',
        'Kelas ABC',
        'Status Perputaran',
        'Stok Kini',
        'Nilai Aset (Rp)',
        'Total Keluar',
        'Rata2/Hari',
        'Rekomendasi',
      ],
      filteredAnalysis.map((r) => [
        r.item.sku,
        r.item.name,
        r.item.category,
        `Kelas ${r.abcClass}`,
        r.velocity === 'fast'
          ? 'Fast Moving'
          : r.velocity === 'slow'
          ? 'Slow Moving'
          : 'Dead Stock',
        r.item.stock,
        r.assetValue,
        r.totalOut,
        Number(r.avgPerDay.toFixed(2)),
        r.recommendation,
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-900">
            Stock Opname &amp; Analisis Perputaran
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Audit stok fisik massal per rak serta identifikasi barang Fast Moving, Slow Moving, dan Dead Stock
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#F4F2EE] border border-[#EAE6E0] rounded-full self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('opname')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              subTab === 'opname'
                ? 'bg-[#E87C52] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Stock Opname Massal</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analysis')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              subTab === 'analysis'
                ? 'bg-[#E87C52] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Analisis ABC &amp; Dead Stock</span>
          </button>
        </div>
      </div>

      {subTab === 'opname' ? (
        <div className="space-y-4">
          {/* Opname Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                SKU Ada Selisih
              </p>
              <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
                {formatNumber(opnameVariance.changedSkus)} SKU
              </p>
              <p className="text-[11px] text-zinc-400">
                Dari {formatNumber(inventory.length)} SKU terdaftar
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Selisih Lebih (+)
              </p>
              <p className="font-display text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">
                +{formatNumber(opnameVariance.plusUnits)} unit
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                +{formatIDR(opnameVariance.plusValue)}
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Selisih Kurang (-)
              </p>
              <p className="font-display text-lg font-bold text-red-600 mt-0.5 tabular-nums">
                -{formatNumber(opnameVariance.minusUnits)} unit
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                -{formatIDR(opnameVariance.minusValue)}
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Dampak Nilai Bersih
              </p>
              <p
                className={`font-display text-lg font-bold mt-0.5 tabular-nums ${
                  opnameVariance.netValue > 0
                    ? 'text-emerald-600'
                    : opnameVariance.netValue < 0
                    ? 'text-red-600'
                    : 'text-zinc-900'
                }`}
              >
                {opnameVariance.netValue >= 0 ? '+' : ''}
                {formatIDR(opnameVariance.netValue)}
              </p>
              <p className="text-[11px] text-zinc-400">
                Otomatis tercatat di Mutasi
              </p>
            </div>
          </div>

          {/* Controls + USB Scanner + Commit Form */}
          <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-5 relative">
                <ScanBarcode className="w-4 h-4 text-[#E87C52] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleOpnameScan(scanCode);
                    }
                  }}
                  placeholder="Scan barcode USB untuk tambah +1 hitung fisik (+Enter)..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                />
              </div>

              <div className="lg:col-span-4 relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={opnameSearch}
                  onChange={(e) => setOpnameSearch(e.target.value)}
                  placeholder="Filter nama, SKU, atau rak..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  value={opnameCategory}
                  onChange={(e) => setOpnameCategory(e.target.value)}
                  aria-label="Filter kategori opname"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                >
                  <option value="all">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#F0EDE8]">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  No. Dokumen Opname
                </label>
                <input
                  type="text"
                  value={opnameRef}
                  onChange={(e) => setOpnameRef(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-[#EAE6E0] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Petugas Audit (PIC)
                </label>
                <input
                  type="text"
                  value={opnamePic}
                  onChange={(e) => setOpnamePic(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#EAE6E0] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Catatan Audit
                </label>
                <input
                  type="text"
                  value={opnameNotes}
                  onChange={(e) => setOpnameNotes(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#EAE6E0] rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetAllToSystem}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Samakan ke Stok Sistem</span>
                </button>
                <button
                  type="button"
                  onClick={resetFilteredToZero}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-600 bg-[#FAF9F7] border border-[#EAE6E0] hover:bg-zinc-100 rounded-xl"
                >
                  Nol-kan Hitung Fisik (Mode Scan Ulang)
                </button>
              </div>

              <button
                type="button"
                disabled={busy || opnameVariance.changedItems.length === 0}
                onClick={handleCommitOpname}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busy
                    ? 'Menyimpan...'
                    : `Terapkan Opname (${opnameVariance.changedItems.length} SKU Berubah)`}
                </span>
              </button>
            </div>

            {scanMsg && (
              <p className="text-xs font-medium text-emerald-700">{scanMsg}</p>
            )}
            {opnameError && (
              <p className="text-xs font-medium text-red-600">{opnameError}</p>
            )}
          </div>

          {/* Opname Sheet Table (Zero Horizontal Scroll) */}
          <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-2 w-[36%]">Barang &amp; Rak</th>
                  <th className="py-3 px-2 w-[14%] text-right">Stok Sistem</th>
                  <th className="py-3 px-2 w-[18%] text-right">
                    Stok Fisik Aktual
                  </th>
                  <th className="py-3 px-2 w-[15%] text-right">Selisih</th>
                  <th className="py-3 pl-2 pr-5 w-[17%] text-right">
                    Nilai Selisih
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filteredOpnameItems.map((it) => {
                  const sys = Number(it.stock) || 0;
                  const phys =
                    physicalById[it.id] !== undefined
                      ? Number(physicalById[it.id])
                      : sys;
                  const diff = phys - sys;
                  const diffVal = diff * (Number(it.unitPrice) || 0);
                  return (
                    <tr
                      key={it.id}
                      className={`hover:bg-[#FAF9F7] ${
                        diff !== 0 ? 'bg-[#FFFDF9]' : ''
                      }`}
                    >
                      <td className="py-3 pl-5 pr-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SkuThumbnail
                            src={it.imageUrl}
                            alt={it.name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-zinc-900 truncate">
                              {it.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              <span className="font-mono text-zinc-700">
                                {it.sku}
                              </span>{' '}
                              · {it.location || 'Tanpa rak'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-700">
                        {formatNumber(sys)} {it.unit}
                      </td>

                      <td className="py-3 px-2 text-right">
                        <input
                          type="number"
                          min="0"
                          value={phys}
                          onChange={(e) =>
                            setPhysicalById((prev) => ({
                              ...prev,
                              [it.id]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          aria-label={`Stok fisik ${it.sku}`}
                          className={`w-20 px-2.5 py-1 text-xs font-mono font-bold text-right border rounded-lg tabular-nums ${
                            diff !== 0
                              ? 'border-[#E87C52] bg-[#FFF3ED]/70 text-[#C85930]'
                              : 'border-[#EAE6E0] text-zinc-900'
                          }`}
                        />
                      </td>

                      <td className="py-3 px-2 text-right font-mono font-bold tabular-nums">
                        {diff === 0 ? (
                          <span className="text-xs font-normal text-zinc-400">
                            Sesuai
                          </span>
                        ) : diff > 0 ? (
                          <span className="text-emerald-600">
                            +{formatNumber(diff)} {it.unit}
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {formatNumber(diff)} {it.unit}
                          </span>
                        )}
                      </td>

                      <td
                        className={`py-3 pl-2 pr-5 text-right font-mono text-xs font-semibold tabular-nums ${
                          diff > 0
                            ? 'text-emerald-600'
                            : diff < 0
                            ? 'text-red-600'
                            : 'text-zinc-400'
                        }`}
                      >
                        {diff === 0
                          ? '-'
                          : `${diff > 0 ? '+' : ''}${formatIDR(diffVal)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile Stacked Opname Rows */}
            <div className="md:hidden divide-y divide-[#F3F0EB]">
              {filteredOpnameItems.map((it) => {
                const sys = Number(it.stock) || 0;
                const phys =
                  physicalById[it.id] !== undefined
                    ? Number(physicalById[it.id])
                    : sys;
                const diff = phys - sys;
                return (
                  <div key={it.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {it.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {it.sku} · {it.location || '-'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold shrink-0 ${
                          diff > 0
                            ? 'text-emerald-600'
                            : diff < 0
                            ? 'text-red-600'
                            : 'text-zinc-400'
                        }`}
                      >
                        {diff === 0
                          ? 'Sesuai'
                          : `${diff > 0 ? '+' : ''}${formatNumber(diff)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500">
                        Sistem:{' '}
                        <strong className="font-mono text-zinc-800">
                          {formatNumber(sys)} {it.unit}
                        </strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-zinc-500">Fisik:</span>
                        <input
                          type="number"
                          min="0"
                          value={phys}
                          onChange={(e) =>
                            setPhysicalById((prev) => ({
                              ...prev,
                              [it.id]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs font-mono font-bold text-right border border-[#EAE6E0] rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Sub-tab 2: ABC & Fast/Slow/Dead Stock Analysis */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Fast Moving
              </p>
              <p className="font-display text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">
                {formatNumber(analysisSummary.fastCount)} SKU
              </p>
              <p className="text-[11px] text-zinc-400">
                Perputaran tinggi &amp; aktif keluar
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Slow Moving
              </p>
              <p className="font-display text-lg font-bold text-amber-600 mt-0.5 tabular-nums">
                {formatNumber(analysisSummary.slowCount)} SKU
              </p>
              <p className="text-[11px] text-zinc-400">
                Permintaan rendah pada periode ini
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Dead Stock (Mengendap)
              </p>
              <p className="font-display text-lg font-bold text-red-600 mt-0.5 tabular-nums">
                {formatNumber(analysisSummary.deadCount)} SKU
              </p>
              <p className="text-[11px] text-zinc-400">
                0 transaksi keluar pada periode
              </p>
            </div>

            <div className="bg-white border border-[#EAE6E0] rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-zinc-500">
                Modal Tertahan (Dead Stock)
              </p>
              <p className="font-display text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
                {formatIDR(analysisSummary.deadAssetValue)}
              </p>
              <p className="text-[11px] text-zinc-400">
                Kelas A pegang {analysisSummary.classAPct}% nilai gudang
              </p>
            </div>
          </div>

          {/* Penjelasan Kelas ABC: Definisi, Aturan Pareto & Alasan Penerapan */}
          <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Panduan Klasifikasi Kelas ABC (Analisis Pareto Nilai Aset)
              </h3>
              <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed">
                <strong>Aturan Perhitungan:</strong> Seluruh SKU diurutkan dari{' '}
                <strong>Nilai Modal Stok</strong> (<em>Stok × Harga Satuan</em>) terbesar ke
                terkecil, lalu dikelompokkan berdasarkan kontribusi kumulatif terhadap total
                nilai aset gudang menggunakan prinsip <strong>Pareto 80 / 15 / 5</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-[#F6CFC0] bg-[#FFF9F6] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#C85930]">
                    Kelas A · Prioritas Tinggi
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#C85930]">
                    0% – 80% nilai
                  </span>
                </div>
                <p className="text-zinc-700 leading-relaxed">
                  <strong>Definisi:</strong> Kelompok barang bernilai paling tinggi yang
                  menyumbang hingga 80% pertama total modal gudang (minimal 1 SKU teratas).
                </p>
                <p className="text-zinc-500 leading-relaxed">
                  <strong>Aturan Terapan:</strong> Wajib diawasi ketat, lakukan{' '}
                  <em>stock opname</em> lebih sering, dan jaga batas minimum agar tidak
                  kekosongan stok.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-800">
                    Kelas B · Menengah
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-amber-800">
                    &gt; 80% – 95% nilai
                  </span>
                </div>
                <p className="text-zinc-700 leading-relaxed">
                  <strong>Definisi:</strong> Barang dengan nilai modal menengah yang
                  menyumbang 15% kontribusi aset berikutnya setelah Kelas A.
                </p>
                <p className="text-zinc-500 leading-relaxed">
                  <strong>Aturan Terapan:</strong> Pengawasan moderat dengan jadwal{' '}
                  <em>stock opname</em> berkala dan re-stok sesuai rata-rata penjualan bulanan.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-[#EAE6E0] bg-[#FAF9F7] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-zinc-700">
                    Kelas C · Pendukung
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-zinc-600">
                    &gt; 95% – 100% nilai
                  </span>
                </div>
                <p className="text-zinc-700 leading-relaxed">
                  <strong>Definisi:</strong> Barang bernilai modal relatif kecil yang meski
                  jumlah itemnya banyak hanya menyumbang 5% sisa nilai aset gudang.
                </p>
                <p className="text-zinc-500 leading-relaxed">
                  <strong>Aturan Terapan:</strong> Kontrol cukup ringan (audit periodik) agar
                  waktu dan tenaga tim tidak habis mengurus item berisiko rendah.
                </p>
              </div>
            </div>

            <p className="text-xs text-zinc-500 leading-relaxed pt-1 border-t border-[#F0EDE8]">
              <strong className="text-zinc-700">Mengapa kelas ini diterapkan?</strong> Tidak
              semua SKU memiliki dampak finansial yang sama. Klasifikasi ABC membantu tim
              gudang memfokuskan waktu audit opname, pengamanan selisih stok, dan prioritas
              pembelian pada barang Kelas A yang paling menentukan perputaran modal bisnis.
            </p>
          </div>

          <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={analysisSearch}
                  onChange={(e) => setAnalysisSearch(e.target.value)}
                  placeholder="Cari SKU, nama, kategori..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={analysisWindow}
                  onChange={(e) =>
                    setAnalysisWindow(
                      e.target.value === 'all'
                        ? 'all'
                        : (Number(e.target.value) as 30 | 60 | 90)
                    )
                  }
                  aria-label="Rentang analisis"
                  className="px-3 py-2 text-xs bg-white border border-[#EAE6E0] rounded-xl"
                >
                  <option value={30}>30 Hari Terakhir</option>
                  <option value={60}>60 Hari Terakhir</option>
                  <option value={90}>90 Hari Terakhir</option>
                  <option value="all">Semua Periode</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportAnalysis}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor Analisis CSV</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#F0EDE8]">
              {/* Filter Kelas ABC */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap">
                  Kelas ABC:
                </span>
                <div className="inline-flex flex-wrap items-center p-1 bg-[#F4F2EE] rounded-xl gap-0.5">
                  {(
                    [
                      ['all', `Semua (${analysisRows.length})`],
                      ['A', `Kelas A (${analysisSummary.classACount})`],
                      ['B', `Kelas B (${analysisSummary.classBCount})`],
                      ['C', `Kelas C (${analysisSummary.classCCount})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAbcFilter(k)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        abcFilter === k
                          ? 'bg-[#E87C52] text-white shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter Perputaran & Dead Stock */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap">
                  Perputaran:
                </span>
                <div className="inline-flex flex-wrap items-center p-1 bg-[#F4F2EE] rounded-xl gap-0.5">
                  {(
                    [
                      ['all', 'Semua'],
                      ['fast', `Fast Moving (${analysisSummary.fastCount})`],
                      ['slow', `Slow Moving (${analysisSummary.slowCount})`],
                      ['dead', `Dead Stock (${analysisSummary.deadCount})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setVelocityFilter(k)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        velocityFilter === k
                          ? 'bg-zinc-900 text-white shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-2 w-[30%]">Barang &amp; SKU</th>
                  <th className="py-3 px-2 w-[9%] text-center">Kelas ABC</th>
                  <th className="py-3 px-2 w-[14%]">Perputaran</th>
                  <th className="py-3 px-2 w-[12%] text-right">
                    Total Keluar
                  </th>
                  <th className="py-3 px-2 w-[15%] text-right">
                    Nilai Modal Stok
                  </th>
                  <th className="py-3 pl-2 pr-5 w-[20%]">Rekomendasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filteredAnalysis.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center">
                      <p className="text-sm font-medium text-zinc-700">
                        Tidak ada produk yang sesuai dengan filter Kelas ABC / Perputaran saat ini.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAbcFilter('all');
                          setVelocityFilter('all');
                          setAnalysisSearch('');
                        }}
                        className="mt-2.5 px-3.5 py-1.5 text-xs font-semibold text-[#E87C52] bg-[#FFF3ED] border border-[#F8D8CA] hover:bg-[#E87C52] hover:text-white rounded-xl transition-colors"
                      >
                        Reset Semua Filter
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredAnalysis.map((r) => (
                    <tr key={r.item.id} className="hover:bg-[#FAF9F7]">
                      <td className="py-3.5 pl-5 pr-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SkuThumbnail
                            src={r.item.imageUrl}
                            alt={r.item.name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-zinc-900 truncate">
                              {r.item.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              <span className="font-mono text-zinc-700">
                                {r.item.sku}
                              </span>{' '}
                              · Stok {formatNumber(r.item.stock)} {r.item.unit}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 text-xs font-mono font-bold rounded-md ${
                            r.abcClass === 'A'
                              ? 'bg-[#FFF3ED] text-[#C85930]'
                              : r.abcClass === 'B'
                              ? 'bg-zinc-100 text-zinc-800'
                              : 'bg-zinc-50 text-zinc-500'
                          }`}
                        >
                          {r.abcClass}
                        </span>
                      </td>

                      <td className="py-3.5 px-2">
                        {r.velocity === 'fast' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            Fast Moving
                          </span>
                        ) : r.velocity === 'slow' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <Activity className="w-3.5 h-3.5 shrink-0" />
                            Slow Moving
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                            Dead Stock
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-zinc-900">
                          {formatNumber(r.totalOut)} {r.item.unit}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {formatDecimal(r.avgPerDay)}/hr ({r.txCount}x)
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                        {formatIDR(r.assetValue)}
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-xs text-zinc-600">
                        {r.recommendation}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-[#F3F0EB]">
              {filteredAnalysis.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-xs font-medium text-zinc-600">
                    Tidak ada produk yang sesuai dengan filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAbcFilter('all');
                      setVelocityFilter('all');
                      setAnalysisSearch('');
                    }}
                    className="mt-2 px-3 py-1.5 text-xs font-semibold text-[#E87C52] bg-[#FFF3ED] border border-[#F8D8CA] rounded-xl"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                filteredAnalysis.map((r) => (
                  <div key={r.item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {r.item.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {r.item.sku} · Kelas {r.abcClass}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          r.velocity === 'fast'
                            ? 'text-emerald-700'
                            : r.velocity === 'slow'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {r.velocity === 'fast'
                          ? 'Fast Moving'
                          : r.velocity === 'slow'
                          ? 'Slow Moving'
                          : 'Dead Stock'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-zinc-600">
                        Keluar: <strong>{formatNumber(r.totalOut)}</strong> · Stok{' '}
                        {formatNumber(r.item.stock)}
                      </span>
                      <span className="font-mono font-bold text-zinc-900">
                        {formatIDR(r.assetValue)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500">{r.recommendation}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
