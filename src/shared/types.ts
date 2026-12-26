export type RoleName = 'Administrador' | 'Gerente' | 'Supervisor' | 'Vendedor';

export type PermissionKey =
  | 'dashboard.view'
  | 'clients.view'
  | 'clients.manage'
  | 'clients.docs'
  | 'inventory.view'
  | 'inventory.manage'
  | 'inventory.adjust'
  | 'quotes.view'
  | 'quotes.manage'
  | 'discounts.approve'
  | 'contracts.view'
  | 'contracts.manage'
  | 'deliveries.manage'
  | 'maintenance.view'
  | 'maintenance.manage'
  | 'billing.view'
  | 'billing.manage'
  | 'payments.record'
  | 'deposits.approve'
  | 'expenses.view'
  | 'expenses.manage'
  | 'reports.view'
  | 'whatsapp.send'
  | 'branches.manage'
  | 'users.manage'
  | 'company.manage'
  | 'audit.view';

export interface PermissionDef {
  key: PermissionKey;
  label: string;
  group: string;
}

export const PERMISSION_CATALOG: PermissionDef[] = [
  { key: 'dashboard.view', label: 'Ver dashboard e indicadores', group: 'General' },
  { key: 'clients.view', label: 'Consultar clientes', group: 'Clientes' },
  { key: 'clients.manage', label: 'Crear y editar clientes', group: 'Clientes' },
  { key: 'clients.docs', label: 'Gestionar documentos privados de clientes', group: 'Clientes' },
  { key: 'inventory.view', label: 'Consultar inventario y disponibilidad', group: 'Inventario' },
  { key: 'inventory.manage', label: 'Crear y editar equipos/herramientas', group: 'Inventario' },
  { key: 'inventory.adjust', label: 'Aprobar ajustes de inventario', group: 'Inventario' },
  { key: 'quotes.view', label: 'Ver cotizaciones', group: 'Comercial' },
  { key: 'quotes.manage', label: 'Crear y enviar cotizaciones', group: 'Comercial' },
  { key: 'discounts.approve', label: 'Autorizar descuentos (>10%)', group: 'Comercial' },
  { key: 'contracts.view', label: 'Ver contratos y reservas', group: 'Operaciones' },
  { key: 'contracts.manage', label: 'Crear contratos y reservas', group: 'Operaciones' },
  { key: 'deliveries.manage', label: 'Controlar entregas, devoluciones e inspecciones', group: 'Operaciones' },
  { key: 'maintenance.view', label: 'Consultar mantenimientos y daños', group: 'Mantenimiento' },
  { key: 'maintenance.manage', label: 'Registrar mantenimientos, daños y pérdidas', group: 'Mantenimiento' },
  { key: 'billing.view', label: 'Consultar facturas y cuentas por cobrar', group: 'Finanzas' },
  { key: 'billing.manage', label: 'Emitir y anular facturas', group: 'Finanzas' },
  { key: 'payments.record', label: 'Registrar pagos y recibos', group: 'Finanzas' },
  { key: 'deposits.approve', label: 'Aprobar devolución/retención de depósitos', group: 'Finanzas' },
  { key: 'expenses.view', label: 'Consultar gastos y compras', group: 'Finanzas' },
  { key: 'expenses.manage', label: 'Registrar gastos y compras', group: 'Finanzas' },
  { key: 'reports.view', label: 'Consultar y exportar reportes', group: 'Reportes' },
  { key: 'whatsapp.send', label: 'Enviar documentos por WhatsApp', group: 'Comunicación' },
  { key: 'branches.manage', label: 'Administrar sucursales y bodegas', group: 'Administración' },
  { key: 'users.manage', label: 'Administrar usuarios, roles y permisos', group: 'Administración' },
  { key: 'company.manage', label: 'Configurar empresa, logo y consecutivos', group: 'Administración' },
  { key: 'audit.view', label: 'Consultar registro de auditoría', group: 'Administración' },
];

