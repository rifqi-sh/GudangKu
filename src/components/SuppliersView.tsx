import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { InventoryItem, Supplier } from '../types/warehouse';

interface SuppliersViewProps {
  suppliers: Supplier[];
  inventory: InventoryItem[];
  onAddSupplier: () => void;
  onEditSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (supplier: Supplier) => void;
}

export function SuppliersView({
  suppliers,
  inventory,
  onAddSupplier,
  onEditSupplier,
  onDeleteSupplier,
}: SuppliersViewProps) {
  const [search, setSearch] = useState('');

  const skuCountBySupplier = useMemo(() => {
    const map = new Map<string, number>();
    inventory.forEach((item) => {
      const key = item.supplier.trim().toLowerCase();
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [inventory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.contact.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold text-zinc-900">
          Direktori Pemasok
        </h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Vendor dan distributor utama yang tersinkron dengan tab Suppliers di Google Sheets
        </p>
      </div>

      <div className="bg-white border border-[#EAE6E0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama pemasok, PIC..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
          />
        </div>

        <button
          type="button"
          onClick={onAddSupplier}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pemasok</span>
        </button>
      </div>

      {/* Data Container (No Horizontal Sliding) */}
      <div className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-zinc-800">
              Belum ada data pemasok
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Tambahkan daftar vendor atau distributor utama untuk mempermudah proses restock.
            </p>
            <button
              type="button"
              onClick={onAddSupplier}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pemasok Pertama</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Fixed-Fit Table (Zero Horizontal Scroll) */}
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6E0] bg-[#FAF9F7] text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-3 w-[34%]">Pemasok &amp; Kategori</th>
                  <th className="py-3 px-2 w-[30%]">Kontak PIC &amp; Email</th>
                  <th className="py-3 px-2 w-[12%] text-right">Lead Time</th>
                  <th className="py-3 px-2 w-[11%] text-right">SKU</th>
                  <th className="py-3 pl-2 pr-5 w-[13%] text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0EB] text-sm">
                {filtered.map((sup) => {
                  const skuCount =
                    skuCountBySupplier.get(sup.name.trim().toLowerCase()) || 0;
                  return (
                    <tr key={sup.id} className="hover:bg-[#FAF9F7]">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="font-semibold text-zinc-900 truncate">
                          {sup.name}
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5 truncate">
                          <span className="font-mono text-zinc-700">
                            {sup.code}
                          </span>{' '}
                          · {sup.category || 'Umum'}
                        </div>
                      </td>

                      <td className="py-3.5 px-2">
                        <div className="text-zinc-900 truncate">
                          {sup.contact || '-'}{' '}
                          {sup.phone ? (
                            <span className="font-mono text-xs text-zinc-500">
                              · {sup.phone}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          {sup.email || '-'}
                        </div>
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-zinc-700">
                        {sup.leadTimeDays} hr
                      </td>

                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-zinc-900 font-semibold">
                        {skuCount}
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => onEditSupplier(sup)}
                            title="Edit Pemasok"
                            className="p-1.5 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSupplier(sup)}
                            title="Hapus Pemasok"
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
              {filtered.map((sup) => {
                const skuCount =
                  skuCountBySupplier.get(sup.name.trim().toLowerCase()) || 0;
                return (
                  <div key={sup.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {sup.name}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">
                          <span className="font-mono text-zinc-700">
                            {sup.code}
                          </span>{' '}
                          · {sup.category || 'Umum'}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditSupplier(sup)}
                          title="Edit"
                          className="p-2 text-zinc-600 hover:bg-[#F4F2EE] rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSupplier(sup)}
                          title="Hapus"
                          className="p-2 text-zinc-400 hover:text-red-600 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-600">
                      <span className="truncate">
                        {sup.contact || '-'} · {sup.phone || '-'}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-700 shrink-0">
                        {sup.leadTimeDays} hr · {skuCount} SKU
                      </span>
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
