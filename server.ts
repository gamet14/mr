import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  CLIENT_DOCS_DIR,
  appendAudit,
  nextDocNumber,
  readDb,
  writeDb,
} from './server/db.ts';
import {
  assertBranchAccess,
  authenticateUser,
  claimInitialAdminPassword,
  getAuthSetupStatus,
  hashPassword,
  requireAuth,
  requirePermission,
  sanitizeUser,
  signSessionToken,
  type AuthRequest,
} from './server/auth.ts';
import {
  ROLE_DEFAULT_PERMISSIONS,
  hasPermission,
  todayPanamaISO,
  type Branch,
  type Client,
  type Contract,
  type DamageItem,
  type DeliveryRecord,
  type EquipmentItem,
  type ExpenseRecord,
  type Invoice,
  type MaintenanceRecord,
  type PaymentReceipt,
  type PermissionKey,
  type Quote,
  type RentalLineItem,
  type RoleName,
  type Warehouse,
} from './src/shared/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const app = express();

app.use(express.json({ limit: '10mb' }));

// Public brand config for login screen (no secrets)
app.get('/api/public-brand', (_req, res) => {
  const db = readDb();
  const status = getAuthSetupStatus();
  res.json({
    company: {
      commercialName: db.company.commercialName,
      legalName: db.company.legalName,
      ruc: db.company.ruc,
      dv: db.company.dv,
      logoUrl: db.company.logoUrl,
      primaryColor: db.company.primaryColor,
      accentColor: db.company.accentColor,
      timezone: db.company.timezone,
      currencySymbol: db.company.currencySymbol,
    },
    setup: status,
  });
});

// Auth endpoints
app.post('/api/auth/claim-admin', (req, res) => {
  try {
    const { email, password, name } = req.body as { email?: string; password?: string; name?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Correo y contraseña requeridos.' });
      return;
    }
    const admin = claimInitialAdminPassword(email, password, name);
    const token = signSessionToken(admin.id);
    res.json({ token, user: admin });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo activar el administrador.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Ingresa correo y contraseña.' });
    return;
  }
  const user = authenticateUser(email, password);
  if (!user) {
    res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
    return;
  }
  const db = readDb();
  appendAudit(db, user, user.branchIds[0] || 'branch-pty', 'INICIO_SESION', 'Autenticación', user.id, `Inicio de sesión exitoso (${user.role})`);
  writeDb(db);
  const token = signSessionToken(user.id);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.currentUser });
});

// Bootstrap workspace data filtered by user's branch & permissions
app.get('/api/workspace', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const allowedBranchIds = new Set(
    user.allBranches ? db.branches.map((b) => b.id) : user.branchIds
  );

  const branches = db.branches.filter((b) => allowedBranchIds.has(b.id));
  const warehouses = db.warehouses.filter((w) => allowedBranchIds.has(w.branchId));

  res.json({
    user,
    company: db.company,
    branches,
    allBranchesList: db.branches,
    warehouses,
    users: hasPermission(user, 'users.manage') ? db.users.map(sanitizeUser) : [],
    clients: hasPermission(user, 'clients.view')
      ? db.clients.filter((c) => allowedBranchIds.has(c.branchId))
      : [],
    clientDocuments: hasPermission(user, 'clients.docs')
      ? db.clientDocuments
          .filter((d) => {
            const client = db.clients.find((c) => c.id === d.clientId);
            return client ? allowedBranchIds.has(client.branchId) : false;
          })
          .map(({ storedFilename: _s, ...pub }) => pub)
      : [],
    equipment: hasPermission(user, 'inventory.view')
      ? db.equipment.filter((e) => allowedBranchIds.has(e.branchId))
      : [],
    quotes: hasPermission(user, 'quotes.view')
      ? db.quotes.filter((q) => allowedBranchIds.has(q.branchId))
      : [],
    contracts: hasPermission(user, 'contracts.view')
      ? db.contracts.filter((c) => allowedBranchIds.has(c.branchId))
      : [],
    deliveries: hasPermission(user, 'contracts.view')
      ? db.deliveries.filter((d) => allowedBranchIds.has(d.branchId))
      : [],
    maintenance: hasPermission(user, 'maintenance.view')
      ? db.maintenance.filter((m) => allowedBranchIds.has(m.branchId))
      : [],
    invoices: hasPermission(user, 'billing.view')
      ? db.invoices.filter((i) => allowedBranchIds.has(i.branchId))
      : [],
    payments: hasPermission(user, 'billing.view')
      ? db.payments.filter((p) => allowedBranchIds.has(p.branchId))
      : [],
    expenses: hasPermission(user, 'expenses.view')
      ? db.expenses.filter((e) => allowedBranchIds.has(e.branchId))
      : [],
    whatsappLogs: hasPermission(user, 'whatsapp.send')
      ? db.whatsappLogs.slice(0, 100)
      : [],
    auditLogs: hasPermission(user, 'audit.view')
      ? db.auditLogs.slice(0, 200)
      : [],
    whatsappCloudEnabled: Boolean(
      process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
  });
});

