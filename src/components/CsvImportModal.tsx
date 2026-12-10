import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import type { InventoryItem } from '../types/warehouse';
import { downloadCsv, formatIDR, formatNumber } from '../lib/format';

interface ParsedCsvRow {
  rowNum: number;
  sku: string;
  name: string;
  category: string;
  location: string;
  unit: string;
  stock: number;
  minStock: number;
  unitPrice: number;
  supplier: string;
  status: 'new' | 'update' | 'invalid';
  reason?: string;
}

interface CsvImportModalProps {
  open: boolean;
  existingInventory: InventoryItem[];
  busy: boolean;
  onClose: () => void;
  onImport: (
    items: Omit<InventoryItem, 'id' | 'updatedAt'>[]
  ) => Promise<void>;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseNumberCell(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function CsvImportModal({
  open,
  existingInventory,
  busy,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const [fileName, setFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const existingSkuSet = useMemo(() => {
    const set = new Set<string>();
    existingInventory.forEach((it) => set.add(it.sku.trim().toUpperCase()));
    return set;
  }, [existingInventory]);

  const parsedRows = useMemo<ParsedCsvRow[]>(() => {
    if (!rawText.trim()) return [];
    const lines = rawText
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];

    const firstLine = lines[0];
    const delimiter =
      (firstLine.match(/;/g) || []).length >
      (firstLine.match(/,/g) || []).length
        ? ';'
        : ',';

    const headers = parseCsvLine(firstLine, delimiter).map((h) =>
      h.toLowerCase().replace(/[^a-z0-9]/g, '')
    );

    const findCol = (aliases: string[], fallbackIdx: number) => {
      const idx = headers.findIndex((h) => aliases.some((a) => h.includes(a)));
      return idx >= 0 ? idx : fallbackIdx;
    };

    const skuIdx = findCol(['sku', 'kode'], 0);
    const nameIdx = findCol(['nama', 'name', 'barang', 'produk'], 1);
    const catIdx = findCol(['kategori', 'category'], 2);
    const locIdx = findCol(['lokasi', 'rak', 'location'], 3);
    const unitIdx = findCol(['satuan', 'unit'], 4);
    const stockIdx = findCol(['stok', 'stock', 'qty'], 5);
    const minIdx = findCol(['min'], 6);
    const priceIdx = findCol(['harga', 'price'], 7);
    const supIdx = findCol(['pemasok', 'supplier', 'vendor'], 8);

    const rows: ParsedCsvRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i], delimiter);
      const sku = (cols[skuIdx] || '').trim().toUpperCase();
      const name = (cols[nameIdx] || '').trim();
      const category = (cols[catIdx] || 'Umum').trim() || 'Umum';
      const location = (cols[locIdx] || '').trim();
      const unit = (cols[unitIdx] || 'pcs').trim() || 'pcs';
      const stock = parseNumberCell(cols[stockIdx] || '0');
      const minStock = parseNumberCell(cols[minIdx] || '0');
      const unitPrice = parseNumberCell(cols[priceIdx] || '0');
      const supplier = (cols[supIdx] || '').trim();

      if (!sku || !name) {
        rows.push({
          rowNum: i + 1,
          sku,
          name,
          category,
          location,
          unit,
          stock,
          minStock,
          unitPrice,
          supplier,
          status: 'invalid',
          reason: !sku ? 'SKU kosong' : 'Nama barang kosong',
        });
      } else {
        rows.push({
          rowNum: i + 1,
          sku,
          name,
          category,
          location,
          unit,
          stock,
          minStock,
          unitPrice,
          supplier,
          status: existingSkuSet.has(sku) ? 'update' : 'new',
        });
      }
    }
    return rows;
  }, [rawText, existingSkuSet]);

  if (!open) return null;

  const validRows = parsedRows.filter((r) => r.status !== 'invalid');
  const newCount = validRows.filter((r) => r.status === 'new').length;
  const updateCount = validRows.filter((r) => r.status === 'update').length;
  const invalidCount = parsedRows.length - validRows.length;

