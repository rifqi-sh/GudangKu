import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Boxes,
  ClipboardCheck,
  Database,
  Home,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  DateFilter,
  IntegrationConfig,
  InventoryItem,
  MovementType,
  NavSection,
  ReturnCondition,
  ServerHealth,
  StockTransaction,
  Supplier,
  WarehouseSnapshot,
} from './types/warehouse';
import { createDefaultDateFilter } from './lib/format';
import {
  AuthRequiredError,
  applyLocalBatchMovements,
  applyLocalMovement,
  deleteLocalItem,
  deleteLocalMovement,
  deleteLocalSupplier,
  fetchAuthStatus,
  fetchGasBootstrap,
  fetchServerHealth,
  importLocalItems,
  loadConfig,
  loadLocalSnapshot,
  loginAccount,
  logoutAccount,
  postGasAction,
  resetLocalSnapshot,
  saveConfig,
  setupFirstAdminAccount,
  testGasConnection,
  updateLocalMovement,
  upsertLocalItem,
  upsertLocalSupplier,
} from './lib/warehouseApi';
import { LoginView } from './components/LoginView';
import { UsersModal } from './components/UsersModal';
import { OverviewView } from './components/OverviewView';
import { InventoryView } from './components/InventoryView';
import { MovementsView } from './components/MovementsView';
import {
  ProcurementView,
  type PlannedPurchaseLine,
} from './components/ProcurementView';
import { OpnameAndAnalysisView } from './components/OpnameAndAnalysisView';
import { SuppliersView } from './components/SuppliersView';
const IntegrationView = lazy(() =>
  import('./components/IntegrationView').then((m) => ({
    default: m.IntegrationView,
  }))
);
import {
  ItemFormModal,
  MovementModal,
  SupplierModal,
} from './components/Modals';
import { CsvImportModal } from './components/CsvImportModal';
import {
  PrintDocumentModal,
  PrintLabelsModal,
  PrintPurchaseOrderModal,
} from './components/PrintModals';

