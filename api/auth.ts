import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface StoredLocalUser {
  id: string;
  username: string;
  passwordHash: string;
  salt: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF';
  active: boolean;
  createdAt: string;
  lastLoginAt: string;
}

const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const STORE_PATH = path.resolve('/tmp', 'gudanglaju-local-users.json');

let memoryUsers: StoredLocalUser[] = [];
const revokedTokenIds = new Set<string>();

function loadUsersStore(): StoredLocalUser[] {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryUsers = parsed;
      }
    }
  } catch {
    // Fallback cleanly to in-memory store
  }
  return memoryUsers;
}

function saveUsersStore(users: StoredLocalUser[]): void {
  memoryUsers = users;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(users, null, 2), 'utf8');
  } catch {
    // Ignore read-only filesystem errors (e.g. restricted serverless)
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeCompareString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface SessionPayload {
  jti: string;
  uid: string;
  username: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF';
  exp: number;
}

function signSessionToken(user: {
  id: string;
  username: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF';
}): string {
  const payload: SessionPayload = {
    jti: crypto.randomBytes(12).toString('hex'),
    uid: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeCompareString(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: any, body?: Record<string, unknown>): string {
  const authHeader =
    typeof req.headers?.authorization === 'string'
      ? req.headers.authorization
      : '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (body && typeof body.authToken === 'string') {
    return body.authToken.trim();
  }
  return '';
}

function toPublicUser(u: StoredLocalUser) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  let body: Record<string, unknown> = {};
  if (req.method === 'POST') {
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body || '{}');
      } catch {
        return res.status(400).json({ ok: false, error: 'Payload JSON tidak valid.' });
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }
  }

  const action =
    req.method === 'GET'
      ? typeof req.query?.action === 'string'
        ? req.query.action
        : 'status'
      : typeof body.action === 'string'
      ? body.action
      : '';

  const users = loadUsersStore();
  const envAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const envAdminUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const hasAnyUsers = users.length > 0 || Boolean(envAdminPassword);

  const token = extractBearerToken(req, body);
  const session = verifySessionToken(token);

  if (action === 'status' || action === 'authStatus') {
    return res.status(200).json({
      ok: true,
      hasUsers: hasAnyUsers,
      authenticated: Boolean(session),
      user: session
        ? {
            id: session.uid,
            username: session.username,
            fullName: session.fullName,
            role: session.role,
          }
        : null,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Metode tidak diizinkan.' });
  }

  if (action === 'setupFirstAdmin') {
    if (hasAnyUsers) {
      return res.status(403).json({
        ok: false,
        error: 'Akun admin awal sudah dibuat. Silakan login dengan username dan password.',
      });
    }
    const username = String(body.username || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const password = String(body.password || '');

    if (!username || username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      return res.status(400).json({
        ok: false,
        error: 'Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
      });
    }
    if (!fullName) {
      return res.status(400).json({ ok: false, error: 'Nama lengkap PIC wajib diisi.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ ok: false, error: 'Password minimal 6 karakter.' });
    }

    const now = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const newUser: StoredLocalUser = {
      id: `usr-${Date.now()}`,
      username,
      passwordHash: hashPassword(password, salt),
      salt,
      fullName,
      role: 'ADMIN',
      active: true,
      createdAt: now,
      lastLoginAt: now,
    };
    saveUsersStore([newUser]);

    const issued = signSessionToken(newUser);
    return res.status(200).json({
      ok: true,
      token: issued,
      user: {
        id: newUser.id,
        username: newUser.username,
        fullName: newUser.fullName,
        role: newUser.role,
      },
    });
  }

  if (action === 'login') {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'Username dan password wajib diisi.' });
    }

    // Environment-configured admin overrides fallback
    if (envAdminPassword && username === envAdminUsername) {
      if (safeCompareString(password, envAdminPassword)) {
        const envUser = {
          id: 'usr-env-admin',
          username: envAdminUsername,
          fullName: 'Admin Gudang',
          role: 'ADMIN' as const,
        };
        const issued = signSessionToken(envUser);
        return res.status(200).json({ ok: true, token: issued, user: envUser });
      }
      return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    }

    const matched = users.find((u) => u.username.toLowerCase() === username);
    if (!matched || !verifyPassword(password, matched.salt, matched.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    }
    if (!matched.active) {
      return res.status(403).json({ ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin.' });
    }

    const now = new Date().toISOString();
    const updatedUsers = users.map((u) =>
      u.id === matched.id ? { ...u, lastLoginAt: now } : u
    );
    saveUsersStore(updatedUsers);

    const issued = signSessionToken(matched);
    return res.status(200).json({
      ok: true,
      token: issued,
      user: {
        id: matched.id,
        username: matched.username,
        fullName: matched.fullName,
        role: matched.role,
      },
    });
  }

  if (action === 'logout') {
    if (session) {
      revokedTokenIds.add(session.jti);
    }
    return res.status(200).json({ ok: true });
  }

  // Protected user management endpoints (ADMIN only)
  if (!session) {
    return res.status(401).json({
      ok: false,
      authRequired: true,
      error: 'Sesi login tidak valid atau telah berakhir.',
    });
  }
  if (session.role !== 'ADMIN') {
    return res.status(403).json({
      ok: false,
      error: 'Hanya akun Admin yang dapat mengelola daftar pengguna.',
    });
  }

  if (action === 'listUsers') {
    return res.status(200).json({
      ok: true,
      users: users.map(toPublicUser),
    });
  }

  if (action === 'upsertUser') {
    const u = (body.user || {}) as Record<string, unknown>;
    const id = typeof u.id === 'string' ? u.id.trim() : '';
    const username = String(u.username || '').trim().toLowerCase();
    const fullName = String(u.fullName || '').trim();
    const password = typeof u.password === 'string' ? u.password : '';
    const role: 'ADMIN' | 'STAFF' = u.role === 'ADMIN' ? 'ADMIN' : 'STAFF';
    const active = u.active !== false && u.active !== 'FALSE';

    if (!username || username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      return res.status(400).json({
        ok: false,
        error: 'Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
      });
    }
    if (!fullName) {
      return res.status(400).json({ ok: false, error: 'Nama lengkap wajib diisi.' });
    }

    const now = new Date().toISOString();
    if (id) {
      const idx = users.findIndex((x) => x.id === id);
      if (idx < 0) {
        return res.status(404).json({ ok: false, error: 'Pengguna tidak ditemukan.' });
      }
      if (
        users.some(
          (x) => x.id !== id && x.username.toLowerCase() === username
        )
      ) {
        return res.status(400).json({ ok: false, error: 'Username sudah dipakai pengguna lain.' });
      }
      if (id === session.uid && (!active || role !== 'ADMIN')) {
        return res.status(400).json({
          ok: false,
          error: 'Anda tidak dapat menonaktifkan atau menurunkan role akun sendiri.',
        });
      }
      if (password && password.length < 6) {
        return res.status(400).json({ ok: false, error: 'Password baru minimal 6 karakter.' });
      }

      const prev = users[idx];
      const nextSalt = password ? crypto.randomBytes(16).toString('hex') : prev.salt;
      const nextHash = password ? hashPassword(password, nextSalt) : prev.passwordHash;
      const updated = users.map((x) =>
        x.id === id
          ? {
              ...x,
              username,
              fullName,
              role,
              active,
              salt: nextSalt,
              passwordHash: nextHash,
            }
          : x
      );
      saveUsersStore(updated);
      return res.status(200).json({ ok: true, id });
    }

    if (password.length < 6) {
      return res.status(400).json({ ok: false, error: 'Password akun baru minimal 6 karakter.' });
    }
    if (users.some((x) => x.username.toLowerCase() === username)) {
      return res.status(400).json({ ok: false, error: `Username "${username}" sudah terdaftar.` });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const created: StoredLocalUser = {
      id: `usr-${Date.now()}`,
      username,
      passwordHash: hashPassword(password, salt),
      salt,
      fullName,
      role,
      active,
      createdAt: now,
      lastLoginAt: '',
    };
    saveUsersStore([...users, created]);
    return res.status(200).json({ ok: true, id: created.id });
  }

  if (action === 'deleteUser') {
    const id = String(body.id || '').trim();
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID pengguna tidak valid.' });
    }
    if (id === session.uid) {
      return res.status(400).json({
        ok: false,
        error: 'Anda tidak dapat menghapus akun yang sedang login.',
      });
    }
    const target = users.find((x) => x.id === id);
    if (!target) {
      return res.status(404).json({ ok: false, error: 'Pengguna tidak ditemukan.' });
    }
    if (
      target.role === 'ADMIN' &&
      users.filter((x) => x.role === 'ADMIN' && x.active && x.id !== id).length === 0
    ) {
      return res.status(400).json({
        ok: false,
        error: 'Minimal harus ada satu akun Admin yang aktif.',
      });
    }
    saveUsersStore(users.filter((x) => x.id !== id));
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ ok: false, error: `Action tidak dikenali: ${action}` });
}
