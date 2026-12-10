import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  SlidersHorizontal,
} from 'lucide-react';
import type { DateFilter, StockTransaction } from '../types/warehouse';
import {
  formatDateFilterLabel,
  formatNumber,
  formatShortDate,
  getResolvedDateRange,
  toLocalDateKey,
} from '../lib/format';

interface MovementActivityChartProps {
  transactions: StockTransaction[];
  dateFilter: DateFilter;
  inboundQty: number;
  outboundQty: number;
  onNavigateMovements?: () => void;
}

interface ChartBucket {
  key: string;
  label: string;
  compactLabel: string;
  fullLabel: string;
  inQty: number;
  outQty: number;
  adjustQty: number;
  totalQty: number;
  txCount: number;
}

type GranularityKind = 'sku' | 'daily' | 'weekly' | 'monthly';

function formatFullIndonesianDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function formatCompactDayMonth(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  if (!m || !d) return dateKey;
  return `${d}/${m}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: '2-digit',
  }).format(new Date(y, m - 1, 1));
}

function formatFullMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
}

function computeNiceScale(rawMax: number): { niceMax: number; ticks: number[] } {
  if (rawMax <= 0) {
    return { niceMax: 4, ticks: [4, 3, 2, 1, 0] };
  }
  const rawStep = rawMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const candidates = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  let chosen = 10;
  for (const c of candidates) {
    if (c >= normalized) {
      chosen = c;
      break;
    }
  }
  let step = Math.ceil(chosen * magnitude);
  if (step < 1) step = 1;
  const niceMax = step * 4;
  return {
    niceMax,
    ticks: [niceMax, step * 3, step * 2, step, 0],
  };
}

export function MovementActivityChart({
  transactions,
  dateFilter,
  inboundQty,
  outboundQty,
  onNavigateMovements,
}: MovementActivityChartProps) {
  const [chartMode, setChartMode] = useState<'split' | 'total'>('split');
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    setActiveKey(null);
  }, [dateFilter]);

  const { buckets, granularity } = useMemo<{
    buckets: ChartBucket[];
    granularity: GranularityKind;
  }>(() => {
    if (dateFilter.mode === 'single') {
      const skuMap = new Map<string, ChartBucket>();
      transactions.forEach((tx) => {
        const shortSku = tx.sku.split('-').slice(-2).join('-') || tx.sku;
        const prev = skuMap.get(tx.sku) || {
          key: tx.sku,
          label: shortSku,
          compactLabel: shortSku,
          fullLabel: `${tx.itemName} (${tx.sku})`,
          inQty: 0,
          outQty: 0,
          adjustQty: 0,
          totalQty: 0,
          txCount: 0,
        };
        if (tx.type === 'IN') prev.inQty += tx.qty;
        else if (tx.type === 'OUT') prev.outQty += tx.qty;
        else prev.adjustQty += tx.qty;
        prev.totalQty += tx.qty;
        prev.txCount += 1;
        skuMap.set(tx.sku, prev);
      });
      const list = Array.from(skuMap.values())
        .sort((a, b) => b.totalQty - a.totalQty)
        .slice(0, 16);
      return { buckets: list, granularity: 'sku' };
    }

    const resolved = getResolvedDateRange(dateFilter);
    let startKey = resolved.startKey;
    let endKey = resolved.endKey;

    if (!startKey || !endKey) {
      const txKeys = transactions
        .map((t) => toLocalDateKey(t.timestamp))
        .filter(Boolean)
        .sort();
      const todayKey = toLocalDateKey(new Date());
      if (txKeys.length > 0) {
        startKey = txKeys[0];
        const latestTx = txKeys[txKeys.length - 1];
        endKey = latestTx > todayKey ? latestTx : todayKey;
      } else {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 6);
        startKey = toLocalDateKey(weekAgo);
        endKey = todayKey;
      }
    }

    const [sy, sm, sd] = startKey.split('-').map(Number);
    const [ey, em, ed] = endKey.split('-').map(Number);
    const startDate = new Date(sy, sm - 1, sd);
    const endDate = new Date(ey, em - 1, ed);
    const diffDays = Math.max(
      1,
      Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    // Up to 31 days -> Daily buckets (1 bar per day)
    if (diffDays <= 31) {
      const byDay = new Map<string, ChartBucket>();
      const cur = new Date(startDate);
      while (cur <= endDate) {
        const key = toLocalDateKey(cur);
        byDay.set(key, {
          key,
          label: formatShortDate(key),
          compactLabel: formatCompactDayMonth(key),
          fullLabel: formatFullIndonesianDate(key),
          inQty: 0,
          outQty: 0,
          adjustQty: 0,
          totalQty: 0,
          txCount: 0,
        });
        cur.setDate(cur.getDate() + 1);
      }

      transactions.forEach((tx) => {
        const k = toLocalDateKey(tx.timestamp);
        const bucket = byDay.get(k);
        if (!bucket) return;
        if (tx.type === 'IN') bucket.inQty += tx.qty;
        else if (tx.type === 'OUT') bucket.outQty += tx.qty;
        else bucket.adjustQty += tx.qty;
        bucket.totalQty += tx.qty;
        bucket.txCount += 1;
      });

      return { buckets: Array.from(byDay.values()), granularity: 'daily' };
    }

    // 32 to 180 days -> Weekly buckets (7-day chunks, up to ~26 bars)
    if (diffDays <= 180) {
      const weeklyBuckets: ChartBucket[] = [];
      const cur = new Date(startDate);
      while (cur <= endDate) {
        const bStart = new Date(cur);
        const bEnd = new Date(cur);
        bEnd.setDate(bEnd.getDate() + 6);
        if (bEnd > endDate) bEnd.setTime(endDate.getTime());

        const bStartKey = toLocalDateKey(bStart);
        const bEndKey = toLocalDateKey(bEnd);

        let inQty = 0;
        let outQty = 0;
        let adjustQty = 0;
        let txCount = 0;

        transactions.forEach((tx) => {
          const k = toLocalDateKey(tx.timestamp);
          if (k >= bStartKey && k <= bEndKey) {
            if (tx.type === 'IN') inQty += tx.qty;
            else if (tx.type === 'OUT') outQty += tx.qty;
            else adjustQty += tx.qty;
            txCount += 1;
          }
        });

        weeklyBuckets.push({
          key: `${bStartKey}_${bEndKey}`,
          label: formatShortDate(bStartKey),
          compactLabel: formatCompactDayMonth(bStartKey),
          fullLabel: `${formatShortDate(bStartKey)} – ${formatShortDate(bEndKey)}`,
          inQty,
          outQty,
          adjustQty,
          totalQty: inQty + outQty + adjustQty,
          txCount,
        });

        cur.setDate(cur.getDate() + 7);
      }
      return { buckets: weeklyBuckets, granularity: 'weekly' };
    }

    // > 180 days -> Monthly buckets
    const byMonth = new Map<string, ChartBucket>();
    const mCur = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const mEnd = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (mCur <= mEnd) {
      const ym = `${mCur.getFullYear()}-${String(mCur.getMonth() + 1).padStart(2, '0')}`;
      byMonth.set(ym, {
        key: ym,
        label: formatMonthLabel(ym),
        compactLabel: formatMonthLabel(ym),
        fullLabel: formatFullMonthLabel(ym),
        inQty: 0,
        outQty: 0,
        adjustQty: 0,
        totalQty: 0,
        txCount: 0,
      });
      mCur.setMonth(mCur.getMonth() + 1);
    }

    transactions.forEach((tx) => {
      const k = toLocalDateKey(tx.timestamp);
      if (!k) return;
      const ym = k.slice(0, 7);
      const bucket = byMonth.get(ym);
      if (!bucket) return;
      if (tx.type === 'IN') bucket.inQty += tx.qty;
      else if (tx.type === 'OUT') bucket.outQty += tx.qty;
      else bucket.adjustQty += tx.qty;
      bucket.totalQty += tx.qty;
      bucket.txCount += 1;
    });

    return { buckets: Array.from(byMonth.values()), granularity: 'monthly' };
  }, [dateFilter, transactions]);

  const rawMax = useMemo(() => {
    if (buckets.length === 0) return 0;
    if (chartMode === 'split') {
      return Math.max(0, ...buckets.flatMap((b) => [b.inQty, b.outQty]));
    }
    return Math.max(0, ...buckets.map((b) => b.totalQty));
  }, [buckets, chartMode]);

  const { niceMax, ticks } = useMemo(() => computeNiceScale(rawMax), [rawMax]);

  const adjustTotalQty = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'ADJUST')
        .reduce((sum, t) => sum + t.qty, 0),
    [transactions]
  );

  const netQty = inboundQty - outboundQty;

  const activeBucket = useMemo(
    () => buckets.find((b) => b.key === activeKey) || null,
    [buckets, activeKey]
  );

  const peakBucket = useMemo(() => {
    if (buckets.length === 0) return null;
    const best = buckets.reduce((acc, cur) =>
      cur.totalQty > acc.totalQty ? cur : acc
    );
    return best.totalQty > 0 ? best : null;
  }, [buckets]);

  const granularityBadge =
    granularity === 'sku'
      ? `Per SKU (${buckets.length} barang)`
      : granularity === 'daily'
      ? `Per Hari (${buckets.length} hari)`
      : granularity === 'weekly'
      ? `Per Minggu (${buckets.length} minggu)`
      : `Per Bulan (${buckets.length} bulan)`;

  // Show inline numbers above bars only when columns are roomy enough not to overlap
  const showInlineNumbers = buckets.length <= 12;

  // Determine label skip interval so X-axis text never collides even on 31-day ranges
  const desktopLabelStep =
    buckets.length <= 14 ? 1 : buckets.length <= 24 ? 2 : 3;
  const mobileLabelStep =
    buckets.length <= 7 ? 1 : buckets.length <= 14 ? 2 : buckets.length <= 24 ? 4 : 6;

  return (
    <section className="bg-white border border-[#EAE6E0] rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-zinc-900">
              Grafik Aktivitas Mutasi Barang
            </h3>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#FAF5EA] text-[#9A6B2F] tabular-nums">
              {formatDateFilterLabel(dateFilter)} · {granularityBadge}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {granularity === 'sku'
              ? 'Perbandingan jumlah barang masuk dan keluar per SKU pada tanggal terpilih.'
              : 'Pantau tren arus barang masuk dan keluar secara kronologis. Arahkan kursor atau ketuk batang untuk melihat rincian.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <div className="inline-flex items-center p-1 bg-[#F4F2EE] border border-[#EAE6E0] rounded-full">
            <button
              type="button"
              onClick={() => setChartMode('split')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                chartMode === 'split'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Masuk vs Keluar
            </button>
            <button
              type="button"
              onClick={() => setChartMode('total')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                chartMode === 'total'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Total &amp; Komposisi
            </button>
          </div>

          {onNavigateMovements && (
            <button
              type="button"
              onClick={onNavigateMovements}
              className="px-3 py-1.5 text-xs font-semibold text-[#E87C52] hover:bg-[#FFF3ED] rounded-full transition-colors whitespace-nowrap"
            >
              Buka Log Mutasi &rarr;
            </button>
          )}
        </div>
      </div>

      {/* Live Summary & Hover/Tap Inspector Strip */}
      <div className="mt-4 bg-[#FAF9F7] border border-[#F0EDE8] rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {activeBucket ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="font-semibold text-zinc-900">
                {activeBucket.fullLabel}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 tabular-nums">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Masuk: +{formatNumber(activeBucket.inQty)} unit
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#C85930] tabular-nums">
                <ArrowUpRight className="w-3.5 h-3.5" />
                Keluar: -{formatNumber(activeBucket.outQty)} unit
              </span>
              {activeBucket.adjustQty > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 tabular-nums">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Opname: {formatNumber(activeBucket.adjustQty)} unit
                </span>
              )}
            </div>
            <div className="text-xs text-zinc-500 tabular-nums shrink-0">
              {activeBucket.txCount} transaksi · Total volume:{' '}
              <strong className="text-zinc-900">
                {formatNumber(activeBucket.totalQty)} unit
              </strong>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-700 tabular-nums">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 shrink-0" />
                Barang Masuk:{' '}
                <strong className="text-emerald-700">
                  +{formatNumber(inboundQty)} unit
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-700 tabular-nums">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#E87C52] shrink-0" />
                Barang Keluar:{' '}
                <strong className="text-[#C85930]">
                  -{formatNumber(outboundQty)} unit
                </strong>
              </span>
              {adjustTotalQty > 0 && (
                <span className="inline-flex items-center gap-1.5 text-zinc-700 tabular-nums">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 shrink-0" />
                  Opname:{' '}
                  <strong className="text-amber-700">
                    {formatNumber(adjustTotalQty)} unit
                  </strong>
                </span>
              )}
              <span className="text-zinc-600 tabular-nums">
                Selisih Nett:{' '}
                <strong
                  className={
                    netQty >= 0 ? 'text-emerald-700' : 'text-[#C85930]'
                  }
                >
                  {netQty >= 0 ? '+' : ''}
                  {formatNumber(netQty)} unit
                </strong>
              </span>
            </div>

            <div className="text-xs text-zinc-500 tabular-nums shrink-0">
              {peakBucket ? (
                <>
                  Puncak:{' '}
                  <strong className="text-zinc-800">{peakBucket.label}</strong>{' '}
                  ({formatNumber(peakBucket.totalQty)} unit)
                </>
              ) : (
                'Belum ada transaksi pada periode ini'
              )}
            </div>
          </>
        )}
      </div>

      {/* Chart Body */}
      {buckets.length === 0 ? (
        <div className="h-56 flex flex-col items-center justify-center text-center px-4">
          <BarChart3 className="w-8 h-8 text-zinc-300 mb-2" />
          <p className="text-sm font-medium text-zinc-700">
            Belum ada data grafik untuk {formatDateFilterLabel(dateFilter)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Pilih tanggal lain atau catat transaksi mutasi baru untuk melihat grafik.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex gap-3">
            {/* Y-Axis Scale Labels */}
            <div className="w-10 sm:w-12 h-56 sm:h-64 flex flex-col justify-between items-end pr-1 text-[11px] font-mono text-zinc-400 tabular-nums select-none shrink-0">
              {ticks.map((tick, idx) => (
                <span
                  key={`${tick}-${idx}`}
                  className="h-0 flex items-center justify-end leading-none"
                >
                  {formatNumber(tick)}
                </span>
              ))}
            </div>

            {/* Plot Area with Gridlines + Bars */}
            <div
              className="relative flex-1 h-56 sm:h-64 min-w-0"
              onMouseLeave={() => setActiveKey(null)}
            >
              {/* Horizontal Dashed Gridlines */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                {ticks.map((tick, idx) => (
                  <div
                    key={`grid-${tick}-${idx}`}
                    className={`w-full border-t ${
                      idx === ticks.length - 1
                        ? 'border-[#EAE6E0]'
                        : 'border-dashed border-[#EFECE6]'
                    }`}
                  />
                ))}
              </div>

              {/* Vertical Bars Grid */}
              <div
                className="relative z-10 h-full grid items-end gap-0.5 sm:gap-1.5 px-0.5"
                style={{
                  gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
                }}
              >
                {buckets.map((bar) => {
                  const isActive = activeKey === bar.key;

                  if (chartMode === 'split') {
                    const inPct =
                      bar.inQty > 0
                        ? Math.max(3, Math.round((bar.inQty / niceMax) * 100))
                        : 0;
                    const outPct =
                      bar.outQty > 0
                        ? Math.max(3, Math.round((bar.outQty / niceMax) * 100))
                        : 0;
                    const topPct = Math.max(inPct, outPct);

                    return (
                      <button
                        key={bar.key}
                        type="button"
                        onMouseEnter={() => setActiveKey(bar.key)}
                        onFocus={() => setActiveKey(bar.key)}
                        onClick={() =>
                          setActiveKey((prev) =>
                            prev === bar.key ? null : bar.key
                          )
                        }
                        title={`${bar.fullLabel}: +${bar.inQty} masuk, -${bar.outQty} keluar`}
                        className={`group relative h-full flex items-end justify-center rounded-t-lg px-0.5 transition-colors focus:outline-none ${
                          isActive ? 'bg-[#FAF5EA]/80' : 'hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <div className="relative w-full h-full flex items-end justify-center gap-0.5 sm:gap-1 max-w-[44px]">
                          {showInlineNumbers &&
                            (bar.inQty > 0 || bar.outQty > 0) && (
                              <span
                                style={{ bottom: `calc(${topPct}% + 4px)` }}
                                className="absolute left-1/2 -translate-x-1/2 text-[10px] font-mono tabular-nums leading-none whitespace-nowrap pointer-events-none"
                              >
                                <span className="text-emerald-600">
                                  {bar.inQty}
                                </span>
                                <span className="text-zinc-300">/</span>
                                <span className="text-[#D76B42]">
                                  {bar.outQty}
                                </span>
                              </span>
                            )}
                          <div
                            className={`flex-1 rounded-t-md transition-all ${
                              bar.inQty > 0
                                ? 'bg-emerald-500 group-hover:bg-emerald-600'
                                : 'bg-[#F0EDE8]'
                            }`}
                            style={{
                              height: bar.inQty > 0 ? `${inPct}%` : '3px',
                            }}
                          />
                          <div
                            className={`flex-1 rounded-t-md transition-all ${
                              bar.outQty > 0
                                ? 'bg-[#E87C52] group-hover:bg-[#D76B42]'
                                : 'bg-[#F0EDE8]'
                            }`}
                            style={{
                              height: bar.outQty > 0 ? `${outPct}%` : '3px',
                            }}
                          />
                        </div>
                      </button>
                    );
                  }

                  // Stacked Total & Composition Mode
                  const totalPct =
                    bar.totalQty > 0
                      ? Math.max(3, Math.round((bar.totalQty / niceMax) * 100))
                      : 0;
                  const inShare =
                    bar.totalQty > 0 ? (bar.inQty / bar.totalQty) * 100 : 0;
                  const outShare =
                    bar.totalQty > 0 ? (bar.outQty / bar.totalQty) * 100 : 0;
                  const adjustShare =
                    bar.totalQty > 0
                      ? (bar.adjustQty / bar.totalQty) * 100
                      : 0;

                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onMouseEnter={() => setActiveKey(bar.key)}
                      onFocus={() => setActiveKey(bar.key)}
                      onClick={() =>
                        setActiveKey((prev) =>
                          prev === bar.key ? null : bar.key
                        )
                      }
                      title={`${bar.fullLabel}: Total ${bar.totalQty} (+${bar.inQty} masuk, -${bar.outQty} keluar)`}
                      className={`group relative h-full flex items-end justify-center rounded-t-lg px-0.5 transition-colors focus:outline-none ${
                        isActive ? 'bg-[#FAF5EA]/80' : 'hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="relative w-full h-full flex items-end justify-center max-w-[38px]">
                        {showInlineNumbers && bar.totalQty > 0 && (
                          <span
                            style={{ bottom: `calc(${totalPct}% + 4px)` }}
                            className="absolute left-1/2 -translate-x-1/2 text-[10px] font-mono tabular-nums text-zinc-600 leading-none whitespace-nowrap pointer-events-none"
                          >
                            {formatNumber(bar.totalQty)}
                          </span>
                        )}
                        {bar.totalQty > 0 ? (
                          <div
                            className="w-full rounded-t-md overflow-hidden flex flex-col-reverse transition-all"
                            style={{ height: `${totalPct}%` }}
                          >
                            {bar.inQty > 0 && (
                              <div
                                className="w-full bg-emerald-500"
                                style={{ height: `${inShare}%` }}
                              />
                            )}
                            {bar.outQty > 0 && (
                              <div
                                className="w-full bg-[#E87C52]"
                                style={{ height: `${outShare}%` }}
                              />
                            )}
                            {bar.adjustQty > 0 && (
                              <div
                                className="w-full bg-amber-400"
                                style={{ height: `${adjustShare}%` }}
                              />
                            )}
                          </div>
                        ) : (
                          <div className="w-full h-[3px] rounded-t-md bg-[#F0EDE8]" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Aligned X-Axis Date / SKU Labels */}
          <div className="flex gap-3 mt-2">
            <div className="w-10 sm:w-12 shrink-0" />
            <div
              className="flex-1 grid gap-0.5 sm:gap-1.5 px-0.5 min-w-0"
              style={{
                gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
              }}
            >
              {buckets.map((bar, idx) => {
                const isLast = idx === buckets.length - 1;
                const showDesktop = idx % desktopLabelStep === 0 || isLast;
                const showMobile = idx % mobileLabelStep === 0 || isLast;
                const isActive = activeKey === bar.key;

                return (
                  <div key={`lbl-${bar.key}`} className="text-center min-w-0">
                    <span
                      className={`hidden sm:block text-[10px] truncate ${
                        isActive
                          ? 'text-[#E87C52] font-bold'
                          : showDesktop
                          ? 'text-zinc-500 font-medium'
                          : 'text-transparent select-none'
                      }`}
                    >
                      {buckets.length > 14 ? bar.compactLabel : bar.label}
                    </span>
                    <span
                      className={`sm:hidden block text-[9px] truncate ${
                        isActive
                          ? 'text-[#E87C52] font-bold'
                          : showMobile
                          ? 'text-zinc-500 font-medium'
                          : 'text-transparent select-none'
                      }`}
                    >
                      {bar.compactLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