const SIDEBAR_NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof Home;
}[] = [
  { id: 'overview', label: 'Beranda', icon: Home },
  { id: 'inventory', label: 'Inventaris', icon: Boxes },
  { id: 'movements', label: 'Mutasi', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Restock PO', icon: ShoppingCart },
  { id: 'opname', label: 'Opname & Analisis', icon: ClipboardCheck },
  { id: 'suppliers', label: 'Pemasok', icon: Truck },
  { id: 'integration', label: 'Sheets', icon: Database },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [inventoryCategoryFilter, setInventoryCategoryFilter] =
    useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>(() =>
    createDefaultDateFilter()
  );

  const [config, setConfig] = useState<IntegrationConfig>(() => loadConfig());
  const [snapshot, setSnapshot] = useState<WarehouseSnapshot>(() =>
    loadLocalSnapshot()
  );
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // In-memory Auth Session (never stored in localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [hasUsers, setHasUsers] = useState<boolean>(true);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string>('');
  const [usersModalOpen, setUsersModalOpen] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
    action?: { label: string; onClick: () => void };
  } | null>(null);

  // Modal states
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementDefaultItem, setMovementDefaultItem] =
    useState<InventoryItem | null>(null);
  const [movementDefaultType, setMovementDefaultType] =
    useState<MovementType>('IN');
  const [movementDefaultBatchLines, setMovementDefaultBatchLines] = useState<
    { itemId: string; qty: number }[] | undefined
  >(undefined);
  const [movementDefaultRef, setMovementDefaultRef] = useState('');
  const [movementDefaultNotes, setMovementDefaultNotes] = useState('');
  const [editingTransaction, setEditingTransaction] =
    useState<StockTransaction | null>(null);

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  const [printLabelsOpen, setPrintLabelsOpen] = useState(false);
  const [printLabelIds, setPrintLabelIds] = useState<string[] | undefined>(
    undefined
  );
  const [printDocTransactions, setPrintDocTransactions] = useState<
    StockTransaction[]
  >([]);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [printPoState, setPrintPoState] = useState<{
    lines: PlannedPurchaseLine[];
    basisLabel: string;
    targetDays: number;
  } | null>(null);

  const showToast = useCallback(
    (
      type: 'success' | 'error',
      message: string,
      action?: { label: string; onClick: () => void }
    ) => {
      setToast({ type, message, action });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, action ? 7000 : 4000);
    },
    []
  );

  const handleAuthExpired = useCallback((message: string) => {
    setAuthToken('');
    setCurrentUser(null);
    setUsersModalOpen(false);
    setAuthNotice(
      message || 'Sesi login telah berakhir. Silakan masuk kembali.'
    );
  }, []);

  const refreshFromSheets = useCallback(
    async (activeConfig: IntegrationConfig, activeToken?: string) => {
      const tokenToUse = activeToken !== undefined ? activeToken : authToken;
      setLoading(true);
      try {
        const data = await fetchGasBootstrap(activeConfig, tokenToUse);
        setSnapshot(data);
      } catch (err) {
        if (err instanceof AuthRequiredError) {
          handleAuthExpired(err.message);
          return;
        }
        showToast(
          'error',
          err instanceof Error
            ? err.message
            : 'Gagal memuat data dari Google Sheets.'
        );
      } finally {
        setLoading(false);
      }
    },
    [authToken, handleAuthExpired, showToast]
  );

  const checkConfigAuthStatus = useCallback(
    async (activeConfig: IntegrationConfig) => {
      setCheckingAuth(true);
      try {
        const status = await fetchAuthStatus(activeConfig);
        setHasUsers(status.hasUsers);
      } catch {
        setHasUsers(false);
      } finally {
        setCheckingAuth(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const serverHealth = await fetchServerHealth();
        if (cancelled) return;
        setHealth(serverHealth);

        let activeCfg = loadConfig();
        if (serverHealth.envConfigured) {
          activeCfg = {
            ...activeCfg,
            mode: 'google-sheets',
          };
          setConfig(activeCfg);
          saveConfig(activeCfg);
        }

        const status = await fetchAuthStatus(activeCfg);
        if (cancelled) return;
        setHasUsers(status.hasUsers);
      } catch {
        if (!cancelled) {
          setHasUsers(false);
        }
      } finally {
        if (!cancelled) {
          setCheckingAuth(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleNavigate = (target: NavSection, category?: string) => {
    if (target === 'inventory') {
      setInventoryCategoryFilter(category || 'all');
    }
    setSection(target);
    setMobileSidebarOpen(false);
  };

  const handleSaveItem = async (
    data: Omit<InventoryItem, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        await postGasAction(
          config,
          {
            action: 'upsertItem',
            item: data,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
      } else {
        const nextSnapshot = upsertLocalItem(snapshot, data);
        setSnapshot(nextSnapshot);
      }
      showToast(
        'success',
        data.id ? 'Data barang diperbarui.' : 'Barang baru berhasil ditambahkan.'
      );
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        await postGasAction(
          config,
          {
            action: 'deleteItem',
            id: item.id,
            sku: item.sku,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
      } else {
        const nextSnapshot = deleteLocalItem(snapshot, item.id);
        setSnapshot(nextSnapshot);
      }
      showToast('success', `SKU ${item.sku} dihapus.`);
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus barang.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportCsvItems = async (
    items: Omit<InventoryItem, 'id' | 'updatedAt'>[]
  ) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        const res = await postGasAction(
          config,
          {
            action: 'bulkUpsertItems',
            items,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
        showToast(
          'success',
          `Impor selesai: ${Number(res.inserted) || 0} SKU baru, ${
            Number(res.updated) || 0
          } SKU diperbarui.`
        );
      } else {
        const res = importLocalItems(snapshot, items);
        setSnapshot(res.snapshot);
        showToast(
          'success',
          `Impor selesai: ${res.inserted} SKU baru, ${res.updated} SKU diperbarui.`
        );
      }
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleRecordMovement = async (input: {
    id?: string;
    itemId: string;
    type: MovementType;
    qty: number;
    reference: string;
    pic: string;
    notes: string;
    timestamp?: string;
    returnCondition?: ReturnCondition;
  }) => {
    setBusy(true);
    try {
      const targetItem = snapshot.inventory.find((i) => i.id === input.itemId);
      if (input.id) {
        if (config.mode === 'google-sheets') {
          await postGasAction(
            config,
            {
              action: 'updateMovement',
              movement: {
                ...input,
                sku: targetItem?.sku,
              },
            },
            authToken
          );
          await refreshFromSheets(config, authToken);
        } else {
          const nextSnapshot = updateLocalMovement(snapshot, {
            id: input.id,
            itemId: input.itemId,
            type: input.type,
            qty: input.qty,
            reference: input.reference,
            pic: input.pic,
            notes: input.notes,
            timestamp: input.timestamp,
            returnCondition: input.returnCondition,
          });
          setSnapshot(nextSnapshot);
        }
        showToast('success', 'Transaksi mutasi berhasil diperbarui.');
      } else {
        if (config.mode === 'google-sheets') {
          await postGasAction(
            config,
            {
              action: 'recordMovement',
              movement: {
                ...input,
                sku: targetItem?.sku,
              },
            },
            authToken
          );
          await refreshFromSheets(config, authToken);
        } else {
          const nextSnapshot = applyLocalMovement(snapshot, input);
          setSnapshot(nextSnapshot);
        }
        showToast('success', 'Mutasi stok berhasil dicatat.');
      }
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleRecordBatchMovements = async (batch: {
    type: MovementType;
    items: { itemId: string; qty: number }[];
    reference: string;
    pic: string;
    notes: string;
    returnCondition?: ReturnCondition;
  }) => {
    setBusy(true);
    try {
      const enrichedItems = batch.items.map((line, idx) => {
        const target = snapshot.inventory.find((i) => i.id === line.itemId);
        return {
          ...line,
          id: `tx-${Date.now()}-${idx}`,
          sku: target?.sku,
        };
      });

      let createdForPrint: StockTransaction[] = [];

      if (config.mode === 'google-sheets') {
        const batchTimestamp = new Date().toISOString();
        await postGasAction(
          config,
          {
            action: 'recordBatchMovements',
            batch: {
              type: batch.type,
              items: enrichedItems,
              reference: batch.reference,
              pic: batch.pic,
              notes: batch.notes,
              timestamp: batchTimestamp,
              returnCondition: batch.returnCondition,
            },
          },
          authToken
        );
        const fresh = await fetchGasBootstrap(config, authToken);
        setSnapshot(fresh);
        const idSet = new Set(enrichedItems.map((x) => x.id));
        createdForPrint = fresh.transactions.filter((t) => idSet.has(t.id));
      } else {
        const result = applyLocalBatchMovements(snapshot, batch);
        setSnapshot(result.snapshot);
        createdForPrint = result.createdTransactions;
      }

      showToast(
        'success',
        batch.items.length > 1
          ? `${batch.items.length} SKU mutasi stok berhasil dicatat.`
          : 'Mutasi stok berhasil dicatat.',
        createdForPrint.length > 0
          ? {
              label: 'Cetak Bukti / Surat Jalan',
              onClick: () => setPrintDocTransactions(createdForPrint),
            }
          : undefined
      );
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMovement = async (tx: StockTransaction) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        await postGasAction(
          config,
          {
            action: 'deleteMovement',
            id: tx.id,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
      } else {
        const nextSnapshot = deleteLocalMovement(snapshot, tx.id);
        setSnapshot(nextSnapshot);
      }
      showToast('success', `Mutasi ${tx.sku} dibatalkan dan stok dikembalikan.`);
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupplier = async (
    data: Omit<Supplier, 'id'> & { id?: string }
  ) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        await postGasAction(
          config,
          {
            action: 'upsertSupplier',
            supplier: data,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
      } else {
        const nextSnapshot = upsertLocalSupplier(snapshot, data);
        setSnapshot(nextSnapshot);
      }
      showToast('success', 'Data pemasok disimpan.');
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSupplier = async (sup: Supplier) => {
    setBusy(true);
    try {
      if (config.mode === 'google-sheets') {
        await postGasAction(
          config,
          {
            action: 'deleteSupplier',
            id: sup.id,
          },
          authToken
        );
        await refreshFromSheets(config, authToken);
      } else {
        const nextSnapshot = deleteLocalSupplier(snapshot, sup.id);
        setSnapshot(nextSnapshot);
      }
      showToast('success', `Pemasok ${sup.name} dihapus.`);
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        handleAuthExpired(err.message);
        return;
      }
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus pemasok.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async (draft: IntegrationConfig) => {
    setBusy(true);
    try {
      const res = await testGasConnection(draft);
      return `Koneksi berhasil! Terhubung ke Spreadsheet "${res.spreadsheetName || 'Tanpa Judul'}".`;
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (username: string, password: string) => {
    const result = await loginAccount(config, { username, password });
    setAuthToken(result.token);
    setCurrentUser(result.user);
    setHasUsers(true);
    setAuthNotice('');
    if (config.mode === 'google-sheets') {
      await refreshFromSheets(config, result.token);
    } else {
      setSnapshot(loadLocalSnapshot());
    }
  };

  const handleSetupFirstAdmin = async (
    username: string,
    fullName: string,
    password: string
  ) => {
    const result = await setupFirstAdminAccount(config, {
      username,
      fullName,
      password,
    });
    setAuthToken(result.token);
    setCurrentUser(result.user);
    setHasUsers(true);
    setAuthNotice('');
    if (config.mode === 'google-sheets') {
      await refreshFromSheets(config, result.token);
    } else {
      setSnapshot(loadLocalSnapshot());
    }
  };

  const handleLogout = async () => {
    await logoutAccount(config, authToken);
    setAuthToken('');
    setCurrentUser(null);
    setUsersModalOpen(false);
    setMobileSidebarOpen(false);
    setAuthNotice('');
    await checkConfigAuthStatus(config);
  };

  const handleConnectSheets = async (draft: IntegrationConfig) => {
    setBusy(true);
    try {
      await testGasConnection(draft);
      const nextCfg: IntegrationConfig = { ...draft, mode: 'google-sheets' };
      const status = await fetchAuthStatus(nextCfg);
      setConfig(nextCfg);
      saveConfig(nextCfg);
      setAuthToken('');
      setCurrentUser(null);
      setHasUsers(status.hasUsers);
      setAuthNotice(
        status.hasUsers
          ? 'Terhubung ke Google Sheets. Silakan login menggunakan akun pada tab Users Google Sheets Anda.'
          : 'Terhubung ke Google Sheets. Silakan masuk dengan username dan password pertama Anda.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectSheets = async () => {
    await logoutAccount(config, authToken);
    const nextCfg: IntegrationConfig = { ...config, mode: 'local' };
    setConfig(nextCfg);
    saveConfig(nextCfg);
    setAuthToken('');
    setCurrentUser(null);
    setSnapshot(loadLocalSnapshot());
    setAuthNotice('Beralih ke Mode Sandbox Lokal. Silakan masuk kembali.');
    await checkConfigAuthStatus(nextCfg);
  };

  const handleMigrateLocalToSheets = async (draft: IntegrationConfig) => {
    setBusy(true);
    try {
      const status = await fetchAuthStatus(draft);
      if (status.hasUsers) {
        throw new Error(
          'Spreadsheet tujuan sudah memiliki akun di tab Users. Hubungkan Sheets terlebih dahulu dan login menggunakan akun Admin Sheets tersebut.'
        );
      }
      const localData = loadLocalSnapshot();
      await postGasAction(draft, {
        action: 'bulkImport',
        inventory: localData.inventory,
        suppliers: localData.suppliers,
        transactions: localData.transactions,
      });
      const nextCfg: IntegrationConfig = { ...draft, mode: 'google-sheets' };
      setConfig(nextCfg);
      saveConfig(nextCfg);
      setAuthToken('');
      setCurrentUser(null);
      setHasUsers(false);
      setAuthNotice(
        'Data lokal berhasil diekspor ke Google Sheets! Silakan login untuk melanjutkan.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetLocal = () => {
    setSnapshot(resetLocalSnapshot());
    showToast('success', 'Data sandbox lokal dikembalikan ke bawaan.');
  };

  const openMovementModal = (item: InventoryItem | null, type: MovementType) => {
    setEditingTransaction(null);
    setMovementDefaultItem(item);
    setMovementDefaultType(type);
    setMovementDefaultBatchLines(undefined);
    setMovementDefaultRef('');
    setMovementDefaultNotes('');
    setMovementModalOpen(true);
  };

  const openEditMovementModal = (tx: StockTransaction) => {
    setEditingTransaction(tx);
    setMovementDefaultItem(null);
    setMovementDefaultType(tx.type);
    setMovementDefaultBatchLines(undefined);
    setMovementDefaultRef('');
    setMovementDefaultNotes('');
    setMovementModalOpen(true);
  };

  const openPrintLabels = (selectedIds?: string[]) => {
    setPrintLabelIds(selectedIds);
    setPrintLabelsOpen(true);
  };

  const handlePrintTransactionDoc = (tx: StockTransaction) => {
    const ref = tx.reference.trim();
    if (ref) {
      const grouped = snapshot.transactions.filter(
        (t) => t.reference.trim() === ref
      );
      if (grouped.length > 0) {
        setPrintDocTransactions(
          [...grouped].sort(
            (a, b) =>
              new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          )
        );
        return;
      }
    }
    setPrintDocTransactions([tx]);
  };

  if (!currentUser || !authToken) {
    return (
      <LoginView
        hasUsers={hasUsers}
        checkingStatus={checkingAuth}
        initialNotice={authNotice}
        onLogin={handleLogin}
        onSetupFirstAdmin={handleSetupFirstAdmin}
      />
    );
  }

  const activeNavMeta =
    SIDEBAR_NAV_ITEMS.find((item) => item.id === section) ||
    SIDEBAR_NAV_ITEMS[0];

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 border-b border-[#EAE6E0] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('overview')}
          className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
        >
          GudangLaju
        </button>
        {isMobileDrawer && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Tutup menu navigasi"
            className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Left Sidebar Navigation Links */}
      <nav
        aria-label="Navigasi utama"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {SIDEBAR_NAV_ITEMS.map((item) => {
          const active = section === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#FFF3ED] text-[#E87C52] font-semibold border border-[#F8D8CA]'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-white border border-transparent font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#E87C52]' : 'text-zinc-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer: Active User & Account Actions */}
      <div className="p-3 border-t border-[#EAE6E0] space-y-2 shrink-0">
        <div className="px-3 py-2 rounded-xl bg-white border border-[#EAE6E0]">
          <p className="text-xs font-semibold text-zinc-900 truncate">
            {currentUser.fullName}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
            {currentUser.role === 'ADMIN' ? 'Admin Gudang' : 'Staff Gudang'} ·{' '}
            {config.mode === 'google-sheets' ? 'Google Sheets' : 'Mode Lokal'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {currentUser.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                setUsersModalOpen(true);
              }}
              aria-label="Kelola Akun Petugas"
              title="Kelola Akun Petugas"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 hover:text-zinc-900 bg-white border border-[#EAE6E0] rounded-xl hover:bg-[#F4F2EE] transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Akun</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar"
            title="Keluar dari akun"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-600 hover:text-red-700 bg-white border border-[#EAE6E0] rounded-xl hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-zinc-900 flex pb-20 md:pb-0">
      {/* Desktop Persistent Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#FAF9F7] border-r border-[#EAE6E0]">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Left Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-zinc-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full bg-[#FAF9F7] border-r border-[#EAE6E0] flex flex-col">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Main Pane */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim Top Utility Header */}
        <header className="sticky top-0 z-30 h-14 border-b border-[#EAE6E0] bg-white/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-1 text-zinc-600 hover:text-zinc-900 rounded-xl hover:bg-[#FAF9F7] transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-display text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
              GudangLaju
            </span>
            <span className="lg:hidden text-zinc-300 shrink-0">/</span>
            <span className="text-sm font-semibold text-zinc-700 truncate">
              {activeNavMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {config.mode === 'google-sheets' && (
              <button
                type="button"
                onClick={() => refreshFromSheets(config)}
                disabled={loading}
                aria-label="Sinkronkan Google Sheets"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 border border-[#EAE6E0] rounded-xl hover:bg-[#FAF9F7] transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Sinkron</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-10">
        {toast && (
          <div
            className={`mb-5 px-4 py-3 rounded-2xl border text-sm font-medium flex flex-wrap items-center justify-between gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-3 shrink-0">
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    setToast(null);
                  }}
                  className="px-3 py-1 text-xs font-semibold bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-lg transition-colors"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs underline shrink-0"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {section === 'overview' && (
          <OverviewView
            inventory={snapshot.inventory}
            transactions={snapshot.transactions}
            mode={config.mode}
            spreadsheetName={snapshot.spreadsheetName}
            dateFilter={dateFilter}
            onDateFilterChange={setDateFilter}
            onNavigate={handleNavigate}
            onQuickMove={(item, type) => openMovementModal(item, type)}
          />
        )}

        {section === 'inventory' && (
          <InventoryView
            inventory={snapshot.inventory}
            transactions={snapshot.transactions}
            dateFilter={dateFilter}
            loading={loading}
            initialCategoryFilter={inventoryCategoryFilter}
            onAddItem={() => {
              setEditingItem(null);
              setItemModalOpen(true);
            }}
            onEditItem={(item) => {
              setEditingItem(item);
              setItemModalOpen(true);
            }}
            onDeleteItem={handleDeleteItem}
            onQuickMove={(item, type) => openMovementModal(item, type)}
            onPrintLabels={openPrintLabels}
            onImportCsv={() => setCsvImportOpen(true)}
          />
        )}

        {section === 'movements' && (
          <MovementsView
            transactions={snapshot.transactions}
            inventory={snapshot.inventory}
            dateFilter={dateFilter}
            onDateFilterChange={setDateFilter}
            onRecordMovement={(type) => openMovementModal(null, type || 'IN')}
            onEditTransaction={openEditMovementModal}
            onDeleteTransaction={handleDeleteMovement}
            onPrintTransactionDoc={handlePrintTransactionDoc}
          />
        )}

        {section === 'procurement' && (
          <ProcurementView
            inventory={snapshot.inventory}
            transactions={snapshot.transactions}
            suppliers={snapshot.suppliers}
            onPrintPurchaseOrder={(lines, basisLabel, targetDays) =>
              setPrintPoState({ lines, basisLabel, targetDays })
            }
          />
        )}

        {section === 'opname' && (
          <OpnameAndAnalysisView
            inventory={snapshot.inventory}
            transactions={snapshot.transactions}
            busy={busy}
            defaultPic={currentUser.fullName}
            onApplyOpnameBatch={async (items, reference, pic, notes) => {
              await handleRecordBatchMovements({
                type: 'ADJUST',
                items,
                reference,
                pic,
                notes,
              });
            }}
          />
        )}

        {section === 'suppliers' && (
          <SuppliersView
            suppliers={snapshot.suppliers}
            inventory={snapshot.inventory}
            onAddSupplier={() => {
              setEditingSupplier(null);
              setSupplierModalOpen(true);
            }}
            onEditSupplier={(sup) => {
              setEditingSupplier(sup);
              setSupplierModalOpen(true);
            }}
            onDeleteSupplier={handleDeleteSupplier}
          />
        )}

        {section === 'integration' && (
          <Suspense
            fallback={
              <div className="bg-white border border-[#EAE6E0] rounded-2xl p-10 text-center text-xs text-zinc-500">
                Memuat pengaturan Google Sheets...
              </div>
            }
          >
            <IntegrationView
              config={config}
              health={health}
              spreadsheetName={snapshot.spreadsheetName}
              lastSync={snapshot.lastSync}
              busy={busy}
              onTestConnection={handleTestConnection}
              onConnectSheets={handleConnectSheets}
              onDisconnectSheets={handleDisconnectSheets}
              onMigrateLocalToSheets={handleMigrateLocalToSheets}
              onResetLocalData={handleResetLocal}
            />
          </Suspense>
        )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Matching Reference Screenshot with Coral Center + Action) */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EAE6E0] h-16 px-2 grid grid-cols-5 items-center"
      >
        <button
          type="button"
          onClick={() => handleNavigate('overview')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            section === 'overview' ? 'text-[#E87C52]' : 'text-zinc-500'
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span>Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigate('inventory')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            section === 'inventory' ? 'text-[#E87C52]' : 'text-zinc-500'
          }`}
        >
          <Boxes className="w-5 h-5 mb-0.5" />
          <span>Inventaris</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => openMovementModal(null, 'IN')}
            aria-label="Catat Mutasi Baru"
            className="w-12 h-12 -mt-4 rounded-full bg-[#E87C52] hover:bg-[#D76B42] text-white shadow-md flex items-center justify-center transition-transform active:scale-95"
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleNavigate('movements')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            section === 'movements' ? 'text-[#E87C52]' : 'text-zinc-500'
          }`}
        >
          <ArrowLeftRight className="w-5 h-5 mb-0.5" />
          <span>Mutasi</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigate('procurement')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            section === 'procurement' ? 'text-[#E87C52]' : 'text-zinc-500'
          }`}
        >
          <ShoppingCart className="w-5 h-5 mb-0.5" />
          <span>Restock</span>
        </button>
      </nav>

      {/* Modals */}
      <ItemFormModal
        open={itemModalOpen}
        editingItem={editingItem}
        suppliers={snapshot.suppliers}
        busy={busy}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
      />

      <MovementModal
        open={movementModalOpen}
        inventory={snapshot.inventory}
        defaultItem={movementDefaultItem}
        defaultType={movementDefaultType}
        defaultBatchLines={movementDefaultBatchLines}
        defaultReference={movementDefaultRef}
        defaultNotes={movementDefaultNotes}
        defaultPic={currentUser.fullName}
        editingTransaction={editingTransaction}
        busy={busy}
        onClose={() => {
          setMovementModalOpen(false);
          setEditingTransaction(null);
          setMovementDefaultBatchLines(undefined);
        }}
        onSubmit={handleRecordMovement}
        onSubmitBatch={handleRecordBatchMovements}
      />

      <SupplierModal
        open={supplierModalOpen}
        editingSupplier={editingSupplier}
        busy={busy}
        onClose={() => setSupplierModalOpen(false)}
        onSave={handleSaveSupplier}
      />

      <CsvImportModal
        open={csvImportOpen}
        existingInventory={snapshot.inventory}
        busy={busy}
        onClose={() => setCsvImportOpen(false)}
        onImport={handleImportCsvItems}
      />

      <PrintLabelsModal
        open={printLabelsOpen}
        inventory={snapshot.inventory}
        initialSelectedIds={printLabelIds}
        onClose={() => setPrintLabelsOpen(false)}
      />

      <PrintDocumentModal
        open={printDocTransactions.length > 0}
        transactions={printDocTransactions}
        inventory={snapshot.inventory}
        onClose={() => setPrintDocTransactions([])}
      />

      <PrintPurchaseOrderModal
        open={Boolean(printPoState)}
        lines={printPoState?.lines || []}
        basisLabel={printPoState?.basisLabel || ''}
        targetDays={printPoState?.targetDays || 30}
        onClose={() => setPrintPoState(null)}
      />

      <UsersModal
        open={usersModalOpen}
        config={config}
        authToken={authToken}
        currentUser={currentUser}
        onAuthExpired={handleAuthExpired}
        onClose={() => setUsersModalOpen(false)}
      />
    </div>
  );
}