// Company Settings
app.put('/api/company', requireAuth, requirePermission('company.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body;
  db.company = {
    ...db.company,
    commercialName: String(body.commercialName ?? db.company.commercialName).trim() || 'MULTI RENT',
    legalName: String(body.legalName ?? db.company.legalName).trim(),
    ruc: String(body.ruc ?? db.company.ruc).trim(),
    dv: String(body.dv ?? db.company.dv).trim(),
    fiscalAddress: String(body.fiscalAddress ?? db.company.fiscalAddress).trim(),
    phone: String(body.phone ?? db.company.phone).trim(),
    whatsapp: String(body.whatsapp ?? db.company.whatsapp).trim(),
    email: String(body.email ?? db.company.email).trim(),
    website: String(body.website ?? db.company.website).trim(),
    logoUrl: String(body.logoUrl ?? db.company.logoUrl).trim(),
    primaryColor: String(body.primaryColor ?? db.company.primaryColor).trim(),
    accentColor: String(body.accentColor ?? db.company.accentColor).trim(),
    itbmsRate: Math.max(0, Math.min(25, Number(body.itbmsRate ?? db.company.itbmsRate))),
    documentPrefix: String(body.documentPrefix ?? db.company.documentPrefix).trim().toUpperCase() || 'MR',
    consecutives: body.consecutives ? { ...db.company.consecutives, ...body.consecutives } : db.company.consecutives,
  };
  appendAudit(db, user, 'branch-pty', 'ACTUALIZAR_EMPRESA', 'Configuración', 'company', `Configuración corporativa actualizada (${db.company.commercialName})`);
  writeDb(db);
  res.json({ company: db.company });
});

// Branches & Warehouses
app.post('/api/branches', requireAuth, requirePermission('branches.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Branch>;
  if (!body.name || !body.code) {
    res.status(400).json({ error: 'Código y nombre de sucursal son requeridos.' });
    return;
  }
  const branch: Branch = {
    id: `branch-${Date.now().toString(36)}`,
    code: body.code.trim().toUpperCase(),
    name: body.name.trim(),
    province: body.province?.trim() || 'Panamá',
    city: body.city?.trim() || 'Ciudad de Panamá',
    address: body.address?.trim() || '',
    phone: body.phone?.trim() || '',
    email: body.email?.trim() || '',
    active: body.active ?? true,
  };
  db.branches.push(branch);
  appendAudit(db, user, branch.id, 'CREAR_SUCURSAL', 'Sucursales', branch.id, `Sucursal creada: ${branch.code} - ${branch.name}`);
  writeDb(db);
  res.json({ branch });
});

app.put('/api/branches/:id', requireAuth, requirePermission('branches.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const idx = db.branches.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Sucursal no encontrada.' });
    return;
  }
  db.branches[idx] = { ...db.branches[idx], ...req.body, id: db.branches[idx].id };
  appendAudit(db, user, db.branches[idx].id, 'EDITAR_SUCURSAL', 'Sucursales', db.branches[idx].id, `Sucursal actualizada: ${db.branches[idx].name}`);
  writeDb(db);
  res.json({ branch: db.branches[idx] });
});

app.post('/api/warehouses', requireAuth, requirePermission('branches.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Warehouse>;
  if (!body.name || !body.code || !body.branchId) {
    res.status(400).json({ error: 'Sucursal, código y nombre de bodega son requeridos.' });
    return;
  }
  const wh: Warehouse = {
    id: `wh-${Date.now().toString(36)}`,
    branchId: body.branchId,
    code: body.code.trim().toUpperCase(),
    name: body.name.trim(),
    type: body.type || 'Principal',
    address: body.address?.trim() || '',
    active: body.active ?? true,
  };
  db.warehouses.push(wh);
  appendAudit(db, user, wh.branchId, 'CREAR_BODEGA', 'Bodegas', wh.id, `Bodega creada: ${wh.code} - ${wh.name}`);
  writeDb(db);
  res.json({ warehouse: wh });
});

// Users, Roles & Permissions
app.post('/api/users', requireAuth, requirePermission('users.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const actor = req.currentUser!;
  const body = req.body as {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
    role?: RoleName;
    permissions?: PermissionKey[];
    allBranches?: boolean;
    branchIds?: string[];
  };
  if (!body.name || !body.email || !body.password || !body.role) {
    res.status(400).json({ error: 'Nombre, correo, contraseña y rol son requeridos.' });
    return;
  }
  if (body.password.length < 6) {
    res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    return;
  }
  const email = body.email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(400).json({ error: 'Ya existe un usuario con ese correo.' });
    return;
  }
  const newUser = {
    id: `usr-${Date.now().toString(36)}`,
    name: body.name.trim(),
    email,
    phone: body.phone?.trim() || '',
    role: body.role,
    permissions: body.permissions && body.permissions.length > 0 ? body.permissions : [...ROLE_DEFAULT_PERMISSIONS[body.role]],
    allBranches: Boolean(body.allBranches),
    branchIds: body.branchIds && body.branchIds.length > 0 ? body.branchIds : ['branch-pty'],
    active: true,
    createdAt: todayPanamaISO(),
    passwordHash: hashPassword(body.password),
  };
  db.users.push(newUser);
  appendAudit(db, actor, 'branch-pty', 'CREAR_USUARIO', 'Seguridad', newUser.id, `Usuario creado: ${newUser.name} (${newUser.role})`);
  writeDb(db);
  res.json({ user: sanitizeUser(newUser) });
});

app.put('/api/users/:id', requireAuth, requirePermission('users.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const actor = req.currentUser!;
  const idx = db.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  const target = db.users[idx];
  const body = req.body as {
    name?: string;
    phone?: string;
    role?: RoleName;
    permissions?: PermissionKey[];
    allBranches?: boolean;
    branchIds?: string[];
    active?: boolean;
    newPassword?: string;
  };
  if (body.name !== undefined) target.name = body.name.trim();
  if (body.phone !== undefined) target.phone = body.phone.trim();
  if (body.role !== undefined) target.role = body.role;
  if (body.permissions !== undefined) target.permissions = body.permissions;
  if (body.allBranches !== undefined) target.allBranches = body.allBranches;
  if (body.branchIds !== undefined) target.branchIds = body.branchIds;
  if (body.active !== undefined) target.active = body.active;
  if (body.newPassword && body.newPassword.length >= 6) {
    target.passwordHash = hashPassword(body.newPassword);
  }
  appendAudit(db, actor, 'branch-pty', 'ACTUALIZAR_USUARIO', 'Seguridad', target.id, `Permisos/datos actualizados para ${target.name} (${target.role})`);
  writeDb(db);
  res.json({ user: sanitizeUser(target) });
});

