import type {
  AuthStatusResponse,
  AuthUser,
  IntegrationConfig,
  InventoryItem,
  ManagedUser,
  MovementType,
  ReturnCondition,
  ServerHealth,
  StockTransaction,
  Supplier,
  UserRole,
  WarehouseSnapshot,
} from '../types/warehouse';

export class AuthRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

const STORAGE_DATA_KEY = 'gudanglaju_local_warehouse_v1';
const STORAGE_CONFIG_KEY = 'gudanglaju_integration_config_v1';

const DEFAULT_STARTER_DATA: WarehouseSnapshot = {
  inventory: [
    {
      id: 'item-01',
      sku: 'ELK-MON-024',
      name: 'Monitor IPS 24" Full HD',
      category: 'Elektronik',
      location: 'Rak A-01-02',
      unit: 'unit',
      stock: 42,
      minStock: 10,
      unitPrice: 1850000,
      supplier: 'PT Sinar Komputindo',
      updatedAt: '2026-12-09T02:15:00.000Z',
    },
    {
      id: 'item-02',
      sku: 'KMS-BOX-040',
      name: 'Kardus Packing 40x30x20 cm',
      category: 'Kemasan',
      location: 'Rak B-02-01',
      unit: 'pcs',
      stock: 180,
      minStock: 250,
      unitPrice: 6500,
      supplier: 'CV Karton Nusantara',
      updatedAt: '2026-12-09T01:40:00.000Z',
    },
    {
      id: 'item-03',
      sku: 'KMS-BBL-050',
      name: 'Bubble Wrap 125cm x 50m',
      category: 'Kemasan',
      location: 'Rak B-02-04',
      unit: 'roll',
      stock: 28,
      minStock: 15,
      unitPrice: 145000,
      supplier: 'CV Karton Nusantara',
      updatedAt: '2026-12-08T16:10:00.000Z',
    },
    {
      id: 'item-04',
      sku: 'OPR-SCN-002',
      name: 'Scanner Barcode Wireless 2D',
      category: 'Operasional',
      location: 'Rak A-03-01',
      unit: 'unit',
      stock: 0,
      minStock: 4,
      unitPrice: 720000,
      supplier: 'PT Sinar Komputindo',
      updatedAt: '2026-12-08T11:30:00.000Z',
    },
    {
      id: 'item-05',
      sku: 'OPR-LBL-100',
      name: 'Label Thermal 100x150mm (500 lbr)',
      category: 'Operasional',
      location: 'Rak C-01-03',
      unit: 'roll',
      stock: 95,
      minStock: 30,
      unitPrice: 42000,
      supplier: 'PT Labelindo Jaya',
      updatedAt: '2026-12-08T09:00:00.000Z',
    },
    {
      id: 'item-06',
      sku: 'KSL-PLT-120',
      name: 'Palet Plastik Heavy Duty 120x100',
      category: 'Material Gudang',
      location: 'Zona D-01',
      unit: 'pcs',
      stock: 16,
      minStock: 20,
      unitPrice: 480000,
      supplier: 'PT Logam & Plastik Mandiri',
      updatedAt: '2026-12-07T14:20:00.000Z',
    },
  ],
  transactions: [
    {
      id: 'tx-104',
      timestamp: '2026-12-09T02:15:00.000Z',
      type: 'IN',
      sku: 'ELK-MON-024',
      itemName: 'Monitor IPS 24" Full HD',
      qty: 12,
      stockBefore: 30,
      stockAfter: 42,
      reference: 'PO-2026-1209',
      pic: 'Rifqi K.',
      notes: 'Penerimaan batch ke-2 dari supplier',
    },
    {
      id: 'tx-103',
      timestamp: '2026-12-09T01:40:00.000Z',
      type: 'OUT',
      sku: 'KMS-BOX-040',
      itemName: 'Kardus Packing 40x30x20 cm',
      qty: 120,
      stockBefore: 300,
      stockAfter: 180,
      reference: 'DO-2026-884',
      pic: 'Siti A.',
      notes: 'Pengiriman order marketplace pagi',
    },
    {
      id: 'tx-102',
      timestamp: '2026-12-08T11:30:00.000Z',
      type: 'OUT',
      sku: 'OPR-SCN-002',
      itemName: 'Scanner Barcode Wireless 2D',
      qty: 3,
      stockBefore: 3,
      stockAfter: 0,
      reference: 'REQ-CAB-04',
      pic: 'Budi H.',
      notes: 'Distribusi ke gudang cabang Bekasi',
    },
    {
      id: 'tx-101',
      timestamp: '2026-12-08T09:00:00.000Z',
      type: 'ADJUST',
      sku: 'OPR-LBL-100',
      itemName: 'Label Thermal 100x150mm (500 lbr)',
      qty: 95,
      stockBefore: 98,
      stockAfter: 95,
      reference: 'SO-2026-12',
      pic: 'Rifqi K.',
      notes: 'Hasil stock opname mingguan',
    },
    {
      id: 'tx-096',
      timestamp: '2026-11-26T10:20:00.000Z',
      type: 'OUT',
      sku: 'KMS-BOX-040',
      itemName: 'Kardus Packing 40x30x20 cm',
      qty: 420,
      stockBefore: 720,
      stockAfter: 300,
      reference: 'DO-2026-812',
      pic: 'Siti A.',
      notes: 'Pengiriman order bulan November',
    },
    {
      id: 'tx-095',
      timestamp: '2026-11-22T14:15:00.000Z',
      type: 'OUT',
      sku: 'KMS-BBL-050',
      itemName: 'Bubble Wrap 125cm x 50m',
      qty: 36,
      stockBefore: 64,
      stockAfter: 28,
      reference: 'DO-2026-799',
      pic: 'Siti A.',
      notes: 'Kebutuhan packing November',
    },
    {
      id: 'tx-094',
      timestamp: '2026-11-18T09:45:00.000Z',
      type: 'OUT',
      sku: 'ELK-MON-024',
      itemName: 'Monitor IPS 24" Full HD',
      qty: 24,
      stockBefore: 54,
      stockAfter: 30,
      reference: 'DO-2026-780',
      pic: 'Budi H.',
      notes: 'Pengadaan kantor klien November',
    },
    {
      id: 'tx-093',
      timestamp: '2026-11-12T15:00:00.000Z',
      type: 'OUT',
      sku: 'OPR-SCN-002',
      itemName: 'Scanner Barcode Wireless 2D',
      qty: 9,
      stockBefore: 12,
      stockAfter: 3,
      reference: 'REQ-CAB-02',
      pic: 'Budi H.',
      notes: 'Permintaan cabang November',
    },
    {
      id: 'tx-092',
      timestamp: '2026-11-08T11:10:00.000Z',
      type: 'OUT',
      sku: 'OPR-LBL-100',
      itemName: 'Label Thermal 100x150mm (500 lbr)',
      qty: 60,
      stockBefore: 158,
      stockAfter: 98,
      reference: 'DO-2026-751',
      pic: 'Rifqi K.',
      notes: 'Pemakaian label cetak resi November',
    },
  ],
  suppliers: [
    {
      id: 'sup-01',
      code: 'SUP-001',
      name: 'PT Sinar Komputindo',
      contact: 'Hendra Wijaya',
      phone: '0812-8890-1122',
      email: 'order@sinarkomputindo.co.id',
      category: 'Elektronik & Perangkat',
      leadTimeDays: 3,
    },
    {
      id: 'sup-02',
      code: 'SUP-002',
      name: 'CV Karton Nusantara',
      contact: 'Dewi Lestari',
      phone: '0813-4421-9008',
      email: 'sales@kartonnusantara.id',
      category: 'Kemasan & Packing',
      leadTimeDays: 2,
    },
    {
      id: 'sup-03',
      code: 'SUP-003',
      name: 'PT Labelindo Jaya',
      contact: 'Agus Pratama',
      phone: '0856-7712-3340',
      email: 'cs@labelindojaya.com',
      category: 'Operasional',
      leadTimeDays: 2,
    },
    {
      id: 'sup-04',
      code: 'SUP-004',
      name: 'PT Logam & Plastik Mandiri',
      contact: 'Rina Kusuma',
      phone: '0811-2209-4411',
      email: 'procurement@lpmandiri.co.id',
      category: 'Material Gudang',
      leadTimeDays: 5,
    },
  ],
  lastSync: new Date().toISOString(),
};

