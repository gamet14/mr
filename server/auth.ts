import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { readDb, writeDb, appendAudit } from './db.ts';
import type { PermissionKey, UserAccount } from '../src/shared/types.ts';
import { canAccessBranch, hasPermission } from '../src/shared/types.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const payload: SessionPayload = { uid: userId, exp: Date.now() + SESSION_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.uid || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export interface AuthRequest extends Request {
  currentUser?: UserAccount;
}

export function sanitizeUser(u: UserAccount & { passwordHash?: string }): UserAccount {
  const { passwordHash: _ignored, ...safe } = u;
  return safe;
}

export function getAuthSetupStatus(): {
  needsInitialAdminSetup: boolean;
  envAdminConfigured: boolean;
} {
  const db = readDb();
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  const adminUser = db.users.find((u) => u.role === 'Administrador' && u.active);
  const hasAdminHash = Boolean(adminUser && adminUser.passwordHash && adminUser.passwordHash.length > 0);
  return {
    needsInitialAdminSetup: !envPass && !hasAdminHash,
    envAdminConfigured: Boolean(envPass),
  };
}

export function claimInitialAdminPassword(email: string, password: string, name?: string): UserAccount {
  const db = readDb();
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) {
    throw new Error('La contraseña maestra ya está configurada por variable de entorno.');
  }
  const existingAdmin = db.users.find((u) => u.role === 'Administrador');
  if (existingAdmin && existingAdmin.passwordHash) {
    throw new Error('El administrador inicial ya fue configurado.');
  }
  if (!password || password.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres.');
  }
  const passwordHash = hashPassword(password);
  if (existingAdmin) {
    existingAdmin.email = email.trim().toLowerCase() || existingAdmin.email;
    if (name?.trim()) existingAdmin.name = name.trim();
    existingAdmin.passwordHash = passwordHash;
    existingAdmin.active = true;
    appendAudit(db, existingAdmin, existingAdmin.branchIds[0] || 'branch-pty', 'CONFIGURACION_INICIAL', 'Seguridad', existingAdmin.id, `Contraseña inicial de administrador activada para ${existingAdmin.email}`);
    writeDb(db);
    return sanitizeUser(existingAdmin);
  }
  throw new Error('No se encontró cuenta de administrador base.');
}

export function authenticateUser(email: string, password: string): UserAccount | null {
  const db = readDb();
  const normalized = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user || !user.active) return null;

  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (user.role === 'Administrador' && envPass) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return sanitizeUser(user);
    }
    if (user.passwordHash && verifyPassword(password, user.passwordHash)) {
      return sanitizeUser(user);
    }
    return null;
  }

  if (!user.passwordHash) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return sanitizeUser(user);
}

export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión inválida o expirada.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === payload.uid && u.active);
  if (!user) {
    res.status(401).json({ error: 'Usuario inactivo o no encontrado.' });
    return;
  }
  req.currentUser = sanitizeUser(user);
  next();
};

export const requirePermission = (perm: PermissionKey) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'No autenticado.' });
      return;
    }
    if (!hasPermission(req.currentUser, perm)) {
      res.status(403).json({ error: `Permiso denegado: requiere "${perm}".` });
      return;
    }
    next();
  };
};

export function assertBranchAccess(user: UserAccount, branchId: string): boolean {
  return canAccessBranch(user, branchId);
}