  const handleDownloadTemplate = () => {
    downloadCsv(
      'template-impor-sku-gudanglaju.csv',
      [
        'SKU',
        'Nama Barang',
        'Kategori',
        'Lokasi Rak',
        'Satuan',
        'Stok',
        'Stok Minimum',
        'Harga Satuan',
        'Pemasok',
      ],
      [
        [
          'KMS-LAK-048',
          'Lakban Bening 48mm x 90y',
          'Kemasan',
          'Rak B-01-02',
          'roll',
          120,
          40,
          14500,
          'CV Karton Nusantara',
        ],
        [
          'ELK-KBL-150',
          'Kabel HDMI 2.0 1.5 Meter',
          'Elektronik',
          'Rak A-02-05',
          'pcs',
          55,
          15,
          45000,
          'PT Sinar Komputindo',
        ],
      ]
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setFileName(file.name);
      setRawText(text);
    } catch {
      setError('Gagal membaca file CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) {
      setError('Tidak ada baris SKU valid untuk diimpor.');
      return;
    }
    setError('');
    try {
      await onImport(
        validRows.map((r) => ({
          sku: r.sku,
          name: r.name,
          category: r.category,
          location: r.location,
          unit: r.unit,
          stock: r.stock,
          minStock: r.minStock,
          unitPrice: r.unitPrice,
          supplier: r.supplier,
        }))
      );
      setRawText('');
      setFileName('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengimpor data CSV.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-3xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
          <div>
            <h3 className="font-display text-base font-bold text-zinc-900">
              Impor Massal SKU via CSV
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Tambah atau perbarui puluhan SKU sekaligus dari file CSV Excel (pemisah koma atau titik koma)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal impor"
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#FAF9F7] border border-[#EAE6E0] rounded-2xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#EAE6E0] flex items-center justify-center text-[#E87C52] shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 truncate">
                  {fileName || 'Pilih file .csv dari laptop Anda'}
                </p>
                <p className="text-[11px] text-zinc-500">
                  SKU yang sudah ada akan otomatis diperbarui, SKU baru ditambahkan
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-zinc-50 rounded-xl"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Template CSV</span>
              </button>

              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Pilih File CSV</span>
              </button>
            </div>
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  {newCount} SKU Baru
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#FFF3ED] text-[#C85930] font-semibold">
                  {updateCount} Update SKU Ada
                </span>
                {invalidCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-semibold">
                    {invalidCount} Baris Dilewati
                  </span>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto border border-[#EAE6E0] rounded-xl">
                <table className="w-full table-fixed text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F7] border-b border-[#EAE6E0] text-zinc-500">
                      <th className="py-2 px-3 w-[18%]">SKU</th>
                      <th className="py-2 px-2 w-[30%]">Nama Barang</th>
                      <th className="py-2 px-2 w-[14%] text-right">Stok</th>
                      <th className="py-2 px-2 w-[18%] text-right">Harga</th>
                      <th className="py-2 px-3 w-[20%] text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F0EB]">
                    {parsedRows.map((row) => (
                      <tr key={row.rowNum}>
                        <td className="py-2 px-3 font-mono font-semibold truncate">
                          {row.sku || '-'}
                        </td>
                        <td className="py-2 px-2 truncate">{row.name || '-'}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatNumber(row.stock)} {row.unit}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatIDR(row.unitPrice)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {row.status === 'new' ? (
                            <span className="text-emerald-700 font-semibold">
                              Baru
                            </span>
                          ) : row.status === 'update' ? (
                            <span className="text-[#C85930] font-semibold">
                              Update
                            </span>
                          ) : (
                            <span className="text-red-600 font-semibold">
                              {row.reason}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F0EDE8] bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy || validRows.length === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl"
          >
            {busy
              ? 'Mengimpor...'
              : `Impor ${validRows.length} SKU ke Inventaris`}
          </button>
        </div>
      </div>
    </div>
  );
}
