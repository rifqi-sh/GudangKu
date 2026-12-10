export type MovementType = 'IN' | 'OUT' | 'ADJUST' | 'RETURN';

export type ReturnCondition = 'GOOD' | 'DAMAGED';

export type NavSection =
  | 'overview'
  | 'inventory'
  | 'movements'
  | 'procurement'
  | 'opname'
  | 'suppliers'
  | 'integration';

export type DataSourceMode = 'local' | 'google-sheets';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  location: string;
  unit: string;
  stock: number;
  minStock: number;
  unitPrice: number;
  supplier: string;
  imageUrl?: string;
  updatedAt: string;
}

export interface StockTransaction {
  id: string;
  timestamp: string;
  type: MovementType;
  sku: string;
  itemName: string;
  qty: number;
  stockBefore: number;
  stockAfter: number;
  reference: string;
  pic: string;
  notes: string;
  returnCondition?: ReturnCondition;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  category: string;
  leadTimeDays: number;
}

export interface IntegrationConfig {
  mode: DataSourceMode;
  gasUrl: string;
  gasSecret: string;
}

export interface ServerHealth {
  ok: boolean;
  runtime: string;
  envConfigured: boolean;
  hasSecret: boolean;
  timestamp: string;
}

export type DateFilterMode = 'all' | '7d' | 'month' | 'single' | 'range';

export interface DateFilter {
  mode: DateFilterMode;
  singleDate: string;
  startDate: string;
  endDate: string;
}

export interface WarehouseSnapshot {
  inventory: InventoryItem[];
  transactions: StockTransaction[];
  suppliers: Supplier[];
  spreadsheetName?: string;
  lastSync: string;
}

export type UserRole = 'ADMIN' | 'STAFF';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
}

export interface ManagedUser extends AuthUser {
  active: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthStatusResponse {
  ok: boolean;
  hasUsers: boolean;
  authenticated: boolean;
  spreadsheetName?: string;
  user: AuthUser | null;
}
