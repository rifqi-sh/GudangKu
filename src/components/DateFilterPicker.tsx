import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
import type { DateFilter } from '../types/warehouse';
import {
  createDefaultDateFilter,
  formatDateFilterLabel,
  toLocalDateKey,
} from '../lib/format';

interface DateFilterPickerProps {
  dateFilter: DateFilter;
  onDateFilterChange: (next: DateFilter) => void;
  popoverAlign?: 'right' | 'left';
}

export function DateFilterPicker({
  dateFilter,
  onDateFilterChange,
  popoverAlign = 'right',
}: DateFilterPickerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftFilter, setDraftFilter] = useState<DateFilter>(dateFilter);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftFilter(dateFilter);
  }, [dateFilter]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pickerOpen]);

  const applyPreset = (mode: DateFilter['mode']) => {
    const todayKey = toLocalDateKey(new Date());
    const next: DateFilter = {
      ...draftFilter,
      mode,
      singleDate: mode === 'single' ? todayKey : draftFilter.singleDate,
    };
    setDraftFilter(next);
    onDateFilterChange(next);
    setPickerOpen(false);
  };

  const applyCustomDraft = (e: React.FormEvent) => {
    e.preventDefault();
    onDateFilterChange(draftFilter);
    setPickerOpen(false);
  };

  const resetDateFilter = () => {
    const def = createDefaultDateFilter();
    setDraftFilter(def);
    onDateFilterChange(def);
    setPickerOpen(false);
  };

  const alignClass =
    popoverAlign === 'left'
      ? 'left-0 sm:left-auto sm:right-0'
      : 'right-0';

  return (
    <div className="relative" ref={pickerRef}>
      <button
        type="button"
        onClick={() => setPickerOpen((o) => !o)}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-full transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
      >
        <Calendar className="w-3.5 h-3.5 text-[#E87C52]" />
        <span className="tabular-nums">
          {formatDateFilterLabel(dateFilter)}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
            pickerOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {pickerOpen && (
        <div
          className={`absolute ${alignClass} mt-2 w-80 sm:w-96 bg-white border border-[#EAE6E0] rounded-2xl shadow-xl p-4 z-30 space-y-4`}
        >
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-bold text-zinc-900">
              Pilih Tanggal &amp; Periode Mutasi
            </p>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              aria-label="Tutup pemilih tanggal"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('single')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                dateFilter.mode === 'single' &&
                dateFilter.singleDate === toLocalDateKey(new Date())
                  ? 'bg-[#E87C52] text-white'
                  : 'bg-[#F4F2EE] text-zinc-700 hover:bg-[#EAE6E0]'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => applyPreset('7d')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                dateFilter.mode === '7d'
                  ? 'bg-[#E87C52] text-white'
                  : 'bg-[#F4F2EE] text-zinc-700 hover:bg-[#EAE6E0]'
              }`}
            >
              7 Hari
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                dateFilter.mode === 'month'
                  ? 'bg-[#E87C52] text-white'
                  : 'bg-[#F4F2EE] text-zinc-700 hover:bg-[#EAE6E0]'
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                dateFilter.mode === 'all'
                  ? 'bg-[#E87C52] text-white'
                  : 'bg-[#F4F2EE] text-zinc-700 hover:bg-[#EAE6E0]'
              }`}
            >
              Semua
            </button>
          </div>

          {/* Custom Mode Switcher: Tanggal Tertentu vs Periode */}
          <form
            onSubmit={applyCustomDraft}
            className="space-y-3 pt-2 border-t border-[#F0EDE8]"
          >
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F2EE] rounded-full">
              <button
                type="button"
                onClick={() =>
                  setDraftFilter((prev) => ({ ...prev, mode: 'single' }))
                }
                className={`py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  draftFilter.mode === 'single'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Tanggal Tertentu
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraftFilter((prev) => ({ ...prev, mode: 'range' }))
                }
                className={`py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  draftFilter.mode === 'range'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Periode Tanggal
              </button>
            </div>

            {draftFilter.mode === 'single' ? (
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Pilih Tanggal
                </label>
                <input
                  type="date"
                  value={draftFilter.singleDate}
                  onChange={(e) =>
                    setDraftFilter((prev) => ({
                      ...prev,
                      mode: 'single',
                      singleDate: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={draftFilter.startDate}
                    onChange={(e) =>
                      setDraftFilter((prev) => ({
                        ...prev,
                        mode: 'range',
                        startDate: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={draftFilter.endDate}
                    onChange={(e) =>
                      setDraftFilter((prev) => ({
                        ...prev,
                        mode: 'range',
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={resetDateFilter}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
              >
                Reset (7 Hari)
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors"
              >
                Terapkan Tanggal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