export const ROLE_DEFAULT_PERMISSIONS: Record<RoleName, PermissionKey[]> = {
  Administrador: PERMISSION_CATALOG.map((p) => p.key),
  Gerente: [
    'dashboard.view',
    'clients.view',
    'clients.manage',
    'clients.docs',
    'inventory.view',
    'inventory.manage',
    'inventory.adjust',
    'quotes.view',
    'quotes.manage',
    'discounts.approve',
    'contracts.view',
    'contracts.manage',
    'deliveries.manage',
    'maintenance.view',
    'maintenance.manage',
    'billing.view',
    'billing.manage',
    'payments.record',
    'deposits.approve',
    'expenses.view',
    'expenses.manage',
    'reports.view',
    'whatsapp.send',
  ],
  Supervisor: [
    'dashboard.view',
    'clients.view',
    'inventory.view',
    'inventory.manage',
    'contracts.view',
    'deliveries.manage',
    'maintenance.view',
    'maintenance.manage',
    'reports.view',
    'whatsapp.send',
  ],
  Vendedor: [
    'dashboard.view',
    'clients.view',
    'clients.manage',
    'clients.docs',
    'inventory.view',
    'quotes.view',
    'quotes.manage',
    'contracts.view',
    'contracts.manage',
    'billing.view',
    'payments.record',
    'whatsapp.send',
  ],
};

export interface CompanySettings {
  commercialName: string;
  legalName: string;
  ruc: string;
  dv: string;
  fiscalAddress: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  itbmsRate: number;
  documentPrefix: string;
  timezone: string;
  currencySymbol: string;
  consecutives: {
    quote: number;
    contract: number;
    delivery: number;
    returnDoc: number;
    invoice: number;
    receipt: number;
    maintenance: number;
    expense: number;
  };
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  province: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  active: boolean;
}

export interface Warehouse {
  id: string;
  branchId: string;
  code: string;
  name: string;
  type: 'Principal' | 'Patio de Maquinaria' | 'Taller' | 'Bodega Secundaria';
  address: string;
  active: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: RoleName;
  permissions: PermissionKey[];
  allBranches: boolean;
  branchIds: string[];
  active: boolean;
  createdAt: string;
}