// Clients & Private Documents
app.post('/api/clients', requireAuth, requirePermission('clients.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Client>;
  if (!body.name || !body.taxId || !body.branchId) {
    res.status(400).json({ error: 'Nombre, RUC/Cédula y sucursal son obligatorios.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'No tienes acceso a esa sucursal.' });
    return;
  }
  const client: Client = {
    id: `cli-${Date.now().toString(36)}`,
    code: `CLI-${String(db.clients.length + 1).padStart(3, '0')}`,
    clientType: body.clientType || 'Empresa',
    name: body.name.trim(),
    legalName: body.legalName?.trim() || body.name.trim(),
    taxId: body.taxId.trim(),
    dv: body.dv?.trim() || '00',
    phone: body.phone?.trim() || '',
    whatsapp: (body.whatsapp || body.phone || '').replace(/[^\d]/g, ''),
    email: body.email?.trim() || '',
    address: body.address?.trim() || '',
    province: body.province?.trim() || 'Panamá',
    creditLimit: Math.max(0, Number(body.creditLimit || 0)),
    branchId: body.branchId,
    notes: body.notes?.trim() || '',
    createdAt: todayPanamaISO(),
  };
  db.clients.unshift(client);
  appendAudit(db, user, client.branchId, 'CREAR_CLIENTE', 'Clientes', client.id, `Cliente registrado: ${client.name} (${client.taxId})`);
  writeDb(db);
  res.json({ client });
});

app.put('/api/clients/:id', requireAuth, requirePermission('clients.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const idx = db.clients.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  if (!assertBranchAccess(user, db.clients[idx].branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const updated: Client = { ...db.clients[idx], ...req.body, id: db.clients[idx].id };
  if (updated.whatsapp) updated.whatsapp = updated.whatsapp.replace(/[^\d]/g, '');
  db.clients[idx] = updated;
  appendAudit(db, user, updated.branchId, 'EDITAR_CLIENTE', 'Clientes', updated.id, `Cliente actualizado: ${updated.name}`);
  writeDb(db);
  res.json({ client: updated });
});

app.post('/api/clients/:id/documents', requireAuth, requirePermission('clients.docs'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const client = db.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  if (!assertBranchAccess(user, client.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const { title, category, filename, mimeType, dataBase64 } = req.body as {
    title?: string;
    category?: 'Cédula / Pasaporte' | 'RUC / Aviso de Operación' | 'Licencia de Conducir' | 'Contrato Firmado' | 'Otro';
    filename?: string;
    mimeType?: string;
    dataBase64?: string;
  };
  if (!title || !filename || !dataBase64) {
    res.status(400).json({ error: 'Título, archivo y contenido son requeridos.' });
    return;
  }
  const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
  const safeMime = mimeType && allowedTypes.has(mimeType) ? mimeType : 'application/octet-stream';
  if (safeMime === 'application/octet-stream') {
    res.status(400).json({ error: 'Solo se permiten documentos PDF, JPG, PNG o WEBP.' });
    return;
  }
  const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'El archivo debe pesar entre 1 byte y 5 MB.' });
    return;
  }
  const ext = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 8) || '.bin';
  const storedFilename = `${client.id}-${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(CLIENT_DOCS_DIR, storedFilename);
  if (!targetPath.startsWith(CLIENT_DOCS_DIR + path.sep)) {
    res.status(400).json({ error: 'Ruta inválida.' });
    return;
  }
  fs.writeFileSync(targetPath, buf);

  const docRecord = {
    id: `doc-${Date.now().toString(36)}`,
    clientId: client.id,
    title: title.trim(),
    category: category || 'Otro',
    originalFilename: path.basename(filename).slice(0, 120),
    storedFilename,
    mimeType: safeMime,
    sizeBytes: buf.length,
    uploadedBy: user.name,
    uploadedAt: new Date().toISOString(),
  };
  db.clientDocuments.unshift(docRecord);
  appendAudit(db, user, client.branchId, 'SUBIR_DOCUMENTO', 'Clientes', docRecord.id, `Documento privado subido para ${client.name}: ${docRecord.title}`);
  writeDb(db);
  const { storedFilename: _s, ...pubDoc } = docRecord;
  res.json({ document: pubDoc });
});

app.get('/api/client-documents/:docId/download', requireAuth, requirePermission('clients.docs'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const doc = db.clientDocuments.find((d) => d.id === req.params.docId);
  if (!doc) {
    res.status(404).json({ error: 'Documento no encontrado.' });
    return;
  }
  const client = db.clients.find((c) => c.id === doc.clientId);
  if (!client || !assertBranchAccess(user, client.branchId)) {
    res.status(403).json({ error: 'Acceso denegado.' });
    return;
  }
  const filePath = path.resolve(CLIENT_DOCS_DIR, doc.storedFilename);
  if (!filePath.startsWith(CLIENT_DOCS_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Archivo no disponible en almacenamiento privado.' });
    return;
  }
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${doc.originalFilename.replace(/"/g, '')}"`);
  fs.createReadStream(filePath).pipe(res);
});