export function loadConfig(): IntegrationConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<IntegrationConfig>;
      return {
        mode: parsed.mode === 'google-sheets' ? 'google-sheets' : 'local',
        gasUrl: parsed.gasUrl || '',
        gasSecret: parsed.gasSecret || '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { mode: 'local', gasUrl: '', gasSecret: '' };
}

export function saveConfig(config: IntegrationConfig): void {
  try {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalSnapshot(): WarehouseSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WarehouseSnapshot;
      return {
        ...parsed,
        inventory: Array.isArray(parsed.inventory)
          ? parsed.inventory.map((it) => ({
              ...it,
              stock: Number(it.stock) || 0,
              minStock: Number(it.minStock) || 0,
              unitPrice: Number(it.unitPrice) || 0,
            }))
          : [],
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions.map((tx) => ({
              ...tx,
              qty: Number(tx.qty) || 0,
              stockBefore: Number(tx.stockBefore) || 0,
              stockAfter: Number(tx.stockAfter) || 0,
              returnCondition:
                tx.returnCondition === 'DAMAGED' || tx.returnCondition === 'GOOD'
                  ? tx.returnCondition
                  : undefined,
            }))
          : [],
        suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return structuredClone(DEFAULT_STARTER_DATA);
}

export function saveLocalSnapshot(snapshot: WarehouseSnapshot): void {
  try {
    localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

export function resetLocalSnapshot(): WarehouseSnapshot {
  const fresh = structuredClone(DEFAULT_STARTER_DATA);
  fresh.lastSync = new Date().toISOString();
  saveLocalSnapshot(fresh);
  return fresh;
}

export async function fetchServerHealth(): Promise<ServerHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Gagal memeriksa status server API');
  }
  return res.json();
}

function buildProxyHeaders(
  config: IntegrationConfig,
  authToken?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.gasUrl.trim()) {
    headers['x-gas-url'] = config.gasUrl.trim();
  }
  if (config.gasSecret.trim()) {
    headers['x-gas-secret'] = config.gasSecret.trim();
  }
  if (authToken && authToken.trim()) {
    headers['Authorization'] = `Bearer ${authToken.trim()}`;
  }
  return headers;
}

export async function testGasConnection(config: IntegrationConfig): Promise<{
  ok: boolean;
  spreadsheetName?: string;
  spreadsheetId?: string;
  error?: string;
}> {
  const res = await fetch('/api/gas?action=ping', {
    method: 'GET',
    headers: buildProxyHeaders(config),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Koneksi ke Google Apps Script gagal.');
  }
  return data;
}

export async function fetchAuthStatus(
  config: IntegrationConfig,
  authToken?: string
): Promise<AuthStatusResponse> {
  if (config.mode === 'google-sheets') {
    const res = await fetch(`/api/gas?action=authStatus&_t=${Date.now()}`, {
      method: 'GET',
      headers: buildProxyHeaders(config, authToken),
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Gagal memeriksa status login Google Sheets.');
    }
    return {
      ok: true,
      hasUsers: Boolean(data.hasUsers),
      authenticated: Boolean(data.authenticated),
      spreadsheetName: data.spreadsheetName,
      user: data.user || null,
    };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`/api/auth?action=status&_t=${Date.now()}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal memeriksa status autentikasi.');
  }
  return {
    ok: true,
    hasUsers: Boolean(data.hasUsers),
    authenticated: Boolean(data.authenticated),
    user: data.user || null,
  };
}

export async function setupFirstAdminAccount(
  config: IntegrationConfig,
  input: { username: string; fullName: string; password: string }
): Promise<{ token: string; user: AuthUser }> {
  const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers:
      config.mode === 'google-sheets'
        ? buildProxyHeaders(config)
        : { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'setupFirstAdmin',
      username: input.username,
      fullName: input.fullName,
      password: input.password,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Gagal membuat akun admin awal.');
  }
  return { token: data.token, user: data.user };
}

export async function loginAccount(
  config: IntegrationConfig,
  input: { username: string; password: string }
): Promise<{ token: string; user: AuthUser }> {
  const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers:
      config.mode === 'google-sheets'
        ? buildProxyHeaders(config)
        : { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'login',
      username: input.username,
      password: input.password,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Login gagal. Periksa username dan password Anda.');
  }
  return { token: data.token, user: data.user };
}

export async function logoutAccount(
  config: IntegrationConfig,
  authToken?: string
): Promise<void> {
  if (!authToken) return;
  try {
    const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
    await fetch(endpoint, {
      method: 'POST',
      headers:
        config.mode === 'google-sheets'
          ? buildProxyHeaders(config, authToken)
          : {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
      body: JSON.stringify({ action: 'logout', authToken }),
    });
  } catch {
    // Ignore logout network errors on disconnect
  }
}

export async function fetchManagedUsers(
  config: IntegrationConfig,
  authToken: string
): Promise<ManagedUser[]> {
  const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers:
      config.mode === 'google-sheets'
        ? buildProxyHeaders(config, authToken)
        : {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
    body: JSON.stringify({ action: 'listUsers', authToken }),
  });
  const data = await res.json();
  if (data.authRequired || res.status === 401) {
    throw new AuthRequiredError(data.error || 'Sesi login telah berakhir.');
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal memuat daftar pengguna.');
  }
  return Array.isArray(data.users) ? data.users : [];
}

export async function upsertManagedUser(
  config: IntegrationConfig,
  authToken: string,
  user: {
    id?: string;
    username: string;
    fullName: string;
    password?: string;
    role: UserRole;
    active: boolean;
  }
): Promise<void> {
  const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers:
      config.mode === 'google-sheets'
        ? buildProxyHeaders(config, authToken)
        : {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
    body: JSON.stringify({ action: 'upsertUser', user, authToken }),
  });
  const data = await res.json();
  if (data.authRequired || res.status === 401) {
    throw new AuthRequiredError(data.error || 'Sesi login telah berakhir.');
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal menyimpan data pengguna.');
  }
}

export async function deleteManagedUser(
  config: IntegrationConfig,
  authToken: string,
  userId: string
): Promise<void> {
  const endpoint = config.mode === 'google-sheets' ? '/api/gas' : '/api/auth';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers:
      config.mode === 'google-sheets'
        ? buildProxyHeaders(config, authToken)
        : {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
    body: JSON.stringify({ action: 'deleteUser', id: userId, authToken }),
  });
  const data = await res.json();
  if (data.authRequired || res.status === 401) {
    throw new AuthRequiredError(data.error || 'Sesi login telah berakhir.');
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal menghapus akun pengguna.');
  }
}

export async function fetchGasBootstrap(
  config: IntegrationConfig,
  authToken?: string
): Promise<WarehouseSnapshot> {
  const res = await fetch(`/api/gas?action=bootstrap&_t=${Date.now()}`, {
    method: 'GET',
    headers: buildProxyHeaders(config, authToken),
    cache: 'no-store',
  });
  const data = await res.json();
  if (data.authRequired || res.status === 401) {
    throw new AuthRequiredError(
      data.error || 'Sesi login berakhir. Silakan masuk kembali.'
    );
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal mengambil data dari Google Sheets.');
  }
  return {
    inventory: Array.isArray(data.inventory)
      ? data.inventory.map((it: InventoryItem) => ({
          ...it,
          stock: Number(it.stock) || 0,
          minStock: Number(it.minStock) || 0,
          unitPrice: Number(it.unitPrice) || 0,
        }))
      : [],
    transactions: Array.isArray(data.transactions)
      ? data.transactions.map((tx: StockTransaction) => ({
          ...tx,
          qty: Number(tx.qty) || 0,
          stockBefore: Number(tx.stockBefore) || 0,
          stockAfter: Number(tx.stockAfter) || 0,
          returnCondition:
            tx.returnCondition === 'DAMAGED' || tx.returnCondition === 'GOOD'
              ? tx.returnCondition
              : undefined,
        }))
      : [],
    suppliers: Array.isArray(data.suppliers) ? data.suppliers : [],
    spreadsheetName: data.spreadsheetName,
    lastSync: data.lastSync || new Date().toISOString(),
  };
}

export async function postGasAction(
  config: IntegrationConfig,
  payload: Record<string, unknown>,
  authToken?: string
): Promise<Record<string, unknown>> {
  const res = await fetch('/api/gas', {
    method: 'POST',
    headers: buildProxyHeaders(config, authToken),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (data.authRequired || res.status === 401) {
    throw new AuthRequiredError(
      data.error || 'Sesi login berakhir. Silakan masuk kembali.'
    );
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Operasi Google Sheets gagal.');
  }
  return data;
}

export function applyLocalMovement(
  snapshot: WarehouseSnapshot,
  input: {
    itemId: string;
    type: MovementType;
    qty: number;
    reference: string;
    pic: string;
    notes: string;
    returnCondition?: ReturnCondition;
  }
): WarehouseSnapshot {
  const idx = snapshot.inventory.findIndex((i) => i.id === input.itemId);
  if (idx < 0) {
    throw new Error('Barang tidak ditemukan.');
  }

  const item = snapshot.inventory[idx];
  const current = item.stock;
  const condition: ReturnCondition | undefined =
    input.type === 'RETURN'
      ? input.returnCondition === 'DAMAGED'
        ? 'DAMAGED'
        : 'GOOD'
      : undefined;
  let nextStock = current;

  if (input.type === 'IN') {
    nextStock = current + input.qty;
  } else if (input.type === 'OUT') {
    if (current < input.qty) {
      throw new Error(`Stok tidak mencukupi (tersedia ${current} ${item.unit}).`);
    }
    nextStock = current - input.qty;
  } else if (input.type === 'ADJUST') {
    nextStock = input.qty;
  } else if (input.type === 'RETURN') {
    nextStock = condition === 'DAMAGED' ? current : current + input.qty;
  }

  const now = new Date().toISOString();
  const updatedInventory = snapshot.inventory.map((it, i) =>
    i === idx ? { ...it, stock: nextStock, updatedAt: now } : it
  );

  const tx: StockTransaction = {
    id: `tx-${Date.now()}`,
    timestamp: now,
    type: input.type,
    sku: item.sku,
    itemName: item.name,
    qty: input.qty,
    stockBefore: current,
    stockAfter: nextStock,
    reference: input.reference,
    pic: input.pic,
    notes: input.notes,
    ...(condition ? { returnCondition: condition } : {}),
  };

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: updatedInventory,
    transactions: [tx, ...snapshot.transactions],
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function updateLocalMovement(
  snapshot: WarehouseSnapshot,
  input: {
    id: string;
    itemId: string;
    type: MovementType;
    qty: number;
    reference: string;
    pic: string;
    notes: string;
    timestamp?: string;
    returnCondition?: ReturnCondition;
  }
): WarehouseSnapshot {
  const txIdx = snapshot.transactions.findIndex((t) => t.id === input.id);
  if (txIdx < 0) {
    throw new Error('Transaksi mutasi tidak ditemukan.');
  }
  const oldTx = snapshot.transactions[txIdx];

  const targetItemIdx = snapshot.inventory.findIndex(
    (i) => i.id === input.itemId
  );
  if (targetItemIdx < 0) {
    throw new Error('Barang tujuan tidak ditemukan.');
  }
  const targetItem = snapshot.inventory[targetItemIdx];

  let oldDelta = 0;
  if (oldTx.type === 'IN') oldDelta = oldTx.qty;
  else if (oldTx.type === 'OUT') oldDelta = -oldTx.qty;
  else if (oldTx.type === 'ADJUST') {
    oldDelta = oldTx.stockAfter - oldTx.stockBefore;
  } else if (oldTx.type === 'RETURN') {
    oldDelta = oldTx.returnCondition === 'DAMAGED' ? 0 : oldTx.qty;
  }

  const newCondition: ReturnCondition | undefined =
    input.type === 'RETURN'
      ? input.returnCondition === 'DAMAGED'
        ? 'DAMAGED'
        : 'GOOD'
      : undefined;

  const now = new Date().toISOString();
  let updatedInventory = [...snapshot.inventory];
  let txBefore = 0;
  let txAfter = 0;

  if (targetItem.sku === oldTx.sku) {
    let newDelta = 0;
    if (input.type === 'IN') newDelta = input.qty;
    else if (input.type === 'OUT') newDelta = -input.qty;
    else if (input.type === 'ADJUST') newDelta = input.qty - oldTx.stockBefore;
    else if (input.type === 'RETURN') {
      newDelta = newCondition === 'DAMAGED' ? 0 : input.qty;
    }

    const nextStock = targetItem.stock - oldDelta + newDelta;
    if (nextStock < 0) {
      throw new Error(
        `Stok tidak mencukupi setelah perubahan mutasi (sisa stok menjadi ${nextStock} ${targetItem.unit}).`
      );
    }

    txBefore = oldTx.stockBefore;
    if (input.type === 'IN') txAfter = oldTx.stockBefore + input.qty;
    else if (input.type === 'OUT') txAfter = oldTx.stockBefore - input.qty;
    else if (input.type === 'RETURN') {
      txAfter =
        newCondition === 'DAMAGED'
          ? oldTx.stockBefore
          : oldTx.stockBefore + input.qty;
    } else txAfter = input.qty;

    updatedInventory = updatedInventory.map((it, idx) =>
      idx === targetItemIdx ? { ...it, stock: nextStock, updatedAt: now } : it
    );
  } else {
    const oldItemIdx = snapshot.inventory.findIndex(
      (i) => i.sku === oldTx.sku
    );
    if (oldItemIdx >= 0) {
      const oldItem = snapshot.inventory[oldItemIdx];
      const revertedOldStock = oldItem.stock - oldDelta;
      if (revertedOldStock < 0) {
        throw new Error(
          `Stok SKU sebelumnya (${oldItem.sku}) tidak bisa dikembalikan karena sudah terpakai.`
        );
      }
      updatedInventory[oldItemIdx] = {
        ...oldItem,
        stock: revertedOldStock,
        updatedAt: now,
      };
    }

    const freshTarget = updatedInventory[targetItemIdx];
    let targetNextStock = freshTarget.stock;
    if (input.type === 'IN') {
      targetNextStock = freshTarget.stock + input.qty;
    } else if (input.type === 'OUT') {
      if (freshTarget.stock < input.qty) {
        throw new Error(
          `Stok tidak mencukupi (tersedia ${freshTarget.stock} ${freshTarget.unit}).`
        );
      }
      targetNextStock = freshTarget.stock - input.qty;
    } else if (input.type === 'ADJUST') {
      targetNextStock = input.qty;
    } else if (input.type === 'RETURN') {
      targetNextStock =
        newCondition === 'DAMAGED'
          ? freshTarget.stock
          : freshTarget.stock + input.qty;
    }

    txBefore = freshTarget.stock;
    txAfter = targetNextStock;
    updatedInventory[targetItemIdx] = {
      ...freshTarget,
      stock: targetNextStock,
      updatedAt: now,
    };
  }

  const updatedTx: StockTransaction = {
    ...oldTx,
    timestamp: input.timestamp || oldTx.timestamp,
    type: input.type,
    sku: targetItem.sku,
    itemName: targetItem.name,
    qty: input.qty,
    stockBefore: txBefore,
    stockAfter: txAfter,
    reference: input.reference,
    pic: input.pic,
    notes: input.notes,
    returnCondition: newCondition,
  };

  const nextTransactions = snapshot.transactions
    .map((t, idx) => (idx === txIdx ? updatedTx : t))
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: updatedInventory,
    transactions: nextTransactions,
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function applyLocalBatchMovements(
  snapshot: WarehouseSnapshot,
  batch: {
    type: MovementType;
    items: { itemId: string; qty: number }[];
    reference: string;
    pic: string;
    notes: string;
    returnCondition?: ReturnCondition;
  }
): { snapshot: WarehouseSnapshot; createdTransactions: StockTransaction[] } {
  if (batch.items.length === 0) {
    throw new Error('Pilih minimal 1 barang untuk dicatat mutasinya.');
  }

  const now = new Date().toISOString();
  const workingInventory = snapshot.inventory.map((it) => ({ ...it }));
  const createdTransactions: StockTransaction[] = [];
  const condition: ReturnCondition | undefined =
    batch.type === 'RETURN'
      ? batch.returnCondition === 'DAMAGED'
        ? 'DAMAGED'
        : 'GOOD'
      : undefined;

  batch.items.forEach((line, idx) => {
    const invIdx = workingInventory.findIndex((i) => i.id === line.itemId);
    if (invIdx < 0) {
      throw new Error(`Barang pada baris ke-${idx + 1} tidak ditemukan.`);
    }

    const item = workingInventory[invIdx];
    const current = Number(item.stock) || 0;
    const qty = Number(line.qty) || 0;

    if (batch.type === 'ADJUST' ? qty < 0 : qty <= 0) {
      throw new Error(
        `Jumlah mutasi untuk ${item.sku} harus ${
          batch.type === 'ADJUST' ? 'tidak negatif' : 'lebih dari 0'
        }.`
      );
    }

    let nextStock = current;
    if (batch.type === 'IN') {
      nextStock = current + qty;
    } else if (batch.type === 'OUT') {
      if (current < qty) {
        throw new Error(
          `Stok ${item.sku} tidak mencukupi (tersedia ${current} ${item.unit}, diminta ${qty}).`
        );
      }
      nextStock = current - qty;
    } else if (batch.type === 'ADJUST') {
      nextStock = qty;
    } else if (batch.type === 'RETURN') {
      nextStock = condition === 'DAMAGED' ? current : current + qty;
    }

    workingInventory[invIdx] = {
      ...item,
      stock: nextStock,
      updatedAt: now,
    };

    createdTransactions.push({
      id: `tx-${Date.now()}-${idx}`,
      timestamp: now,
      type: batch.type,
      sku: item.sku,
      itemName: item.name,
      qty,
      stockBefore: current,
      stockAfter: nextStock,
      reference: batch.reference,
      pic: batch.pic,
      notes: batch.notes,
      ...(condition ? { returnCondition: condition } : {}),
    });
  });

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: workingInventory,
    transactions: [
      ...[...createdTransactions].reverse(),
      ...snapshot.transactions,
    ],
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return { snapshot: nextSnapshot, createdTransactions };
}

export function deleteLocalMovement(
  snapshot: WarehouseSnapshot,
  txId: string
): WarehouseSnapshot {
  const txIdx = snapshot.transactions.findIndex((t) => t.id === txId);
  if (txIdx < 0) {
    throw new Error('Transaksi mutasi tidak ditemukan.');
  }
  const oldTx = snapshot.transactions[txIdx];

  let oldDelta = 0;
  if (oldTx.type === 'IN') oldDelta = Number(oldTx.qty) || 0;
  else if (oldTx.type === 'OUT') oldDelta = -(Number(oldTx.qty) || 0);
  else if (oldTx.type === 'ADJUST') {
    oldDelta = (Number(oldTx.stockAfter) || 0) - (Number(oldTx.stockBefore) || 0);
  } else if (oldTx.type === 'RETURN') {
    oldDelta =
      oldTx.returnCondition === 'DAMAGED' ? 0 : Number(oldTx.qty) || 0;
  }

  const now = new Date().toISOString();
  const updatedInventory = snapshot.inventory.map((item) => {
    if (item.sku !== oldTx.sku) return item;
    const reverted = (Number(item.stock) || 0) - oldDelta;
    if (reverted < 0) {
      throw new Error(
        `Transaksi tidak bisa dihapus karena stok ${item.sku} dari transaksi ini sudah terpakai.`
      );
    }
    return { ...item, stock: reverted, updatedAt: now };
  });

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: updatedInventory,
    transactions: snapshot.transactions.filter((t) => t.id !== txId),
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function upsertLocalItem(
  snapshot: WarehouseSnapshot,
  item: Omit<InventoryItem, 'id' | 'updatedAt'> & { id?: string }
): WarehouseSnapshot {
  const now = new Date().toISOString();
  const existingIdx = item.id
    ? snapshot.inventory.findIndex((x) => x.id === item.id)
    : -1;

  let nextInventory: InventoryItem[];
  if (existingIdx >= 0) {
    nextInventory = snapshot.inventory.map((x, i) =>
      i === existingIdx ? { ...x, ...item, id: x.id, updatedAt: now } : x
    );
  } else {
    if (
      snapshot.inventory.some(
        (x) => x.sku.toLowerCase() === item.sku.trim().toLowerCase()
      )
    ) {
      throw new Error(`SKU "${item.sku}" sudah terdaftar.`);
    }
    const created: InventoryItem = {
      ...item,
      id: `item-${Date.now()}`,
      updatedAt: now,
    };
    nextInventory = [created, ...snapshot.inventory];
  }

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: nextInventory,
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function deleteLocalItem(
  snapshot: WarehouseSnapshot,
  itemId: string
): WarehouseSnapshot {
  const now = new Date().toISOString();
  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: snapshot.inventory.filter((x) => x.id !== itemId),
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function importLocalItems(
  snapshot: WarehouseSnapshot,
  items: Omit<InventoryItem, 'id' | 'updatedAt'>[]
): { snapshot: WarehouseSnapshot; inserted: number; updated: number } {
  const now = new Date().toISOString();
  const working = snapshot.inventory.map((it) => ({ ...it }));
  let inserted = 0;
  let updated = 0;

  items.forEach((incoming, idx) => {
    const cleanSku = incoming.sku.trim().toUpperCase();
    const cleanName = incoming.name.trim();
    if (!cleanSku || !cleanName) return;

    const existingIdx = working.findIndex(
      (x) => x.sku.trim().toUpperCase() === cleanSku
    );
    if (existingIdx >= 0) {
      working[existingIdx] = {
        ...working[existingIdx],
        ...incoming,
        sku: cleanSku,
        name: cleanName,
        id: working[existingIdx].id,
        imageUrl: incoming.imageUrl || working[existingIdx].imageUrl,
        updatedAt: now,
      };
      updated++;
    } else {
      working.unshift({
        ...incoming,
        sku: cleanSku,
        name: cleanName,
        id: `item-${Date.now()}-${idx}`,
        updatedAt: now,
      });
      inserted++;
    }
  });

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    inventory: working,
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return { snapshot: nextSnapshot, inserted, updated };
}

export function upsertLocalSupplier(
  snapshot: WarehouseSnapshot,
  sup: Omit<Supplier, 'id'> & { id?: string }
): WarehouseSnapshot {
  const now = new Date().toISOString();
  const existingIdx = sup.id
    ? snapshot.suppliers.findIndex((x) => x.id === sup.id)
    : -1;

  let nextSuppliers: Supplier[];
  if (existingIdx >= 0) {
    nextSuppliers = snapshot.suppliers.map((x, i) =>
      i === existingIdx ? { ...x, ...sup, id: x.id } : x
    );
  } else {
    const created: Supplier = {
      ...sup,
      id: `sup-${Date.now()}`,
    };
    nextSuppliers = [created, ...snapshot.suppliers];
  }

  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    suppliers: nextSuppliers,
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export function deleteLocalSupplier(
  snapshot: WarehouseSnapshot,
  supplierId: string
): WarehouseSnapshot {
  const now = new Date().toISOString();
  const nextSnapshot: WarehouseSnapshot = {
    ...snapshot,
    suppliers: snapshot.suppliers.filter((x) => x.id !== supplierId),
    lastSync: now,
  };
  saveLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}
