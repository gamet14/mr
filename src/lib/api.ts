import type {
  AuditLog,
  Branch,
  Client,
  ClientDocument,
  CompanySettings,
  Contract,
  DeliveryRecord,
  EquipmentItem,
  ExpenseRecord,
  Invoice,
  MaintenanceRecord,
  PaymentReceipt,
  Quote,
  UserAccount,
  Warehouse,
  WhatsAppLog,
} from '../shared/types.ts';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(url, { ...options, headers });
  const contentType = resp.headers.get('content-type') || '';
  if (!resp.ok) {
    if (contentType.includes('application/json')) {
      const errJson = (await resp.json()) as { error?: string };
      throw new Error(errJson.error || `Error HTTP ${resp.status}`);
    }
    throw new Error(`Error HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

export async function fetchAuthorizedBlobUrl(url: string): Promise<string> {
  const headers = new Headers();
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  const resp = await fetch(url, { headers });
  if (!resp.ok) throw new Error('No se pudo descargar el documento privado.');
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

export interface WorkspaceData {
  user: UserAccount;
  company: CompanySettings;
  branches: Branch[];
  allBranchesList: Branch[];
  warehouses: Warehouse[];
  users: UserAccount[];
  clients: Client[];
  clientDocuments: ClientDocument[];
  equipment: EquipmentItem[];
  quotes: Quote[];
  contracts: Contract[];
  deliveries: DeliveryRecord[];
  maintenance: MaintenanceRecord[];
  invoices: Invoice[];
  payments: PaymentReceipt[];
  expenses: ExpenseRecord[];
  whatsappLogs: WhatsAppLog[];
  auditLogs: AuditLog[];
  whatsappCloudEnabled: boolean;
}

export interface PublicBrandInfo {
  company: {
    commercialName: string;
    legalName: string;
    ruc: string;
    dv: string;
    logoUrl: string;
    primaryColor: string;
    accentColor: string;
    timezone: string;
    currencySymbol: string;
  };
  setup: {
    needsInitialAdminSetup: boolean;
    envAdminConfigured: boolean;
  };
}