// Equipment & Inventory
app.post('/api/equipment', requireAuth, requirePermission('inventory.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<EquipmentItem>;
  if (!body.name || !body.branchId || !body.warehouseId || !body.category) {
    res.status(400).json({ error: 'Nombre, categoría, sucursal y bodega son obligatorios.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const trackingMode = body.trackingMode || 'individual';
  const totalQty = trackingMode === 'individual' ? 1 : Math.max(1, Number(body.totalQty || 1));
  const item: EquipmentItem = {
    id: `eq-${Date.now().toString(36)}`,
    code: body.code?.trim().toUpperCase() || `${db.company.documentPrefix}-EQ-${String(db.equipment.length + 1).padStart(3, '0')}`,
    name: body.name.trim(),
    category: body.category,
    trackingMode,
    brand: body.brand?.trim() || '',
    model: body.model?.trim() || '',
    serialOrPlate: body.serialOrPlate?.trim() || 'S/N',
    branchId: body.branchId,
    warehouseId: body.warehouseId,
    locationZone: body.locationZone?.trim() || 'Bodega General',
    status: body.status || 'Disponible',
    totalQty,
    availableQty: body.status === 'En Mantenimiento' ? 0 : totalQty,
    rentedQty: 0,
    maintenanceQty: body.status === 'En Mantenimiento' ? totalQty : 0,
    hourlyRate: Math.max(0, Number(body.hourlyRate || 0)),
    dailyRate: Math.max(0, Number(body.dailyRate || 0)),
    weeklyRate: Math.max(0, Number(body.weeklyRate || 0)),
    monthlyRate: Math.max(0, Number(body.monthlyRate || 0)),
    depositAmount: Math.max(0, Number(body.depositAmount || 0)),
    acquisitionCost: Math.max(0, Number(body.acquisitionCost || 0)),
    hourMeterOrKm: Math.max(0, Number(body.hourMeterOrKm || 0)),
    imageUrl: body.imageUrl?.trim() || '',
    notes: body.notes?.trim() || '',
  };
  db.equipment.unshift(item);
  appendAudit(db, user, item.branchId, 'CREAR_EQUIPO', 'Inventario', item.id, `Equipo agregado: ${item.code} - ${item.name} (${item.trackingMode})`);
  writeDb(db);
  res.json({ equipment: item });
});

app.put('/api/equipment/:id', requireAuth, requirePermission('inventory.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const idx = db.equipment.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Equipo no encontrado.' });
    return;
  }
  const existing = db.equipment[idx];
  if (!assertBranchAccess(user, existing.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const body = req.body as Partial<EquipmentItem> & { isInventoryAdjustment?: boolean };
  if (body.isInventoryAdjustment && !hasPermission(user, 'inventory.adjust')) {
    res.status(403).json({ error: 'Se requiere permiso de Gerente/Administrador para aprobar ajustes de inventario.' });
    return;
  }
  const updated: EquipmentItem = { ...existing, ...body, id: existing.id };
  db.equipment[idx] = updated;
  appendAudit(
    db,
    user,
    updated.branchId,
    body.isInventoryAdjustment ? 'AJUSTE_INVENTARIO' : 'EDITAR_EQUIPO',
    'Inventario',
    updated.id,
    `${body.isInventoryAdjustment ? 'Ajuste de inventario aprobado' : 'Equipo actualizado'}: ${updated.code} - ${updated.name} (Disp: ${updated.availableQty}/${updated.totalQty})`
  );
  writeDb(db);
  res.json({ equipment: updated });
});

// Quotes
app.post('/api/quotes', requireAuth, requirePermission('quotes.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Quote>;
  if (!body.clientId || !body.branchId || !body.items || body.items.length === 0) {
    res.status(400).json({ error: 'Cliente, sucursal y al menos un ítem son obligatorios.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const discountPercent = Math.max(0, Math.min(100, Number(body.discountPercent || 0)));
  if (discountPercent > 10 && !hasPermission(user, 'discounts.approve')) {
    res.status(403).json({ error: 'Descuentos mayores al 10% requieren autorización de Gerencia o Administrador.' });
    return;
  }

  const subtotal = body.items.reduce((acc, it) => acc + Number(it.lineSubtotal || 0), 0);
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discountAmount);
  const itbmsAmount = Number(((taxable * db.company.itbmsRate) / 100).toFixed(2));
  const total = Number((taxable + itbmsAmount).toFixed(2));
  const depositTotal = body.items.reduce((acc, it) => acc + Number(it.depositUnit || 0) * Number(it.quantity || 1), 0);

  const quote: Quote = {
    id: `cot-${Date.now().toString(36)}`,
    number: nextDocNumber(db, 'quote', 'COT'),
    branchId: body.branchId,
    clientId: body.clientId,
    issueDate: body.issueDate || todayPanamaISO(),
    validUntil: body.validUntil || todayPanamaISO(),
    startDate: body.startDate || todayPanamaISO(),
    endDate: body.endDate || todayPanamaISO(),
    days: Math.max(1, Number(body.days || 1)),
    items: body.items,
    subtotal,
    discountPercent,
    discountAmount,
    discountApprovedBy: discountPercent > 10 ? user.name : undefined,
    itbmsAmount,
    total,
    depositTotal,
    status: body.status || 'Enviada',
    notes: body.notes?.trim() || '',
    createdBy: user.id,
  };
  db.quotes.unshift(quote);
  appendAudit(db, user, quote.branchId, 'CREAR_COTIZACION', 'Cotizaciones', quote.id, `Cotización ${quote.number} creada por B/. ${quote.total.toFixed(2)}`);
  writeDb(db);
  res.json({ quote });
});

app.put('/api/quotes/:id/status', requireAuth, requirePermission('quotes.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const q = db.quotes.find((x) => x.id === req.params.id);
  if (!q) {
    res.status(404).json({ error: 'Cotización no encontrada.' });
    return;
  }
  if (!assertBranchAccess(user, q.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  q.status = req.body.status || q.status;
  appendAudit(db, user, q.branchId, 'CAMBIO_ESTADO_COTIZACION', 'Cotizaciones', q.id, `Cotización ${q.number} marcada como ${q.status}`);
  writeDb(db);
  res.json({ quote: q });
});

// Helper to reserve/deduct inventory when activating a contract
function applyContractInventoryAllocation(
  equipmentList: EquipmentItem[],
  items: RentalLineItem[],
  contractType: 'Alquiler' | 'Reserva'
): string | null {
  for (const line of items) {
    const eq = equipmentList.find((e) => e.id === line.equipmentId);
    if (!eq) return `Equipo no encontrado: ${line.equipmentName}`;
    if (eq.availableQty < line.quantity) {
      return `Disponibilidad insuficiente para ${eq.name} (disponible: ${eq.availableQty}, solicitado: ${line.quantity}).`;
    }
  }
  for (const line of items) {
    const eq = equipmentList.find((e) => e.id === line.equipmentId)!;
    eq.availableQty -= line.quantity;
    if (contractType === 'Alquiler') {
      eq.rentedQty += line.quantity;
      if (eq.trackingMode === 'individual') eq.status = 'Alquilado';
    } else if (eq.trackingMode === 'individual') {
      eq.status = 'Reservado';
    }
  }
  return null;
}

// Convert quote to contract or create contract directly
app.post('/api/contracts', requireAuth, requirePermission('contracts.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Contract> & { autoCreateInvoice?: boolean };
  if (!body.clientId || !body.branchId || !body.items || body.items.length === 0) {
    res.status(400).json({ error: 'Cliente, sucursal y equipos son requeridos.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const discountPercent = Math.max(0, Math.min(100, Number(body.discountPercent || 0)));
  if (discountPercent > 10 && !hasPermission(user, 'discounts.approve')) {
    res.status(403).json({ error: 'Descuentos mayores al 10% requieren permiso de Gerencia o Administrador.' });
    return;
  }

  const contractType: 'Alquiler' | 'Reserva' = body.type === 'Reserva' ? 'Reserva' : 'Alquiler';
  const errMsg = applyContractInventoryAllocation(db.equipment, body.items, contractType);
  if (errMsg) {
    res.status(400).json({ error: errMsg });
    return;
  }

  const subtotal = body.items.reduce((acc, it) => acc + Number(it.lineSubtotal || 0), 0);
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discountAmount);
  const itbmsAmount = Number(((taxable * db.company.itbmsRate) / 100).toFixed(2));
  const total = Number((taxable + itbmsAmount).toFixed(2));
  const depositAmount =
    body.depositAmount !== undefined
      ? Number(body.depositAmount)
      : body.items.reduce((acc, it) => acc + Number(it.depositUnit || 0) * Number(it.quantity || 1), 0);

  const defaultWh = db.warehouses.find((w) => w.branchId === body.branchId);
  const contract: Contract = {
    id: `con-${Date.now().toString(36)}`,
    number: nextDocNumber(db, 'contract', 'CON'),
    type: contractType,
    quoteId: body.quoteId,
    branchId: body.branchId,
    warehouseId: body.warehouseId || defaultWh?.id || 'wh-pty-1',
    clientId: body.clientId,
    startDate: body.startDate || todayPanamaISO(),
    endDate: body.endDate || todayPanamaISO(),
    days: Math.max(1, Number(body.days || 1)),
    items: body.items,
    subtotal,
    discountPercent,
    discountAmount,
    itbmsAmount,
    total,
    depositAmount,
    depositCollected: Number(body.depositCollected || 0),
    depositRetained: 0,
    depositReturned: 0,
    depositStatus: Number(body.depositCollected || 0) > 0 ? 'Retenido' : 'Pendiente',
    status: contractType === 'Reserva' ? 'Reservado' : 'Activo',
    projectLocation: body.projectLocation?.trim() || 'Por definir',
    notes: body.notes?.trim() || '',
    createdBy: user.id,
    createdAt: todayPanamaISO(),
  };
  db.contracts.unshift(contract);

  if (contract.quoteId) {
    const q = db.quotes.find((x) => x.id === contract.quoteId);
    if (q) {
      q.status = 'Convertida';
      q.convertedContractId = contract.id;
    }
  }

  let createdInvoice: Invoice | undefined;
  if (body.autoCreateInvoice !== false) {
    createdInvoice = {
      id: `fac-${Date.now().toString(36)}`,
      number: nextDocNumber(db, 'invoice', 'FAC'),
      contractId: contract.id,
      branchId: contract.branchId,
      clientId: contract.clientId,
      issueDate: todayPanamaISO(),
      dueDate: contract.endDate,
      items: contract.items.map((it) => ({
        description: `${it.equipmentName} (${it.quantity} ud x ${it.unitsCount} ${it.ratePeriod})`,
        quantity: it.quantity,
        unitPrice: Number((it.lineSubtotal / Math.max(1, it.quantity)).toFixed(2)),
        total: it.lineSubtotal,
      })),
      subtotal: contract.subtotal,
      discountAmount: contract.discountAmount,
      itbmsAmount: contract.itbmsAmount,
      total: contract.total,
      paidAmount: 0,
      balance: contract.total,
      status: 'Pendiente',
      notes: `Factura generada desde contrato ${contract.number}`,
      createdBy: user.id,
    };
    db.invoices.unshift(createdInvoice);
  }

  if (contract.depositCollected > 0) {
    const rec: PaymentReceipt = {
      id: `rec-${Date.now().toString(36)}`,
      number: nextDocNumber(db, 'receipt', 'REC'),
      contractId: contract.id,
      branchId: contract.branchId,
      clientId: contract.clientId,
      date: todayPanamaISO(),
      amount: contract.depositCollected,
      method: 'ACH / Transferencia',
      reference: `DEP-${contract.number}`,
      concept: `Depósito de garantía recibido para ${contract.number}`,
      movementType: 'Depósito Garantía',
      createdBy: user.id,
    };
    db.payments.unshift(rec);
  }

  appendAudit(db, user, contract.branchId, 'CREAR_CONTRATO', 'Contratos', contract.id, `${contract.type} ${contract.number} creado por B/. ${contract.total.toFixed(2)}`);
  writeDb(db);
  res.json({ contract, invoice: createdInvoice });
});

// Deliveries & Returns
app.post('/api/deliveries', requireAuth, requirePermission('deliveries.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as {
    type: 'Entrega' | 'Devolución';
    contractId: string;
    date?: string;
    responsibleName?: string;
    responsibleDoc?: string;
    meterReading?: number;
    conditionSummary?: string;
    lateFee?: number;
    damages?: DamageItem[];
    sendDamagedToMaintenance?: boolean;
  };
  const contract = db.contracts.find((c) => c.id === body.contractId);
  if (!contract) {
    res.status(404).json({ error: 'Contrato no encontrado.' });
    return;
  }
  if (!assertBranchAccess(user, contract.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }

  const damages = body.damages || [];
  const damageFee = damages.reduce((s, d) => s + Number(d.estimatedCost || 0), 0);
  const lateFee = Math.max(0, Number(body.lateFee || 0));

  const record: DeliveryRecord = {
    id: `del-${Date.now().toString(36)}`,
    number: body.type === 'Entrega' ? nextDocNumber(db, 'delivery', 'ENT') : nextDocNumber(db, 'returnDoc', 'DEV'),
    type: body.type,
    contractId: contract.id,
    branchId: contract.branchId,
    date: body.date || todayPanamaISO(),
    responsibleName: body.responsibleName?.trim() || 'Representante Autorizado',
    responsibleDoc: body.responsibleDoc?.trim() || 'N/A',
    meterReading: Math.max(0, Number(body.meterReading || 0)),
    conditionSummary: body.conditionSummary?.trim() || 'Inspección completada sin observaciones.',
    lateFee,
    damageFee,
    damages,
    createdBy: user.id,
  };
  db.deliveries.unshift(record);

  if (body.type === 'Entrega') {
    if (contract.type === 'Reserva') {
      contract.type = 'Alquiler';
      for (const line of contract.items) {
        const eq = db.equipment.find((e) => e.id === line.equipmentId);
        if (eq) {
          eq.rentedQty += line.quantity;
          if (eq.trackingMode === 'individual') eq.status = 'Alquilado';
        }
      }
    }
    contract.status = 'Entregado';
  } else {
    contract.status = 'Devuelto';
    contract.actualReturnDate = record.date;

    for (const line of contract.items) {
      const eq = db.equipment.find((e) => e.id === line.equipmentId);
      if (!eq) continue;
      eq.rentedQty = Math.max(0, eq.rentedQty - line.quantity);
      const dmg = damages.find((d) => d.equipmentId === eq.id);
      if (dmg && dmg.kind === 'Pérdida') {
        if (eq.trackingMode === 'individual') eq.status = 'Perdido';
        else eq.totalQty = Math.max(0, eq.totalQty - line.quantity);
      } else if (dmg && body.sendDamagedToMaintenance) {
        eq.maintenanceQty += line.quantity;
        if (eq.trackingMode === 'individual') eq.status = 'En Mantenimiento';
      } else {
        eq.availableQty = Math.min(eq.totalQty, eq.availableQty + line.quantity);
        if (eq.trackingMode === 'individual') eq.status = 'Disponible';
      }
      if (record.meterReading > eq.hourMeterOrKm && eq.trackingMode === 'individual') {
        eq.hourMeterOrKm = record.meterReading;
      }
    }

    for (const dmg of damages) {
      const mnt: MaintenanceRecord = {
        id: `mnt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        code: nextDocNumber(db, 'maintenance', 'MNT'),
        equipmentId: dmg.equipmentId,
        branchId: contract.branchId,
        type: dmg.kind === 'Pérdida' ? 'Pérdida' : 'Daño de Cliente',
        contractId: contract.id,
        title: `${dmg.kind} reportado en ${contract.number}`,
        description: dmg.description,
        provider: 'Taller Interno MULTI RENT',
        partsCost: Number(dmg.estimatedCost || 0),
        laborCost: 0,
        totalCost: Number(dmg.estimatedCost || 0),
        startDate: record.date,
        status: dmg.kind === 'Pérdida' ? 'Completado' : 'Programado',
        createdBy: user.id,
      };
      db.maintenance.unshift(mnt);
    }

    if (lateFee + damageFee > 0) {
      const extraTotal = Number(((lateFee + damageFee) * (1 + db.company.itbmsRate / 100)).toFixed(2));
      const extraSub = Number((lateFee + damageFee).toFixed(2));
      const extraItbms = Number((extraTotal - extraSub).toFixed(2));
      const extraInvoice: Invoice = {
        id: `fac-${Date.now().toString(36)}`,
        number: nextDocNumber(db, 'invoice', 'FAC'),
        contractId: contract.id,
        branchId: contract.branchId,
        clientId: contract.clientId,
        issueDate: record.date,
        dueDate: record.date,
        items: [
          ...(lateFee > 0 ? [{ description: `Recargo por mora contrato ${contract.number}`, quantity: 1, unitPrice: lateFee, total: lateFee }] : []),
          ...(damageFee > 0 ? [{ description: `Cargos por daños/pérdidas (${record.number})`, quantity: 1, unitPrice: damageFee, total: damageFee }] : []),
        ],
        subtotal: extraSub,
        discountAmount: 0,
        itbmsAmount: extraItbms,
        total: extraTotal,
        paidAmount: 0,
        balance: extraTotal,
        status: 'Pendiente',
        notes: `Factura adicional generada en devolución ${record.number}`,
        createdBy: user.id,
      };
      db.invoices.unshift(extraInvoice);
    }
  }

  appendAudit(db, user, contract.branchId, body.type === 'Entrega' ? 'REGISTRAR_ENTREGA' : 'REGISTRAR_DEVOLUCION', 'Logística', record.id, `${record.number} para contrato ${contract.number}`);
  writeDb(db);
  res.json({ delivery: record, contract });
});

// Maintenance
app.post('/api/maintenance', requireAuth, requirePermission('maintenance.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<MaintenanceRecord>;
  if (!body.equipmentId || !body.title) {
    res.status(400).json({ error: 'Equipo y título de mantenimiento son requeridos.' });
    return;
  }
  const eq = db.equipment.find((e) => e.id === body.equipmentId);
  if (!eq) {
    res.status(404).json({ error: 'Equipo no encontrado.' });
    return;
  }
  if (!assertBranchAccess(user, eq.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const partsCost = Math.max(0, Number(body.partsCost || 0));
  const laborCost = Math.max(0, Number(body.laborCost || 0));
  const mnt: MaintenanceRecord = {
    id: `mnt-${Date.now().toString(36)}`,
    code: nextDocNumber(db, 'maintenance', 'MNT'),
    equipmentId: eq.id,
    branchId: eq.branchId,
    type: body.type || 'Preventivo',
    contractId: body.contractId,
    title: body.title.trim(),
    description: body.description?.trim() || '',
    provider: body.provider?.trim() || 'Taller Multi Rent',
    partsCost,
    laborCost,
    totalCost: Number((partsCost + laborCost).toFixed(2)),
    startDate: body.startDate || todayPanamaISO(),
    endDate: body.endDate,
    status: body.status || 'En Proceso',
    createdBy: user.id,
  };
  if (mnt.status !== 'Completado' && eq.trackingMode === 'individual' && eq.status === 'Disponible') {
    eq.status = 'En Mantenimiento';
    eq.availableQty = 0;
    eq.maintenanceQty = 1;
  }
  db.maintenance.unshift(mnt);
  appendAudit(db, user, eq.branchId, 'CREAR_MANTENIMIENTO', 'Mantenimiento', mnt.id, `${mnt.code}: ${mnt.title} (${eq.code})`);
  writeDb(db);
  res.json({ maintenance: mnt });
});

app.put('/api/maintenance/:id/complete', requireAuth, requirePermission('maintenance.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const mnt = db.maintenance.find((m) => m.id === req.params.id);
  if (!mnt) {
    res.status(404).json({ error: 'Orden de mantenimiento no encontrada.' });
    return;
  }
  if (!assertBranchAccess(user, mnt.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  mnt.status = 'Completado';
  mnt.endDate = todayPanamaISO();
  const eq = db.equipment.find((e) => e.id === mnt.equipmentId);
  if (eq) {
    if (eq.trackingMode === 'individual' && eq.status === 'En Mantenimiento') {
      eq.status = 'Disponible';
      eq.availableQty = 1;
      eq.maintenanceQty = 0;
    } else if (eq.trackingMode === 'quantity' && eq.maintenanceQty > 0) {
      eq.availableQty = Math.min(eq.totalQty, eq.availableQty + eq.maintenanceQty);
      eq.maintenanceQty = 0;
    }
  }
  appendAudit(db, user, mnt.branchId, 'COMPLETAR_MANTENIMIENTO', 'Mantenimiento', mnt.id, `${mnt.code} completado y equipo habilitado.`);
  writeDb(db);
  res.json({ maintenance: mnt });
});

// Invoices, Payments & Deposits
app.post('/api/invoices', requireAuth, requirePermission('billing.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<Invoice>;
  if (!body.clientId || !body.branchId || !body.items || body.items.length === 0) {
    res.status(400).json({ error: 'Cliente, sucursal y líneas de factura son requeridas.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const subtotal = body.items.reduce((s, i) => s + Number(i.total || 0), 0);
  const discountAmount = Math.max(0, Number(body.discountAmount || 0));
  const taxable = Math.max(0, subtotal - discountAmount);
  const itbmsAmount = Number(((taxable * db.company.itbmsRate) / 100).toFixed(2));
  const total = Number((taxable + itbmsAmount).toFixed(2));

  const invoice: Invoice = {
    id: `fac-${Date.now().toString(36)}`,
    number: nextDocNumber(db, 'invoice', 'FAC'),
    contractId: body.contractId,
    branchId: body.branchId,
    clientId: body.clientId,
    issueDate: body.issueDate || todayPanamaISO(),
    dueDate: body.dueDate || todayPanamaISO(),
    items: body.items,
    subtotal,
    discountAmount,
    itbmsAmount,
    total,
    paidAmount: 0,
    balance: total,
    status: 'Pendiente',
    notes: body.notes?.trim() || '',
    createdBy: user.id,
  };
  db.invoices.unshift(invoice);
  appendAudit(db, user, invoice.branchId, 'EMITIR_FACTURA', 'Facturación', invoice.id, `Factura ${invoice.number} emitida por B/. ${invoice.total.toFixed(2)}`);
  writeDb(db);
  res.json({ invoice });
});

app.post('/api/payments', requireAuth, requirePermission('payments.record'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<PaymentReceipt>;
  if (!body.clientId || !body.branchId || !body.amount || Number(body.amount) <= 0) {
    res.status(400).json({ error: 'Cliente, sucursal y monto positivo son requeridos.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }

  const movementType = body.movementType || 'Pago Factura';
  if ((movementType === 'Devolución Depósito' || movementType === 'Retención Depósito') && !hasPermission(user, 'deposits.approve')) {
    res.status(403).json({ error: 'Aprobar devoluciones o retenciones de garantía requiere permiso de Gerencia o Administrador.' });
    return;
  }

  const amount = Number(Number(body.amount).toFixed(2));
  const receipt: PaymentReceipt = {
    id: `rec-${Date.now().toString(36)}`,
    number: nextDocNumber(db, 'receipt', 'REC'),
    invoiceId: body.invoiceId,
    contractId: body.contractId,
    branchId: body.branchId,
    clientId: body.clientId,
    date: body.date || todayPanamaISO(),
    amount,
    method: body.method || 'ACH / Transferencia',
    reference: body.reference?.trim() || 'S/R',
    concept: body.concept?.trim() || movementType,
    movementType,
    createdBy: user.id,
  };
  db.payments.unshift(receipt);

  if (receipt.invoiceId && movementType === 'Pago Factura') {
    const inv = db.invoices.find((i) => i.id === receipt.invoiceId);
    if (inv) {
      inv.paidAmount = Number((inv.paidAmount + amount).toFixed(2));
      inv.balance = Math.max(0, Number((inv.total - inv.paidAmount).toFixed(2)));
      inv.status = inv.balance === 0 ? 'Pagada' : 'Parcial';
    }
  }

  if (receipt.contractId) {
    const con = db.contracts.find((c) => c.id === receipt.contractId);
    if (con) {
      if (movementType === 'Depósito Garantía') {
        con.depositCollected = Number((con.depositCollected + amount).toFixed(2));
        con.depositStatus = 'Retenido';
      } else if (movementType === 'Devolución Depósito') {
        con.depositReturned = Number((con.depositReturned + amount).toFixed(2));
        con.depositApprovedBy = user.name;
        con.depositStatus = con.depositReturned >= con.depositCollected ? 'Devuelto Total' : 'Devuelto Parcial';
        if (con.status === 'Devuelto') con.status = 'Cerrado';
      } else if (movementType === 'Retención Depósito') {
        con.depositRetained = Number((con.depositRetained + amount).toFixed(2));
        con.depositApprovedBy = user.name;
        con.depositStatus = 'Aplicado a Daños';
      }
    }
  }

  appendAudit(db, user, receipt.branchId, 'REGISTRAR_PAGO', 'Finanzas', receipt.id, `${receipt.number} (${receipt.movementType}) por B/. ${receipt.amount.toFixed(2)}`);
  writeDb(db);
  res.json({ payment: receipt });
});

// Expenses & Purchases
app.post('/api/expenses', requireAuth, requirePermission('expenses.manage'), (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const body = req.body as Partial<ExpenseRecord>;
  if (!body.branchId || !body.description || !body.amount) {
    res.status(400).json({ error: 'Sucursal, descripción y monto son requeridos.' });
    return;
  }
  if (!assertBranchAccess(user, body.branchId)) {
    res.status(403).json({ error: 'Sucursal no autorizada.' });
    return;
  }
  const amount = Math.max(0, Number(body.amount));
  const itbms = Math.max(0, Number(body.itbms || 0));
  const expense: ExpenseRecord = {
    id: `exp-${Date.now().toString(36)}`,
    code: nextDocNumber(db, 'expense', 'GAS'),
    branchId: body.branchId,
    category: body.category || 'Otros',
    supplier: body.supplier?.trim() || 'Proveedor Varios',
    supplierRuc: body.supplierRuc?.trim() || '',
    invoiceRef: body.invoiceRef?.trim() || '',
    description: body.description.trim(),
    amount,
    itbms,
    total: Number((amount + itbms).toFixed(2)),
    date: body.date || todayPanamaISO(),
    equipmentId: body.equipmentId || undefined,
    createdBy: user.id,
  };
  db.expenses.unshift(expense);
  appendAudit(db, user, expense.branchId, 'REGISTRAR_GASTO', 'Gastos', expense.id, `${expense.code} (${expense.category}) por B/. ${expense.total.toFixed(2)}`);
  writeDb(db);
  res.json({ expense });
});

// WhatsApp Business Dispatch & History
app.post('/api/whatsapp/send', requireAuth, requirePermission('whatsapp.send'), async (req: AuthRequest, res) => {
  const db = readDb();
  const user = req.currentUser!;
  const { clientId, phone, documentType, documentNumber, message } = req.body as {
    clientId?: string;
    phone?: string;
    documentType?: string;
    documentNumber?: string;
    message?: string;
  };
  if (!phone || !message) {
    res.status(400).json({ error: 'Teléfono y mensaje son requeridos.' });
    return;
  }
  const cleanPhone = phone.replace(/[^\d]/g, '');
  const client = db.clients.find((c) => c.id === clientId);

  const apiToken = process.env.WHATSAPP_API_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  let mode: 'cloud_api' | 'wa_me' = 'wa_me';
  let status: 'Enviado' | 'Preparado' | 'Error' = 'Preparado';

  if (apiToken && phoneNumberId) {
    mode = 'cloud_api';
    try {
      const waResp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: message },
        }),
      });
      status = waResp.ok ? 'Enviado' : 'Error';
    } catch {
      status = 'Error';
    }
  } else {
    status = 'Enviado';
  }

  const log = {
    id: `wa-${Date.now().toString(36)}`,
    clientId: client?.id || '',
    clientName: client?.name || cleanPhone,
    phone: cleanPhone,
    documentType: documentType || 'Documento',
    documentNumber: documentNumber || 'MR',
    message,
    mode,
    status,
    sentBy: user.name,
    sentAt: new Date().toISOString(),
  };
  db.whatsappLogs.unshift(log);
  appendAudit(db, user, client?.branchId || 'branch-pty', 'ENVIAR_WHATSAPP', 'WhatsApp', log.id, `Envío WhatsApp (${log.documentType} ${log.documentNumber}) a ${log.phone}`);
  writeDb(db);

  res.json({
    log,
    waUrl: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`,
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MULTI RENT ERP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