export interface ClientDocument {
  id: string;
  clientId: string;
  title: string;
  category: 'Cédula / Pasaporte' | 'RUC / Aviso de Operación' | 'Licencia de Conducir' | 'Contrato Firmado' | 'Otro';
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Client {
  id: string;
  code: string;
  clientType: 'Empresa' | 'Persona Natural';
  name: string;
  legalName: string;
  taxId: string;
  dv: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  province: string;
  creditLimit: number;
  branchId: string;
  notes: string;
  createdAt: string;
}

export type EquipmentCategory = 'Herramientas' | 'Equipos' | 'Maquinarias' | 'Vehículos';
export type EquipmentStatus =
  | 'Disponible'
  | 'Alquilado'
  | 'Reservado'
  | 'En Mantenimiento'
  | 'Dañado'
  | 'Perdido';

export interface EquipmentItem {
  id: string;
  code: string;
  name: string;
  category: EquipmentCategory;
  trackingMode: 'individual' | 'quantity';
  brand: string;
  model: string;
  serialOrPlate: string;
  branchId: string;
  warehouseId: string;
  locationZone: string;
  status: EquipmentStatus;
  totalQty: number;
  availableQty: number;
  rentedQty: number;
  maintenanceQty: number;
  hourlyRate: number;
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
  depositAmount: number;
  acquisitionCost: number;
  hourMeterOrKm: number;
  imageUrl: string;
  notes: string;
}

export interface RentalLineItem {
  equipmentId: string;
  equipmentCode: string;
  equipmentName: string;
  trackingMode: 'individual' | 'quantity';
  quantity: number;
  ratePeriod: 'hora' | 'día' | 'semana' | 'mes';
  unitRate: number;
  unitsCount: number;
  lineSubtotal: number;
  depositUnit: number;
}

export type QuoteStatus = 'Borrador' | 'Enviada' | 'Aprobada' | 'Convertida' | 'Vencida' | 'Rechazada';

export interface Quote {
  id: string;
  number: string;
  branchId: string;
  clientId: string;
  issueDate: string;
  validUntil: string;
  startDate: string;
  endDate: string;
  days: number;
  items: RentalLineItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  discountApprovedBy?: string;
  itbmsAmount: number;
  total: number;
  depositTotal: number;
  status: QuoteStatus;
  notes: string;
  createdBy: string;
  convertedContractId?: string;
}

export type ContractStatus =
  | 'Reservado'
  | 'Activo'
  | 'Entregado'
  | 'Vencido'
  | 'Devuelto'
  | 'Cerrado'
  | 'Cancelado';

export type DepositStatus =
  | 'Pendiente'
  | 'Retenido'
  | 'Devuelto Parcial'
  | 'Devuelto Total'
  | 'Aplicado a Daños';

export interface Contract {
  id: string;
  number: string;
  type: 'Alquiler' | 'Reserva';
  quoteId?: string;
  branchId: string;
  warehouseId: string;
  clientId: string;
  startDate: string;
  endDate: string;
  actualReturnDate?: string;
  days: number;
  items: RentalLineItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  itbmsAmount: number;
  total: number;
  depositAmount: number;
  depositCollected: number;
  depositRetained: number;
  depositReturned: number;
  depositStatus: DepositStatus;
  depositApprovedBy?: string;
  status: ContractStatus;
  projectLocation: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface DamageItem {
  equipmentId: string;
  equipmentName: string;
  kind: 'Daño' | 'Pérdida' | 'Faltante';
  description: string;
  estimatedCost: number;
}

export interface DeliveryRecord {
  id: string;
  number: string;
  type: 'Entrega' | 'Devolución';
  contractId: string;
  branchId: string;
  date: string;
  responsibleName: string;
  responsibleDoc: string;
  meterReading: number;
  conditionSummary: string;
  lateFee: number;
  damageFee: number;
  damages: DamageItem[];
  createdBy: string;
}

export interface MaintenanceRecord {
  id: string;
  code: string;
  equipmentId: string;
  branchId: string;
  type: 'Preventivo' | 'Correctivo' | 'Daño de Cliente' | 'Pérdida';
  contractId?: string;
  title: string;
  description: string;
  provider: string;
  partsCost: number;
  laborCost: number;
  totalCost: number;
  startDate: string;
  endDate?: string;
  status: 'Programado' | 'En Proceso' | 'Completado';
  createdBy: string;
}

export type InvoiceStatus = 'Pendiente' | 'Parcial' | 'Pagada' | 'Vencida' | 'Anulada';

export interface Invoice {
  id: string;
  number: string;
  contractId?: string;
  branchId: string;
  clientId: string;
  issueDate: string;
  dueDate: string;
  items: { description: string; quantity: number; unitPrice: number; total: number }[];
  subtotal: number;
  discountAmount: number;
  itbmsAmount: number;
  total: number;
  paidAmount: number;
  balance: number;
  status: InvoiceStatus;
  notes: string;
  createdBy: string;
}

export type PaymentMethod = 'Efectivo' | 'ACH / Transferencia' | 'Yappy' | 'Tarjeta' | 'Cheque' | 'Aplicación Depósito';

export interface PaymentReceipt {
  id: string;
  number: string;
  invoiceId?: string;
  contractId?: string;
  branchId: string;
  clientId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  concept: string;
  movementType: 'Pago Factura' | 'Depósito Garantía' | 'Devolución Depósito' | 'Retención Depósito';
  createdBy: string;
}

export interface ExpenseRecord {
  id: string;
  code: string;
  branchId: string;
  category:
    | 'Combustible'
    | 'Repuestos'
    | 'Mantenimiento Externo'
    | 'Compra de Equipos'
    | 'Subarrendamiento'
    | 'Servicios Públicos'
    | 'Planilla'
    | 'Otros';
  supplier: string;
  supplierRuc: string;
  invoiceRef: string;
  description: string;
  amount: number;
  itbms: number;
  total: number;
  date: string;
  equipmentId?: string;
  createdBy: string;
}

export interface WhatsAppLog {
  id: string;
  clientId: string;
  clientName: string;
  phone: string;
  documentType: string;
  documentNumber: string;
  message: string;
  mode: 'cloud_api' | 'wa_me';
  status: 'Enviado' | 'Preparado' | 'Error';
  sentBy: string;
  sentAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: string;
  branchId: string;
  action: string;
  module: string;
  entityId: string;
  summary: string;
}

export function hasPermission(user: UserAccount | null | undefined, perm: PermissionKey): boolean {
  if (!user || !user.active) return false;
  return user.permissions.includes(perm);
}

export function canAccessBranch(user: UserAccount | null | undefined, branchId: string): boolean {
  if (!user || !user.active) return false;
  if (user.allBranches) return true;
  return user.branchIds.includes(branchId);
}

export function formatCurrency(amount: number, symbol = 'B/.'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol} ${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPanamaDate(iso: string | undefined): string {
  if (!iso) return '—';
  const date = iso.length === 10 ? new Date(`${iso}T12:00:00-05:00`) : new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-PA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatPanamaDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-PA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function todayPanamaISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return parts;
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
