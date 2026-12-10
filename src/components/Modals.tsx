import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ImagePlus,
  Minus,
  Plus,
  ScanBarcode,
  Trash2,
  X,
} from 'lucide-react';
import type {
  InventoryItem,
  MovementType,
  ReturnCondition,
  StockTransaction,
  Supplier,
} from '../types/warehouse';
import { compressImageFile, formatNumber } from '../lib/format';
import { SkuThumbnail } from './SkuThumbnail';

interface ItemFormModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  suppliers: Supplier[];
  busy: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<InventoryItem, 'id' | 'updatedAt'> & { id?: string }
  ) => Promise<void>;
}

export function ItemFormModal({
  open,
  editingItem,
  suppliers,
  busy,
  onClose,
  onSave,
}: ItemFormModalProps) {
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Elektronik');
  const [location, setLocation] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('10');
  const [unitPrice, setUnitPrice] = useState('0');
  const [supplier, setSupplier] = useState('');
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [manualSupplier, setManualSupplier] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supplierContainerRef = useRef<HTMLDivElement>(null);
  const supplierListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSupplierPickerOpen(false);
    if (editingItem) {
      setSku(editingItem.sku);
      setName(editingItem.name);
      setCategory(editingItem.category);
      setLocation(editingItem.location);
      setUnit(editingItem.unit);
      setStock(String(editingItem.stock));
      setMinStock(String(editingItem.minStock));
      setUnitPrice(String(editingItem.unitPrice));
      setSupplier(editingItem.supplier);
      setManualSupplier(
        Boolean(
          editingItem.supplier &&
            !suppliers.some(
              (s) =>
                s.name.toLowerCase() === editingItem.supplier.toLowerCase()
            )
        )
      );
      setImageUrl(editingItem.imageUrl || '');
    } else {
      setSku('');
      setName('');
      setCategory('Elektronik');
      setLocation('');
      setUnit('pcs');
      setStock('0');
      setMinStock('10');
      setUnitPrice('0');
      setSupplier('');
      setManualSupplier(false);
      setImageUrl('');
    }
  }, [open, editingItem, suppliers]);

  useEffect(() => {
    if (!supplierPickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        supplierContainerRef.current &&
        !supplierContainerRef.current.contains(e.target as Node)
      ) {
        setSupplierPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    requestAnimationFrame(() => {
      supplierListRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [supplierPickerOpen]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingImg(true);
    try {
      const compressed = await compressImageFile(file, 200, 0.8);
      setImageUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses gambar produk.'
      );
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!sku.trim() || !name.trim()) {
      setError('SKU dan Nama Barang wajib diisi.');
      return;
    }
    try {
      await onSave({
        id: editingItem?.id,
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        category: category.trim() || 'Umum',
        location: location.trim(),
        unit: unit.trim() || 'pcs',
        stock: Math.max(0, Number(stock) || 0),
        minStock: Math.max(0, Number(minStock) || 0),
        unitPrice: Math.max(0, Number(unitPrice) || 0),
        supplier: supplier.trim(),
        imageUrl: imageUrl.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan barang.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-lg shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
          <h3 className="font-display text-base font-bold text-zinc-900">
            {editingItem ? 'Edit Data Barang' : 'Tambah Barang Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Device Image Upload */}
          <div className="flex items-center gap-4 p-3.5 bg-[#FAF9F7] border border-[#EAE6E0] rounded-2xl">
            <SkuThumbnail
              src={imageUrl}
              alt={name || 'Preview Produk'}
              size="lg"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-zinc-900">
                Gambar Produk SKU
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Upload foto dari perangkat Anda (otomatis dikompres agar ringan di Sheets).
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImg}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-800 bg-white border border-[#EAE6E0] hover:bg-zinc-50 rounded-xl transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#E87C52]" />
                  <span>
                    {uploadingImg
                      ? 'Memproses...'
                      : imageUrl
                      ? 'Ganti Gambar'
                      : 'Pilih Gambar'}
                  </span>
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Kode SKU
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="ELK-MON-024"
                className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Kategori
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Elektronik / Kemasan"
                className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Nama Barang
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kardus Packing 40x30x20 cm"
              className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Lokasi Rak
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Rak A-01"
                className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Satuan
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs / unit / box"
                className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Stok Awal
              </label>
              <input
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Batas Stok Minimum
              </label>
              <input
                type="number"
                min="0"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Harga Satuan (IDR)
              </label>
              <input
                type="number"
                min="0"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          </div>

          <div ref={supplierContainerRef} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-zinc-700">
                Pemasok Utama
              </label>
              {manualSupplier ? (
                <button
                  type="button"
                  onClick={() => {
                    setManualSupplier(false);
                    setSupplierPickerOpen(true);
                  }}
                  className="text-[11px] font-semibold text-[#E87C52] hover:underline"
                >
                  Pilih dari daftar pemasok
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSupplierPickerOpen(false);
                    setManualSupplier(true);
                  }}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800"
                >
                  Ketik manual
                </button>
              )}
            </div>

            {manualSupplier ? (
              <input
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Ketik nama pemasok..."
                className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            ) : (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setSupplierPickerOpen((o) => !o)}
                  aria-expanded={supplierPickerOpen}
                  className="w-full px-3 py-2 text-sm text-left bg-white border border-[#EAE6E0] hover:border-zinc-300 rounded-xl flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                >
                  <span
                    className={`truncate ${
                      supplier ? 'text-zinc-900 font-medium' : 'text-zinc-400'
                    }`}
                  >
                    {supplier || 'Pilih pemasok dari daftar...'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                      supplierPickerOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {supplierPickerOpen && (
                  <div
                    ref={supplierListRef}
                    className="border border-[#EAE6E0] rounded-xl bg-white shadow-sm overflow-hidden"
                  >
                    <div className="max-h-44 overflow-y-auto overscroll-contain divide-y divide-[#F3F0EB]">
                      <button
                        type="button"
                        onClick={() => {
                          setSupplier('');
                          setSupplierPickerOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[#FAF9F7] transition-colors ${
                          !supplier
                            ? 'bg-[#FFF3ED]/70 text-[#C85930] font-semibold'
                            : 'text-zinc-500'
                        }`}
                      >
                        <span>Tanpa pemasok</span>
                        {!supplier && (
                          <Check className="w-3.5 h-3.5 text-[#E87C52] shrink-0" />
                        )}
                      </button>

                      {suppliers.length === 0 ? (
                        <div className="px-3 py-3 text-xs text-zinc-500 text-center">
                          Belum ada pemasok terdaftar di menu Pemasok.
                        </div>
                      ) : (
                        suppliers.map((s) => {
                          const isSelected =
                            supplier.toLowerCase() === s.name.toLowerCase();
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSupplier(s.name);
                                setSupplierPickerOpen(false);
                              }}
                              className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#FAF9F7] transition-colors ${
                                isSelected ? 'bg-[#FFF3ED]/70' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <p
                                  className={`text-xs truncate ${
                                    isSelected
                                      ? 'font-semibold text-[#C85930]'
                                      : 'font-medium text-zinc-900'
                                  }`}
                                >
                                  {s.name}
                                </p>
                                <p className="text-[11px] text-zinc-500 truncate">
                                  <span className="font-mono">{s.code}</span>
                                  {s.category ? ` · ${s.category}` : ''} · Lead{' '}
                                  {s.leadTimeDays} hr
                                </p>
                              </div>
                              {isSelected && (
                                <Check className="w-4 h-4 text-[#E87C52] shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0EDE8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || uploadingImg}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl"
            >
              {busy ? 'Menyimpan...' : 'Simpan Barang'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function toDateTimeLocalValue(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

interface BatchLine {
  itemId: string;
  qty: string;
}

interface MovementModalProps {
  open: boolean;
  inventory: InventoryItem[];
  defaultItem: InventoryItem | null;
  defaultType: MovementType;
  defaultBatchLines?: { itemId: string; qty: number }[];
  defaultReference?: string;
  defaultNotes?: string;
  defaultPic?: string;
  editingTransaction?: StockTransaction | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: {
    id?: string;
    itemId: string;
    type: MovementType;
    qty: number;
    reference: string;
    pic: string;
    notes: string;
    timestamp?: string;
    returnCondition?: ReturnCondition;
  }) => Promise<void>;
  onSubmitBatch?: (batch: {
    type: MovementType;
    items: { itemId: string; qty: number }[];
    reference: string;
    pic: string;
    notes: string;
    returnCondition?: ReturnCondition;
  }) => Promise<void>;
}

export function MovementModal({
  open,
  inventory,
  defaultItem,
  defaultType,
  defaultBatchLines,
  defaultReference = '',
  defaultNotes = '',
  defaultPic = '',
  editingTransaction = null,
  busy,
  onClose,
  onSubmit,
  onSubmitBatch,
}: MovementModalProps) {
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState<MovementType>('IN');
  const [returnCondition, setReturnCondition] =
    useState<ReturnCondition>('GOOD');
  const [qty, setQty] = useState('1');
  const [batchLines, setBatchLines] = useState<BatchLine[]>([]);
  const [scanInput, setScanInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [reference, setReference] = useState('');
  const [pic, setPic] = useState('');
  const [notes, setNotes] = useState('');
  const [timestampLocal, setTimestampLocal] = useState('');
  const [error, setError] = useState('');

  const scanInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!open) {
      setCameraOpen(false);
      return;
    }
    setError('');
    setScanInput('');
    setScanFeedback('');
    setCameraOpen(false);
    setCameraError('');
    if (editingTransaction) {
      const matched = inventory.find((i) => i.sku === editingTransaction.sku);
      setType(editingTransaction.type);
      setReturnCondition(
        editingTransaction.returnCondition === 'DAMAGED' ? 'DAMAGED' : 'GOOD'
      );
      setItemId(matched?.id || inventory[0]?.id || '');
      setQty(String(editingTransaction.qty));
      setBatchLines([]);
      setReference(editingTransaction.reference || '');
      setPic(editingTransaction.pic || '');
      setNotes(editingTransaction.notes || '');
      setTimestampLocal(toDateTimeLocalValue(editingTransaction.timestamp));
    } else {
      setType(defaultType);
      setReturnCondition('GOOD');
      setItemId(defaultItem?.id || inventory[0]?.id || '');
      setQty(
        defaultType === 'ADJUST' && defaultItem
          ? String(defaultItem.stock)
          : '1'
      );
      setBatchLines(
        defaultBatchLines && defaultBatchLines.length > 0
          ? defaultBatchLines.map((b) => ({
              itemId: b.itemId,
              qty: String(b.qty),
            }))
          : defaultItem
          ? [
              {
                itemId: defaultItem.id,
                qty:
                  defaultType === 'ADJUST'
                    ? String(defaultItem.stock)
                    : '1',
              },
            ]
          : []
      );
      setReference(defaultReference || '');
      setPic(defaultPic || '');
      setNotes(defaultNotes || '');
      setTimestampLocal('');
      requestAnimationFrame(() => {
        scanInputRef.current?.focus();
      });
    }
  }, [
    open,
    defaultItem,
    defaultType,
    defaultBatchLines,
    defaultReference,
    defaultNotes,
    defaultPic,
    editingTransaction,
    inventory,
  ]);

  // Optional Laptop Webcam BarcodeDetector loop
  useEffect(() => {
    if (!open || !cameraOpen || editingTransaction) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCamera = async () => {
      try {
        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (
                source: HTMLVideoElement
              ) => Promise<{ rawValue?: string }[]>;
            };
          }
        ).BarcodeDetector;

        if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
          setCameraError(
            'Browser laptop ini tidak mendukung deteksi barcode kamera otomatis. Gunakan scanner barcode USB/Bluetooth atau ketik kode SKU lalu tekan Enter.'
          );
          setCameraOpen(false);
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new DetectorCtor({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'],
        });

        let lastScanned = '';
        let lastTime = 0;

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              const val = codes[0]?.rawValue?.trim();
              const now = Date.now();
              if (val && (val !== lastScanned || now - lastTime > 1500)) {
                lastScanned = val;
                lastTime = now;
                handleAddByBarcodeOrQuery(val);
              }
            }
          } catch {
            // ignore transient frame read errors
          }
          if (!cancelled) {
            timerId = window.setTimeout(scanFrame, 350);
          }
        };

        timerId = window.setTimeout(scanFrame, 400);
      } catch {
        setCameraError(
          'Kamera tidak dapat diakses. Gunakan scanner barcode USB atau ketik SKU lalu tekan Enter.'
        );
        setCameraOpen(false);
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, cameraOpen, editingTransaction]);

  if (!open) return null;

  const selectedItem = inventory.find((i) => i.id === itemId);

  const addItemToBatch = (target: InventoryItem, incrementIfExists = true) => {
    setError('');
    setBatchLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.itemId === target.id);
      if (existingIdx >= 0) {
        if (!incrementIfExists) return prev;
        return prev.map((l, idx) =>
          idx === existingIdx
            ? { ...l, qty: String((Number(l.qty) || 0) + 1) }
            : l
        );
      }
      return [
        ...prev,
        {
          itemId: target.id,
          qty: type === 'ADJUST' ? String(target.stock) : '1',
        },
      ];
    });
    setScanFeedback(`Ditambahkan: [${target.sku}] ${target.name}`);
  };

  const handleAddByBarcodeOrQuery = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return;
    const exactSku = inventory.find((it) => it.sku.toLowerCase() === q);
    if (exactSku) {
      addItemToBatch(exactSku, true);
      setScanInput('');
      return;
    }
    const partial = inventory.filter(
      (it) =>
        it.sku.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)
    );
    if (partial.length === 1) {
      addItemToBatch(partial[0], true);
      setScanInput('');
      return;
    }
    if (partial.length > 1) {
      setError(
        `Ditemukan ${partial.length} barang cocok dengan "${raw}". Ketik kode SKU lebih lengkap atau pilih dari daftar.`
      );
      return;
    }
    setError(`Barcode / SKU "${raw}" tidak ditemukan di inventaris.`);
  };

  // Calculate effective available stock when editing an existing movement on the same SKU
  const effectiveMaxOutbound = (() => {
    if (!selectedItem) return 0;
    if (!editingTransaction || editingTransaction.sku !== selectedItem.sku) {
      return selectedItem.stock;
    }
    let oldDelta = 0;
    if (editingTransaction.type === 'IN') oldDelta = editingTransaction.qty;
    else if (editingTransaction.type === 'OUT')
      oldDelta = -editingTransaction.qty;
    else if (editingTransaction.type === 'ADJUST') {
      oldDelta = editingTransaction.stockAfter - editingTransaction.stockBefore;
    } else if (editingTransaction.type === 'RETURN') {
      oldDelta =
        editingTransaction.returnCondition === 'DAMAGED'
          ? 0
          : editingTransaction.qty;
    }
    return Math.max(0, selectedItem.stock - oldDelta);
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (editingTransaction) {
      const numQty = Number(qty);
      if (!itemId) {
        setError('Pilih barang terlebih dahulu.');
        return;
      }
      if (
        Number.isNaN(numQty) ||
        (type === 'ADJUST' ? numQty < 0 : numQty <= 0)
      ) {
        setError(
          type === 'ADJUST'
            ? 'Jumlah stok fisik tidak boleh negatif.'
            : 'Jumlah mutasi harus lebih dari 0.'
        );
        return;
      }
      if (type === 'OUT' && selectedItem && numQty > effectiveMaxOutbound) {
        setError(
          `Stok tidak mencukupi (tersedia ${effectiveMaxOutbound} ${selectedItem.unit}).`
        );
        return;
      }

      let nextTimestamp: string | undefined;
      if (timestampLocal) {
        const parsed = new Date(timestampLocal);
        if (!Number.isNaN(parsed.getTime())) {
          nextTimestamp = parsed.toISOString();
        }
      }

      try {
        await onSubmit({
          id: editingTransaction.id,
          itemId,
          type,
          qty: numQty,
          reference: reference.trim(),
          pic: pic.trim() || 'Admin Gudang',
          notes: notes.trim(),
          timestamp: nextTimestamp,
          ...(type === 'RETURN' ? { returnCondition } : {}),
        });
        onClose();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan perubahan mutasi.'
        );
      }
      return;
    }

    // Batch / Multi-SKU creation mode
    if (batchLines.length === 0) {
      setError('Scan barcode atau pilih minimal 1 barang untuk dicatat.');
      return;
    }

    const parsedLines: { itemId: string; qty: number }[] = [];
    for (const line of batchLines) {
      const it = inventory.find((x) => x.id === line.itemId);
      const nQty = Number(line.qty);
      if (!it) continue;
      if (Number.isNaN(nQty) || (type === 'ADJUST' ? nQty < 0 : nQty <= 0)) {
        setError(
          `Jumlah untuk ${it.sku} harus ${
            type === 'ADJUST' ? 'tidak negatif' : 'lebih dari 0'
          }.`
        );
        return;
      }
      if (type === 'OUT' && nQty > it.stock) {
        setError(
          `Stok ${it.sku} tidak mencukupi (tersedia ${it.stock} ${it.unit}).`
        );
        return;
      }
      parsedLines.push({ itemId: it.id, qty: nQty });
    }

    try {
      if (onSubmitBatch) {
        await onSubmitBatch({
          type,
          items: parsedLines,
          reference: reference.trim(),
          pic: pic.trim() || 'Admin Gudang',
          notes: notes.trim(),
          ...(type === 'RETURN' ? { returnCondition } : {}),
        });
      } else if (parsedLines.length > 0) {
        await onSubmit({
          itemId: parsedLines[0].itemId,
          type,
          qty: parsedLines[0].qty,
          reference: reference.trim(),
          pic: pic.trim() || 'Admin Gudang',
          notes: notes.trim(),
          ...(type === 'RETURN' ? { returnCondition } : {}),
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mencatat mutasi stok.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
      <div
        className={`bg-white border border-[#EAE6E0] rounded-2xl w-full shadow-xl overflow-hidden max-h-[92vh] flex flex-col ${
          editingTransaction ? 'max-w-md' : 'max-w-xl'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
          <div>
            <h3 className="font-display text-base font-bold text-zinc-900">
              {editingTransaction
                ? 'Edit Transaksi Mutasi'
                : 'Catat Mutasi Stok (Multi-SKU)'}
            </h3>
            {!editingTransaction && (
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Mendukung scanner barcode USB/Bluetooth atau pilih banyak SKU dalam 1 dokumen
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {editingTransaction && (
            <div className="px-3 py-2 rounded-xl bg-[#FAF5EA] border border-[#EFE2C6] text-[11px] text-[#8A5D20]">
              Perubahan SKU, jenis, atau jumlah akan otomatis menghitung ulang saldo stok barang.
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#F4F2EE] rounded-2xl sm:rounded-full">
            {(
              [
                ['IN', 'Barang Masuk'],
                ['OUT', 'Barang Keluar'],
                ['RETURN', 'Barang Retur'],
                ['ADJUST', 'Stock Opname'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setType(key)}
                className={`py-1.5 px-2 text-xs font-semibold rounded-xl sm:rounded-full transition-colors whitespace-nowrap ${
                  type === key
                    ? 'bg-[#E87C52] text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {type === 'RETURN' && (
            <div className="p-3 bg-[#FAF9F7] border border-[#EAE6E0] rounded-2xl space-y-2">
              <p className="text-xs font-semibold text-zinc-800">
                Kondisi Barang Retur yang Diterima
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReturnCondition('GOOD')}
                  className={`p-2.5 text-left rounded-xl border transition-colors ${
                    returnCondition === 'GOOD'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-white border-[#EAE6E0] text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <p className="text-xs font-bold">Baik (Layak)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Menambah stok siap jual di gudang (+Qty)
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setReturnCondition('DAMAGED')}
                  className={`p-2.5 text-left rounded-xl border transition-colors ${
                    returnCondition === 'DAMAGED'
                      ? 'bg-red-50 border-red-400 text-red-900'
                      : 'bg-white border-[#EAE6E0] text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <p className="text-xs font-bold">Rusak (Karantina)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Dicatat ke karantina &amp; tidak menambah stok jual
                  </p>
                </button>
              </div>
            </div>
          )}

          {editingTransaction ? (
            <>
              <div className="flex items-center gap-3">
                <SkuThumbnail
                  src={selectedItem?.imageUrl}
                  alt={selectedItem?.name || 'Produk'}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Pilih SKU / Barang
                  </label>
                  <select
                    value={itemId}
                    onChange={(e) => setItemId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  >
                    {inventory.map((it) => (
                      <option key={it.id} value={it.id}>
                        [{it.sku}] {it.name} (Stok: {it.stock} {it.unit})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {type === 'ADJUST'
                      ? 'Stok Fisik Baru'
                      : type === 'OUT' && selectedItem
                      ? `Jumlah (maks ${effectiveMaxOutbound} ${selectedItem.unit})`
                      : `Jumlah (${selectedItem?.unit || 'unit'})`}
                  </label>
                  <input
                    type="number"
                    min={type === 'ADJUST' ? '0' : '1'}
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    No. Referensi (PO / DO)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="PO-2026-01"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Waktu Transaksi
                </label>
                <input
                  type="datetime-local"
                  value={timestampLocal}
                  onChange={(e) => setTimestampLocal(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                />
              </div>
            </>
          ) : (
            <>
              {/* Laptop USB/Keyboard Barcode Scanner + Dropdown Picker */}
              <div className="p-3.5 bg-[#FAF9F7] border border-[#EAE6E0] rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <ScanBarcode className="w-4 h-4 text-[#E87C52] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={scanInputRef}
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddByBarcodeOrQuery(scanInput);
                        }
                      }}
                      placeholder="Scan barcode USB atau ketik SKU + tekan Enter..."
                      className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddByBarcodeOrQuery(scanInput)}
                    className="px-3 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl whitespace-nowrap shrink-0"
                  >
                    Tambah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraError('');
                      setCameraOpen((o) => !o);
                    }}
                    title="Scan via Kamera Laptop (opsional)"
                    aria-label="Scan via Kamera Laptop"
                    className={`p-2 rounded-xl border transition-colors shrink-0 ${
                      cameraOpen
                        ? 'bg-[#E87C52] border-[#E87C52] text-white'
                        : 'bg-white border-[#EAE6E0] text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                <select
                  value=""
                  onChange={(e) => {
                    const chosen = inventory.find(
                      (i) => i.id === e.target.value
                    );
                    if (chosen) addItemToBatch(chosen, true);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium text-zinc-700 border border-[#EAE6E0] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                >
                  <option value="">
                    + Atau pilih SKU dari daftar untuk ditambahkan ke dokumen...
                  </option>
                  {inventory.map((it) => (
                    <option key={it.id} value={it.id}>
                      [{it.sku}] {it.name} (Stok: {it.stock} {it.unit})
                    </option>
                  ))}
                </select>

                {cameraOpen && (
                  <div className="rounded-xl overflow-hidden border border-[#EAE6E0] bg-black">
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      className="w-full max-h-40 object-cover"
                    />
                  </div>
                )}

                {cameraError && (
                  <p className="text-[11px] text-amber-700">{cameraError}</p>
                )}

                {scanFeedback && !error && (
                  <p className="text-[11px] font-medium text-emerald-700">
                    {scanFeedback}
                  </p>
                )}
              </div>

              {/* Multi-SKU Batch Cart List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-800">
                    Daftar Barang dalam Dokumen ({batchLines.length} SKU)
                  </span>
                  {batchLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setBatchLines([])}
                      className="text-[11px] text-zinc-400 hover:text-red-600"
                    >
                      Kosongkan daftar
                    </button>
                  )}
                </div>

                {batchLines.length === 0 ? (
                  <div className="py-5 px-4 text-center border border-dashed border-[#EAE6E0] rounded-xl text-xs text-zinc-500">
                    Belum ada SKU dipilih. Scan barcode di atas atau pilih barang dari daftar.
                  </div>
                ) : (
                  <div className="max-h-52 overflow-y-auto border border-[#EAE6E0] rounded-xl divide-y divide-[#F3F0EB]">
                    {batchLines.map((line) => {
                      const it = inventory.find((x) => x.id === line.itemId);
                      if (!it) return null;
                      const nQty = Number(line.qty) || 0;
                      const overStock = type === 'OUT' && nQty > it.stock;
                      return (
                        <div
                          key={line.itemId}
                          className="p-2.5 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <SkuThumbnail
                              src={it.imageUrl}
                              alt={it.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-900 truncate">
                                {it.name}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate tabular-nums">
                                <span className="font-mono text-zinc-700">
                                  {it.sku}
                                </span>{' '}
                                · Stok: {formatNumber(it.stock)} {it.unit}
                              </p>
                              {overStock && (
                                <p className="text-[10px] font-semibold text-red-600">
                                  Melebihi stok tersedia!
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setBatchLines((prev) =>
                                  prev.map((l) =>
                                    l.itemId === line.itemId
                                      ? {
                                          ...l,
                                          qty: String(
                                            Math.max(
                                              type === 'ADJUST' ? 0 : 1,
                                              nQty - 1
                                            )
                                          ),
                                        }
                                      : l
                                  )
                                )
                              }
                              aria-label="Kurangi jumlah"
                              className="p-1.5 text-zinc-500 hover:bg-[#F4F2EE] rounded-lg"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={type === 'ADJUST' ? '0' : '1'}
                              value={line.qty}
                              onChange={(e) =>
                                setBatchLines((prev) =>
                                  prev.map((l) =>
                                    l.itemId === line.itemId
                                      ? { ...l, qty: e.target.value }
                                      : l
                                  )
                                )
                              }
                              aria-label={`Jumlah ${it.sku}`}
                              className={`w-16 px-2 py-1 text-xs font-mono text-center border rounded-lg tabular-nums ${
                                overStock
                                  ? 'border-red-400 bg-red-50 text-red-700'
                                  : 'border-[#EAE6E0]'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setBatchLines((prev) =>
                                  prev.map((l) =>
                                    l.itemId === line.itemId
                                      ? { ...l, qty: String(nQty + 1) }
                                      : l
                                  )
                                )
                              }
                              aria-label="Tambah jumlah"
                              className="p-1.5 text-zinc-500 hover:bg-[#F4F2EE] rounded-lg"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBatchLines((prev) =>
                                  prev.filter((l) => l.itemId !== line.itemId)
                                )
                              }
                              aria-label={`Hapus ${it.sku} dari daftar`}
                              className="p-1.5 text-zinc-400 hover:text-red-600 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    No. Referensi (PO / DO)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="PO-2026-01 / DO-2026-885"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Penanggung Jawab (PIC)
                  </label>
                  <input
                    type="text"
                    value={pic}
                    onChange={(e) => setPic(e.target.value)}
                    placeholder="Nama operator gudang"
                    className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>
              </div>
            </>
          )}

          {editingTransaction && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Penanggung Jawab (PIC)
              </label>
              <input
                type="text"
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Nama operator gudang"
                className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Catatan
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Keterangan tambahan (opsional)"
              className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0EDE8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl"
            >
              {busy
                ? 'Menyimpan...'
                : editingTransaction
                ? 'Simpan Perubahan'
                : batchLines.length > 1
                ? `Simpan ${batchLines.length} SKU Mutasi`
                : 'Simpan Mutasi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SupplierModalProps {
  open: boolean;
  editingSupplier: Supplier | null;
  busy: boolean;
  onClose: () => void;
  onSave: (data: Omit<Supplier, 'id'> & { id?: string }) => Promise<void>;
}

export function SupplierModal({
  open,
  editingSupplier,
  busy,
  onClose,
  onSave,
}: SupplierModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('3');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingSupplier) {
      setCode(editingSupplier.code);
      setName(editingSupplier.name);
      setContact(editingSupplier.contact);
      setPhone(editingSupplier.phone);
      setEmail(editingSupplier.email);
      setCategory(editingSupplier.category);
      setLeadTimeDays(String(editingSupplier.leadTimeDays));
    } else {
      setCode('');
      setName('');
      setContact('');
      setPhone('');
      setEmail('');
      setCategory('');
      setLeadTimeDays('3');
    }
  }, [open, editingSupplier]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!code.trim() || !name.trim()) {
      setError('Kode dan Nama Pemasok wajib diisi.');
      return;
    }
    try {
      await onSave({
        id: editingSupplier?.id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        contact: contact.trim(),
        phone: phone.trim(),
        email: email.trim(),
        category: category.trim(),
        leadTimeDays: Math.max(1, Number(leadTimeDays) || 1),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pemasok.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8]">
          <h3 className="font-display text-base font-bold text-zinc-900">
            {editingSupplier ? 'Edit Data Pemasok' : 'Tambah Pemasok Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Kode Pemasok
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SUP-005"
                className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Lead Time (Hari)
              </label>
              <input
                type="number"
                min="1"
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Nama Perusahaan / Pemasok
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="PT Jaya Abadi Sentosa"
              className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Kategori Pasokan
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Kemasan / Elektronik"
              className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Nama Kontak PIC
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Nama sales / PIC"
                className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                No. Telepon / WA
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812-..."
                className="w-full px-3 py-2 text-sm font-mono border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Email Pemasok
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sales@perusahaan.co.id"
              className="w-full px-3 py-2 text-sm border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0EDE8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl"
            >
              {busy ? 'Menyimpan...' : 'Simpan Pemasok'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
