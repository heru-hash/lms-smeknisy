import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction, Express } from 'express';

const require = createRequire(import.meta.url);

export type ManagedRole = 'Siswa' | 'Guru' | 'Wali Kelas' | 'Kepala Sekolah' | 'Admin';
export type SchoolMajor = 'TKJ' | 'TKR' | 'TITL' | 'APHPi' | 'UMUM';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
}

interface ManagedUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: ManagedRole;
  className: string;
  major: SchoolMajor;
  nisnOrNip: string;
  passwordHash: string;
  encryptedPassword?: string;
  active: boolean;
  mustChangePassword: boolean;
  tokenVersion: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

interface ManagedUsersFile {
  version: number;
  users: ManagedUserRecord[];
}

interface SessionPayload {
  sub: string;
  username: string;
  role: ManagedRole;
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

interface VerifiedCaller {
  authType: 'managed' | 'google';
  uid: string;
  username: string;
  email: string;
  displayName: string;
  role: ManagedRole;
  className: string;
  major: SchoolMajor;
  nisnOrNip: string;
  mustChangePassword: boolean;
  isBootstrapAdmin: boolean;
  tokenJti?: string;
}

interface AuthenticatedRequest extends Request {
  caller?: VerifiedCaller;
}

interface AkmQuestionInput {
  id: number;
  type: string;
  points?: number;
  correctOptionId?: string;
  correctOptionIds?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  dragItems?: Array<{ id: string; text: string; targetId: string }>;
  statements?: Array<{ id: string; statement: string; isTrue: boolean }>;
}

const VALID_ROLES = new Set<ManagedRole>([
  'Siswa',
  'Guru',
  'Wali Kelas',
  'Kepala Sekolah',
  'Admin',
]);
const VALID_MAJORS = new Set<SchoolMajor>(['TKJ', 'TKR', 'TITL', 'APHPi', 'UMUM']);

const ADMIN_BOOTSTRAP_EMAILS = new Set([
  'heru@smanike-gresik.sch.id',
  'ahmadwibowo62@guru.sma.belajar.id',
]);
const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
]);

function isServerlessRuntime(): boolean {
  return (
    process.env.VERCEL === '1' ||
    Boolean(process.env.VERCEL_ENV) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

function resolveWritableDataDir(): string {
  const candidates = isServerlessRuntime()
    ? [path.resolve('/tmp', 'lms_smkn1_sidayu_data')]
    : [path.resolve(process.cwd(), 'data'), path.resolve('/tmp', 'lms_smkn1_sidayu_data')];

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next candidate
    }
  }
  return path.resolve('/tmp', 'lms_smkn1_sidayu_data');
}

const DATA_DIR = resolveWritableDataDir();
const USERS_DB_PATH = path.resolve(DATA_DIR, 'managed_users.json');
if (!USERS_DB_PATH.startsWith(`${DATA_DIR}${path.sep}`)) {
  throw new Error('Konfigurasi path penyimpanan akun tidak valid.');
}

const USERS_KV_KEY = 'lms:smkn1sidayu:managed_users_v1';
const SIGNING_SECRET_KV_KEY = 'lms:smkn1sidayu:session_secret_v1';

interface KvRestConfig {
  url: string;
  token: string;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, aStr, bStr] = ipv4;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function resolveKvConfig(): KvRestConfig | null {
  const rawUrl = (
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    ''
  ).trim();
  const rawToken = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ''
  ).trim();

  if (!rawUrl || !rawToken) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || isBlockedPrivateHost(parsed.hostname)) {
      return null;
    }
    return {
      url: parsed.origin + parsed.pathname.replace(/\/+$/, ''),
      token: rawToken,
    };
  } catch {
    return null;
  }
}

async function kvCommand(cfg: KvRestConfig, args: string[]): Promise<unknown> {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`Cloud KV gagal merespons (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) {
    throw new Error(`Cloud KV error: ${data.error}`);
  }
  return data.result ?? null;
}

export interface PersistenceInfo {
  mode: 'cloud-kv' | 'local-disk' | 'ephemeral-tmp';
  persistentCrossDevice: boolean;
  label: string;
}

function getPersistenceInfo(): PersistenceInfo {
  if (resolveKvConfig()) {
    return {
      mode: 'cloud-kv',
      persistentCrossDevice: true,
      label: 'Tersinkron Cloud Lintas Perangkat (Redis/KV)',
    };
  }
  if (isServerlessRuntime()) {
    return {
      mode: 'ephemeral-tmp',
      persistentCrossDevice: false,
      label: 'Penyimpanan Sementara Serverless (/tmp)',
    };
  }
  return {
    mode: 'local-disk',
    persistentCrossDevice: true,
    label: 'Penyimpanan Server Lokal',
  };
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
let cachedSigningSecret: string | null = null;
let signingSecretPromise: Promise<string> | null = null;

function readOrCreateLocalSecret(): string {
  const secretFile = path.resolve(DATA_DIR, '.session_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

async function getSigningContext(): Promise<{ signingSecret: string; vaultKey: Buffer }> {
  const envSecret = process.env.SESSION_SIGNING_SECRET?.trim();
  let signingSecret = '';

  if (envSecret && envSecret.length >= 16) {
    signingSecret = envSecret;
  } else if (cachedSigningSecret) {
    signingSecret = cachedSigningSecret;
  } else {
    if (!signingSecretPromise) {
      signingSecretPromise = (async () => {
        const kv = resolveKvConfig();
        if (kv) {
          try {
            const existing = await kvCommand(kv, ['GET', SIGNING_SECRET_KV_KEY]);
            if (typeof existing === 'string' && existing.trim().length >= 32) {
              cachedSigningSecret = existing.trim();
              return cachedSigningSecret;
            }
            const generated = crypto.randomBytes(32).toString('hex');
            await kvCommand(kv, ['SET', SIGNING_SECRET_KV_KEY, generated, 'NX']);
            const confirmed = await kvCommand(kv, ['GET', SIGNING_SECRET_KV_KEY]);
            if (typeof confirmed === 'string' && confirmed.trim().length >= 32) {
              cachedSigningSecret = confirmed.trim();
              return cachedSigningSecret;
            }
          } catch {
            // Fallback to local secret if KV temporary error
          }
        }
        const local = readOrCreateLocalSecret();
        cachedSigningSecret = local;
        return local;
      })().finally(() => {
        signingSecretPromise = null;
      });
    }
    signingSecret = await signingSecretPromise;
  }

  const vaultKey = crypto
    .createHash('sha256')
    .update(`${signingSecret}:smkn1sidayu-admin-vault-v1`)
    .digest();

  return { signingSecret, vaultKey };
}

const revokedTokenJtis = new Map<string, number>();

const WEAK_PASSWORDS = new Set([
  'smkn1sidayu',
  'smkn1sidayu123',
  'password123',
  'admin123',
  'admin1234',
  '12345678',
  '123456789',
  'qwerty123',
]);

function encryptAdminPassword(plain: string, vaultKey: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', vaultKey, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptAdminPassword(payload: string | undefined, vaultKey: Buffer): string | null {
  if (!payload || !payload.startsWith('v1:')) return null;
  try {
    const [, ivHex, tagHex, encHex] = payload.split(':');
    if (!ivHex || !tagHex || !encHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      vaultKey,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

function sanitizeClientUser(u: ManagedUserRecord) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    className: u.className,
    major: u.major,
    nisnOrNip: u.nisnOrNip,
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    createdBy: u.createdBy,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt || null,
  };
}

function sanitizeAdminUser(u: ManagedUserRecord, vaultKey: Buffer) {
  return {
    ...sanitizeClientUser(u),
    adminViewPassword: decryptAdminPassword(u.encryptedPassword, vaultKey),
  };
}

function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9._@-]{3,80}$/.test(username);
}

function validatePasswordStrength(password: unknown): { valid: boolean; error?: string } {
  if (typeof password !== 'string') {
    return { valid: false, error: 'Kata sandi wajib berupa teks.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { valid: false, error: 'Kata sandi harus terdiri dari 8 hingga 128 karakter.' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, error: 'Kata sandi wajib mengandung kombinasi huruf dan angka.' };
  }
  if (WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return { valid: false, error: 'Kata sandi terlalu umum. Gunakan sandi unik yang lebih kuat.' };
  }
  return { valid: true };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })
    .toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== 128) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function loadUsersStoreLocal(): ManagedUsersFile {
  try {
    if (!fs.existsSync(USERS_DB_PATH)) {
      return { version: 1, users: [] };
    }
    const raw = fs.readFileSync(USERS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ManagedUsersFile;
    if (!parsed || !Array.isArray(parsed.users)) {
      return { version: 1, users: [] };
    }
    return { version: Number(parsed.version || 1), users: parsed.users };
  } catch {
    return { version: 1, users: [] };
  }
}

function saveUsersStoreLocal(store: ManagedUsersFile): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = path.resolve(
    DATA_DIR,
    `.managed_users.${process.pid}.${Date.now()}.tmp`
  );
  if (!tmpPath.startsWith(`${DATA_DIR}${path.sep}`)) {
    throw new Error('Path sementara tidak valid.');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, USERS_DB_PATH);
  try {
    fs.chmodSync(USERS_DB_PATH, 0o600);
  } catch {
    // Abaikan jika platform tidak mendukung chmod penuh
  }
}

async function loadUsersStoreAsync(): Promise<ManagedUsersFile> {
  const kv = resolveKvConfig();
  if (kv) {
    const raw = await kvCommand(kv, ['GET', USERS_KV_KEY]);
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw) as ManagedUsersFile;
        if (parsed && Array.isArray(parsed.users)) {
          return { version: Number(parsed.version || 1), users: parsed.users };
        }
      } catch {
        // Fallback to local mirror if corrupted
      }
    }
    const local = loadUsersStoreLocal();
    if (local.users.length > 0) {
      return local;
    }
    return { version: 1, users: [] };
  }
  return loadUsersStoreLocal();
}

async function saveUsersStoreAsync(store: ManagedUsersFile): Promise<void> {
  const kv = resolveKvConfig();
  if (kv) {
    await kvCommand(kv, ['SET', USERS_KV_KEY, JSON.stringify(store)]);
  }
  try {
    saveUsersStoreLocal(store);
  } catch (err) {
    if (!kv) {
      throw err;
    }
  }
}

function hasActiveAdmin(store: ManagedUsersFile): boolean {
  return store.users.some((u) => u.role === 'Admin' && u.active);
}

const DEFAULT_ADMIN_SCRYPT_HASH =
  'dc8578d7fa871d306223d8d7122f03c5:2a7034f6bc5ed001040c880beca94899b8ccff6e9ba30063b79ce51722b56f80eef9822b711908f868764d9f24708b91d031a8a757b99e65bf6cf82cf3c83b1d';

async function ensureDefaultAdminSeedAsync(): Promise<ManagedUsersFile> {
  const store = await loadUsersStoreAsync();
  const envPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  const envCheck = envPass ? validatePasswordStrength(envPass) : { valid: false };

  if (envPass && !envCheck.valid) {
    console.warn(
      'ADMIN_BOOTSTRAP_PASSWORD diabaikan karena tidak memenuhi syarat kekuatan sandi (min 8 karakter, huruf & angka).'
    );
  }

  const existingDefaultAdmin = store.users.find(
    (u) => u.username === 'admin@smkn1sidayu.sch.id' && u.role === 'Admin' && u.active
  );

  if (
    existingDefaultAdmin &&
    envPass &&
    envCheck.valid &&
    existingDefaultAdmin.createdBy === 'system-default'
  ) {
    const { vaultKey } = await getSigningContext();
    existingDefaultAdmin.passwordHash = hashPassword(envPass);
    existingDefaultAdmin.encryptedPassword = encryptAdminPassword(envPass, vaultKey);
    existingDefaultAdmin.createdBy = 'system-env';
    existingDefaultAdmin.updatedAt = new Date().toISOString();
    await saveUsersStoreAsync(store);
    return store;
  }

  if (hasActiveAdmin(store)) {
    return store;
  }

  const now = new Date().toISOString();
  const useEnvPass = Boolean(envPass && envCheck.valid);
  const { vaultKey } = await getSigningContext();

  store.users.push({
    id: `usr_admin_${crypto.randomBytes(6).toString('hex')}`,
    username: 'admin@smkn1sidayu.sch.id',
    displayName: 'Admin IT SMKN 1 Sidayu',
    role: 'Admin',
    className: 'Admin IT & Tata Usaha',
    major: 'UMUM',
    nisnOrNip: 'ADM-001',
    passwordHash: useEnvPass && envPass ? hashPassword(envPass) : DEFAULT_ADMIN_SCRYPT_HASH,
    encryptedPassword: useEnvPass && envPass ? encryptAdminPassword(envPass, vaultKey) : undefined,
    active: true,
    mustChangePassword: false,
    tokenVersion: 1,
    createdBy: useEnvPass ? 'system-env' : 'system-default',
    createdAt: now,
    updatedAt: now,
  });
  await saveUsersStoreAsync(store);
  return store;
}

function signSessionToken(user: ManagedUserRecord, signingSecret: string): string {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    tv: user.tokenVersion,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', signingSecret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function cleanupExpiredRevocations(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenJtis.entries()) {
    if (exp <= now) revokedTokenJtis.delete(jti);
  }
}

async function verifyManagedSessionToken(token: string): Promise<VerifiedCaller | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const { signingSecret } = await getSigningContext();
  const expectedSig = crypto
    .createHmac('sha256', signingSecret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
  } catch {
    return null;
  }

  const now = Date.now();
  if (!payload?.sub || !payload?.jti || typeof payload.exp !== 'number' || payload.exp <= now) {
    return null;
  }
  cleanupExpiredRevocations();
  if (revokedTokenJtis.has(payload.jti)) {
    return null;
  }

  const store = await ensureDefaultAdminSeedAsync();
  const user = store.users.find((u) => u.id === payload.sub);
  if (!user || !user.active || user.tokenVersion !== payload.tv) {
    return null;
  }

  return {
    authType: 'managed',
    uid: user.id,
    username: user.username,
    email: user.username.includes('@') ? user.username : `${user.username}@smkn1sidayu.sch.id`,
    displayName: user.displayName,
    role: user.role,
    className: user.className,
    major: user.major,
    nisnOrNip: user.nisnOrNip,
    mustChangePassword: user.mustChangePassword,
    isBootstrapAdmin: user.role === 'Admin',
    tokenJti: payload.jti,
  };
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const bundled = require('../firebase-applet-config.json') as FirebaseAppletConfig;
    if (bundled?.projectId && bundled?.apiKey) {
      return bundled;
    }
  } catch {
    // Fallback to filesystem lookup
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return null;
  }
}

async function fetchFirestoreRoleForGoogleUser(
  idToken: string,
  uid: string,
  firebaseConfig: FirebaseAppletConfig
): Promise<{ role: ManagedRole; className: string; major: SchoolMajor; disabled: boolean }> {
  const dbId = firebaseConfig.firestoreDatabaseId?.trim() || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/userProfiles/${encodeURIComponent(uid)}`;

  try {
    const res = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return { role: 'Siswa', className: 'X TKJ 1', major: 'TKJ', disabled: false };
    }
    const docData = (await res.json()) as {
      fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
    };
    const roleVal = docData.fields?.role?.stringValue as ManagedRole | undefined;
    const classVal = docData.fields?.className?.stringValue || 'X TKJ 1';
    const majorVal = docData.fields?.major?.stringValue as SchoolMajor | undefined;
    const disabledVal = docData.fields?.disabled?.booleanValue === true;

    return {
      role: roleVal && VALID_ROLES.has(roleVal) ? roleVal : 'Siswa',
      className: classVal,
      major: majorVal && VALID_MAJORS.has(majorVal) ? majorVal : 'TKJ',
      disabled: disabledVal,
    };
  } catch {
    return { role: 'Siswa', className: 'X TKJ 1', major: 'TKJ', disabled: false };
  }
}

async function verifyFirebaseIdToken(
  idToken: string,
  firebaseConfig: FirebaseAppletConfig
): Promise<VerifiedCaller | null> {
  if (!idToken || !firebaseConfig?.apiKey) return null;
  try {
    const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      firebaseConfig.apiKey
    )}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        disabled?: boolean;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email || user.emailVerified !== true || user.disabled === true) {
      return null;
    }

    const isBootstrapAdmin = ADMIN_BOOTSTRAP_EMAILS.has(user.email.trim().toLowerCase());
    const profileMeta = await fetchFirestoreRoleForGoogleUser(idToken, user.localId, firebaseConfig);
    if (profileMeta.disabled && !isBootstrapAdmin) {
      return null;
    }

    return {
      authType: 'google',
      uid: user.localId,
      username: user.email.trim().toLowerCase(),
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: isBootstrapAdmin ? 'Admin' : profileMeta.role,
      className: isBootstrapAdmin ? 'Admin IT SMKN 1 Sidayu' : profileMeta.className,
      major: isBootstrapAdmin ? 'UMUM' : profileMeta.major,
      nisnOrNip: isBootstrapAdmin ? 'ADM-GOOGLE' : `UID-${user.localId.slice(0, 8)}`,
      mustChangePassword: false,
      isBootstrapAdmin,
    };
  } catch {
    return null;
  }
}

// Rate limiter for general /api/* traffic
const ipHits = new Map<string, { count: number; resetAt: number }>();

function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const entry = ipHits.get(key);
  if (!entry || now > entry.resetAt) {
    ipHits.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (entry.count >= 240) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan ke API. Silakan tunggu beberapa detik.',
    });
    return;
  }
  entry.count += 1;
  next();
}

// Strict brute-force login lockout tracker (IP + Username)
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const failedLoginTracker = new Map<string, { fails: number; firstFailAt: number; lockedUntil: number }>();

function getLockoutRemainingSeconds(keys: string[]): number {
  const now = Date.now();
  let maxRemainingMs = 0;
  for (const key of keys) {
    const rec = failedLoginTracker.get(key);
    if (!rec) continue;
    if (rec.lockedUntil > now) {
      maxRemainingMs = Math.max(maxRemainingMs, rec.lockedUntil - now);
    } else if (now - rec.firstFailAt > LOGIN_LOCKOUT_MS) {
      failedLoginTracker.delete(key);
    }
  }
  return Math.ceil(maxRemainingMs / 1000);
}

function recordLoginFailure(keys: string[]): void {
  const now = Date.now();
  for (const key of keys) {
    const cur = failedLoginTracker.get(key);
    if (!cur || now - cur.firstFailAt > LOGIN_LOCKOUT_MS) {
      failedLoginTracker.set(key, { fails: 1, firstFailAt: now, lockedUntil: 0 });
    } else {
      const nextFails = cur.fails + 1;
      failedLoginTracker.set(key, {
        fails: nextFails,
        firstFailAt: cur.firstFailAt,
        lockedUntil: nextFails >= LOGIN_MAX_FAILS ? now + LOGIN_LOCKOUT_MS : 0,
      });
    }
  }
}

function clearLoginFailures(keys: string[]): void {
  for (const key of keys) {
    failedLoginTracker.delete(key);
  }
}

function parseDriveUrl(rawUrl: string) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 500) {
    return { valid: false as const, error: 'Tautan Google Drive wajib diisi (maks 500 karakter).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false as const,
      error: 'Format URL tidak valid. Gunakan tautan https://drive.google.com/...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false as const, error: 'Tautan wajib menggunakan protokol HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DRIVE_HOSTS.has(host)) {
    return {
      valid: false as const,
      error: 'Domain tidak diizinkan. Gunakan tautan resmi drive.google.com atau docs.google.com.',
    };
  }

  let fileId: string | null = null;
  const pathMatch = parsed.pathname.match(
    /\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d|d)\/([a-zA-Z0-9_\-]{10,120})/
  );
  if (pathMatch?.[1]) {
    fileId = pathMatch[1];
  } else {
    const queryId = parsed.searchParams.get('id');
    if (queryId && /^[a-zA-Z0-9_\-]{10,120}$/.test(queryId)) {
      fileId = queryId;
    }
  }

  let normalizedType = 'DRIVE';
  if (host === 'docs.google.com') {
    if (parsed.pathname.includes('/document/')) normalizedType = 'DOCX';
    else if (parsed.pathname.includes('/spreadsheets/')) normalizedType = 'XLSX';
    else if (parsed.pathname.includes('/presentation/')) normalizedType = 'PPTX';
    else normalizedType = 'PDF';
  }

  const previewUrl = fileId
    ? host === 'docs.google.com' && parsed.pathname.includes('/spreadsheets/')
      ? `https://docs.google.com/spreadsheets/d/${fileId}/preview`
      : host === 'docs.google.com' && parsed.pathname.includes('/presentation/')
      ? `https://docs.google.com/presentation/d/${fileId}/preview`
      : host === 'docs.google.com' && parsed.pathname.includes('/document/')
      ? `https://docs.google.com/document/d/${fileId}/preview`
      : `https://drive.google.com/file/d/${fileId}/preview`
    : parsed.toString();

  const downloadUrl = fileId
    ? `https://drive.google.com/uc?export=download&id=${fileId}`
    : parsed.toString();

  return {
    valid: true as const,
    fileId: fileId || undefined,
    previewUrl,
    downloadUrl,
    normalizedType,
  };
}

export function createLmsApiApp(): Express {
  void ensureDefaultAdminSeedAsync().catch((err) => {
    console.warn('Inisialisasi penyimpanan akun awal ditunda:', err instanceof Error ? err.message : err);
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const asyncHandler =
    (fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>) =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };

  // Strict security headers compatible with AI Studio iframe, Vercel & Google Auth popup
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use(express.json({ limit: '512kb' }));
  app.use('/api', apiRateLimiter);

  const firebaseConfig = loadFirebaseConfig();

  const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({
          error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
        });
        return;
      }

      const segmentCount = token.split('.').length;
      let caller: VerifiedCaller | null = null;
      if (segmentCount === 2) {
        caller = await verifyManagedSessionToken(token);
      } else if (segmentCount === 3 && firebaseConfig) {
        caller = await verifyFirebaseIdToken(token, firebaseConfig);
      }

      if (!caller) {
        res.status(401).json({ error: 'Sesi atau token autentikasi tidak valid atau kedaluwarsa.' });
        return;
      }

      req.caller = caller;
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    await requireAuth(req, res, () => {
      if (req.caller?.role !== 'Admin') {
        res.status(403).json({
          error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin IT.',
        });
        return;
      }
      next();
    });
  };

  // 1. Public Health & Bootstrap Status
  app.get(
    '/api/health',
    asyncHandler(async (_req: Request, res: Response) => {
      const store = await ensureDefaultAdminSeedAsync();
      res.json({
        status: 'ok',
        school: 'SMKN 1 Sidayu Gresik',
        database: firebaseConfig ? 'Cloud Firestore Enterprise' : 'Server Terkelola',
        databaseId: firebaseConfig?.firestoreDatabaseId || '',
        capacityLabel: '1.000+ murid aktif serentak',
        managedUsersCount: store.users.filter((u) => u.active).length,
        persistence: getPersistenceInfo(),
        apiReady: true,
        timestamp: new Date().toISOString(),
      });
    })
  );

  app.get(
    '/api/auth/bootstrap-status',
    asyncHandler(async (_req: Request, res: Response) => {
      const store = await ensureDefaultAdminSeedAsync();
      res.json({
        needsBootstrap: !hasActiveAdmin(store),
      });
    })
  );

  // 2. First-run One-Time Admin Setup (locked permanently once any Admin exists)
  app.post(
    '/api/auth/bootstrap-admin',
    asyncHandler(async (req: Request, res: Response) => {
      const store = await ensureDefaultAdminSeedAsync();
      if (hasActiveAdmin(store)) {
        res.status(409).json({
          error: 'Akun Admin sudah tersedia. Silakan masuk menggunakan akun Admin yang terdaftar.',
        });
        return;
      }

      const username = normalizeUsername(req.body?.username);
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
      const password = req.body?.password;

      if (!isValidUsername(username)) {
        res.status(400).json({
          error: 'Username/Email Admin tidak valid (3-80 karakter huruf/angka/titik/garis/at).',
        });
        return;
      }
      if (!displayName || displayName.length < 2) {
        res.status(400).json({ error: 'Nama lengkap Admin minimal 2 karakter.' });
        return;
      }
      const passCheck = validatePasswordStrength(password);
      if (!passCheck.valid) {
        res.status(400).json({ error: passCheck.error });
        return;
      }

      const now = new Date().toISOString();
      const { signingSecret, vaultKey } = await getSigningContext();
      const adminUser: ManagedUserRecord = {
        id: `usr_admin_${crypto.randomBytes(6).toString('hex')}`,
        username,
        displayName,
        role: 'Admin',
        className: 'Admin IT SMKN 1 Sidayu',
        major: 'UMUM',
        nisnOrNip: 'ADM-001',
        passwordHash: hashPassword(password),
        encryptedPassword: encryptAdminPassword(password, vaultKey),
        active: true,
        mustChangePassword: false,
        tokenVersion: 1,
        createdBy: 'first-run-bootstrap',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      store.users.push(adminUser);
      await saveUsersStoreAsync(store);

      const token = signSessionToken(adminUser, signingSecret);
      res.status(201).json({
        token,
        user: sanitizeClientUser(adminUser),
      });
    })
  );

  // 3. Managed Account Login (Username/NISN/NIP + Password) with Lockout
  app.post(
    '/api/auth/login',
    asyncHandler(async (req: Request, res: Response) => {
      const username = normalizeUsername(req.body?.username);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const clientIp = req.ip || 'unknown';
      const lockKeys = [`ip:${clientIp}`, `user:${username || 'empty'}`, `pair:${clientIp}:${username}`];

      const remaining = getLockoutRemainingSeconds(lockKeys);
      if (remaining > 0) {
        res.status(429).json({
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(remaining / 60)} menit.`,
        });
        return;
      }

      if (!username || !password) {
        recordLoginFailure(lockKeys);
        res.status(400).json({ error: 'Username/NISN/NIP dan kata sandi wajib diisi.' });
        return;
      }

      const store = await ensureDefaultAdminSeedAsync();
      const user = store.users.find((u) => u.username === username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        recordLoginFailure(lockKeys);
        res.status(401).json({ error: 'Username/NISN/NIP atau kata sandi salah.' });
        return;
      }

      if (!user.active) {
        res.status(403).json({
          error: 'Akun Anda sedang dinonaktifkan oleh Admin IT. Hubungi administrator sekolah.',
        });
        return;
      }

      clearLoginFailures(lockKeys);
      user.lastLoginAt = new Date().toISOString();
      await saveUsersStoreAsync(store);

      const { signingSecret } = await getSigningContext();
      const token = signSessionToken(user, signingSecret);
      res.json({
        token,
        user: sanitizeClientUser(user),
      });
    })
  );

  // 4. Current Authenticated Caller Profile & Token Verification
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.caller });
  });

  app.post('/api/auth/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      verified: true,
      user: req.caller,
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.caller?.tokenJti) {
      revokedTokenJtis.set(req.caller.tokenJti, Date.now() + SESSION_TTL_MS);
    }
    res.json({ loggedOut: true });
  });

  // 5. Authenticated Self-Service Password Change (Managed Accounts)
  app.post(
    '/api/auth/change-password',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      if (req.caller?.authType !== 'managed') {
        res.status(400).json({
          error: 'Akun Google menggunakan pengaturan sandi melalui Keamanan Akun Google Anda.',
        });
        return;
      }

      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      const store = await loadUsersStoreAsync();
      const user = store.users.find((u) => u.id === req.caller?.uid);
      if (!user || !user.active) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan atau nonaktif.' });
        return;
      }

      if (!verifyPassword(currentPassword, user.passwordHash)) {
        res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }

      if (currentPassword === newPassword) {
        res.status(400).json({ error: 'Kata sandi baru harus berbeda dari kata sandi sebelumnya.' });
        return;
      }

      const strength = validatePasswordStrength(newPassword);
      if (!strength.valid) {
        res.status(400).json({ error: strength.error });
        return;
      }

      if (req.caller.tokenJti) {
        revokedTokenJtis.set(req.caller.tokenJti, Date.now() + SESSION_TTL_MS);
      }
      const { signingSecret, vaultKey } = await getSigningContext();
      user.passwordHash = hashPassword(newPassword);
      user.encryptedPassword = encryptAdminPassword(newPassword, vaultKey);
      user.mustChangePassword = false;
      user.tokenVersion += 1;
      user.updatedAt = new Date().toISOString();
      await saveUsersStoreAsync(store);

      const freshToken = signSessionToken(user, signingSecret);
      res.json({
        token: freshToken,
        user: sanitizeClientUser(user),
      });
    })
  );

  // ===========================================================================
  // ADMIN-ONLY USER, PASSWORD & ROLE MANAGEMENT ENDPOINTS
  // ===========================================================================
  app.get(
    '/api/admin/users',
    requireAdmin,
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const [store, { vaultKey }] = await Promise.all([
        ensureDefaultAdminSeedAsync(),
        getSigningContext(),
      ]);
      const sorted = [...store.users]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .map((u) => sanitizeAdminUser(u, vaultKey));
      res.json({
        users: sorted,
        persistence: getPersistenceInfo(),
      });
    })
  );

  app.post(
    '/api/admin/users',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const username = normalizeUsername(req.body?.username);
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
      const role = req.body?.role as ManagedRole;
      const major = (req.body?.major as SchoolMajor) || 'TKJ';
      const className =
        typeof req.body?.className === 'string' && req.body.className.trim()
          ? req.body.className.trim().slice(0, 60)
          : 'X TKJ 1';
      const nisnOrNip =
        typeof req.body?.nisnOrNip === 'string' && req.body.nisnOrNip.trim()
          ? req.body.nisnOrNip.trim().slice(0, 40)
          : username;
      const password = req.body?.password;
      const mustChangePassword = req.body?.mustChangePassword !== false;

      if (!isValidUsername(username)) {
        res.status(400).json({
          error: 'Username/NISN/NIP tidak valid (3-80 karakter: huruf, angka, titik, -, _, @).',
        });
        return;
      }
      if (!displayName || displayName.length < 2) {
        res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
        return;
      }
      if (!VALID_ROLES.has(role)) {
        res.status(400).json({ error: 'Role tidak valid.' });
        return;
      }
      if (!VALID_MAJORS.has(major)) {
        res.status(400).json({ error: 'Program keahlian tidak valid.' });
        return;
      }
      const passCheck = validatePasswordStrength(password);
      if (!passCheck.valid) {
        res.status(400).json({ error: passCheck.error });
        return;
      }

      const [store, { vaultKey }] = await Promise.all([
        ensureDefaultAdminSeedAsync(),
        getSigningContext(),
      ]);
      if (store.users.some((u) => u.username === username)) {
        res.status(409).json({ error: 'Username/NISN/NIP sudah terdaftar di sistem.' });
        return;
      }

      const now = new Date().toISOString();
      const created: ManagedUserRecord = {
        id: `usr_${crypto.randomBytes(6).toString('hex')}`,
        username,
        displayName,
        role,
        className,
        major,
        nisnOrNip,
        passwordHash: hashPassword(password),
        encryptedPassword: encryptAdminPassword(password, vaultKey),
        active: true,
        mustChangePassword,
        tokenVersion: 1,
        createdBy: req.caller?.username || 'admin',
        createdAt: now,
        updatedAt: now,
      };

      store.users.push(created);
      await saveUsersStoreAsync(store);
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({ user: sanitizeAdminUser(created, vaultKey) });
    })
  );

  app.post(
    '/api/admin/users/import',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const items = Array.isArray(req.body?.users) ? req.body.users : null;
      if (!items || items.length === 0) {
        res.status(400).json({ error: 'Daftar akun untuk diimpor tidak boleh kosong.' });
        return;
      }
      if (items.length > 500) {
        res.status(400).json({ error: 'Maksimal 500 akun per sekali impor.' });
        return;
      }

      const [store, { vaultKey }] = await Promise.all([
        ensureDefaultAdminSeedAsync(),
        getSigningContext(),
      ]);

      const existingUsernames = new Set(store.users.map((u) => u.username));
      const now = new Date().toISOString();
      let importedCount = 0;
      let skippedCount = 0;

      for (const rawItem of items) {
        if (!rawItem || typeof rawItem !== 'object') {
          skippedCount += 1;
          continue;
        }
        const rec = rawItem as Record<string, unknown>;
        const username = normalizeUsername(rec.username);
        const displayName =
          typeof rec.displayName === 'string' ? rec.displayName.trim().slice(0, 120) : '';
        const role = VALID_ROLES.has(rec.role as ManagedRole)
          ? (rec.role as ManagedRole)
          : 'Siswa';
        const major = VALID_MAJORS.has(rec.major as SchoolMajor)
          ? (rec.major as SchoolMajor)
          : 'TKJ';
        const className =
          typeof rec.className === 'string' && rec.className.trim()
            ? rec.className.trim().slice(0, 60)
            : 'X TKJ 1';
        const nisnOrNip =
          typeof rec.nisnOrNip === 'string' && rec.nisnOrNip.trim()
            ? rec.nisnOrNip.trim().slice(0, 40)
            : username;
        const password = rec.password;
        const passCheck = validatePasswordStrength(password);

        if (
          !isValidUsername(username) ||
          !displayName ||
          displayName.length < 2 ||
          !passCheck.valid ||
          existingUsernames.has(username)
        ) {
          skippedCount += 1;
          continue;
        }

        const plainPass = String(password);
        store.users.push({
          id: `usr_${crypto.randomBytes(6).toString('hex')}`,
          username,
          displayName,
          role,
          className,
          major,
          nisnOrNip,
          passwordHash: hashPassword(plainPass),
          encryptedPassword: encryptAdminPassword(plainPass, vaultKey),
          active: rec.active !== false,
          mustChangePassword: rec.mustChangePassword !== false,
          tokenVersion: 1,
          createdBy: req.caller?.username || 'admin-import',
          createdAt: now,
          updatedAt: now,
        });
        existingUsernames.add(username);
        importedCount += 1;
      }

      if (importedCount > 0) {
        await saveUsersStoreAsync(store);
      }

      const sorted = [...store.users]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .map((u) => sanitizeAdminUser(u, vaultKey));

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        importedCount,
        skippedCount,
        users: sorted,
        persistence: getPersistenceInfo(),
      });
    })
  );

  app.patch(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      const [store, { vaultKey }] = await Promise.all([
        loadUsersStoreAsync(),
        getSigningContext(),
      ]);
      const target = store.users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const nextRole = req.body?.role !== undefined ? (req.body.role as ManagedRole) : target.role;
      const nextActive = req.body?.active !== undefined ? Boolean(req.body.active) : target.active;
      const nextMajor = req.body?.major !== undefined ? (req.body.major as SchoolMajor) : target.major;

      if (!VALID_ROLES.has(nextRole)) {
        res.status(400).json({ error: 'Role tidak valid.' });
        return;
      }
      if (!VALID_MAJORS.has(nextMajor)) {
        res.status(400).json({ error: 'Program keahlian tidak valid.' });
        return;
      }

      const otherActiveAdmins = store.users.filter(
        (u) => u.id !== target.id && u.role === 'Admin' && u.active
      );
      if (target.role === 'Admin' && (nextRole !== 'Admin' || !nextActive) && otherActiveAdmins.length === 0) {
        res.status(400).json({
          error: 'Tidak dapat menonaktifkan atau menurunkan role Admin aktif terakhir.',
        });
        return;
      }
      if (req.caller?.authType === 'managed' && req.caller.uid === target.id && !nextActive) {
        res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
        return;
      }

      if (typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2) {
        target.displayName = req.body.displayName.trim().slice(0, 120);
      }
      if (typeof req.body?.className === 'string' && req.body.className.trim().length >= 1) {
        target.className = req.body.className.trim().slice(0, 60);
      }
      if (typeof req.body?.nisnOrNip === 'string' && req.body.nisnOrNip.trim().length >= 1) {
        target.nisnOrNip = req.body.nisnOrNip.trim().slice(0, 40);
      }

      const securityChanged = target.role !== nextRole || target.active !== nextActive;
      target.role = nextRole;
      target.active = nextActive;
      target.major = nextMajor;
      if (securityChanged) {
        target.tokenVersion += 1;
      }
      target.updatedAt = new Date().toISOString();

      await saveUsersStoreAsync(store);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ user: sanitizeAdminUser(target, vaultKey) });
    })
  );

  app.post(
    '/api/admin/users/:id/reset-password',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      const newPassword = req.body?.newPassword;
      const mustChangePassword = req.body?.mustChangePassword !== false;

      const passCheck = validatePasswordStrength(newPassword);
      if (!passCheck.valid) {
        res.status(400).json({ error: passCheck.error });
        return;
      }

      const [store, { vaultKey }] = await Promise.all([
        loadUsersStoreAsync(),
        getSigningContext(),
      ]);
      const target = store.users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      target.passwordHash = hashPassword(newPassword);
      target.encryptedPassword = encryptAdminPassword(newPassword, vaultKey);
      target.mustChangePassword = mustChangePassword;
      target.tokenVersion += 1;
      target.updatedAt = new Date().toISOString();
      await saveUsersStoreAsync(store);

      clearLoginFailures([`user:${target.username}`]);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ user: sanitizeAdminUser(target, vaultKey) });
    })
  );

  const deletedUsersArchive = new Map<
    string,
    { record: ManagedUserRecord; expiresAt: number }
  >();
  const DELETED_USER_TTL_MS = 15 * 60 * 1000;

  const pruneDeletedUsersArchive = () => {
    const now = Date.now();
    for (const [key, item] of deletedUsersArchive.entries()) {
      if (item.expiresAt <= now) {
        deletedUsersArchive.delete(key);
      }
    }
    while (deletedUsersArchive.size > 50) {
      const oldestKey = deletedUsersArchive.keys().next().value;
      if (!oldestKey) break;
      deletedUsersArchive.delete(oldestKey);
    }
  };

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      const store = await loadUsersStoreAsync();
      const idx = store.users.findIndex((u) => u.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const target = store.users[idx];
      if (req.caller?.authType === 'managed' && req.caller.uid === target.id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang aktif dipakai.' });
        return;
      }
      const otherActiveAdmins = store.users.filter(
        (u) => u.id !== target.id && u.role === 'Admin' && u.active
      );
      if (target.role === 'Admin' && otherActiveAdmins.length === 0) {
        res.status(400).json({ error: 'Tidak dapat menghapus satu-satunya Admin aktif.' });
        return;
      }

      pruneDeletedUsersArchive();
      deletedUsersArchive.set(target.id, {
        record: { ...target },
        expiresAt: Date.now() + DELETED_USER_TTL_MS,
      });

      store.users.splice(idx, 1);
      await saveUsersStoreAsync(store);
      res.json({ deleted: true, id: targetId, recoverable: true });
    })
  );

  app.post(
    '/api/admin/users/:id/restore',
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      pruneDeletedUsersArchive();
      const archived = deletedUsersArchive.get(targetId);
      if (!archived) {
        res.status(404).json({
          error: 'Data pengguna terhapus tidak ditemukan atau masa pemulihan sudah habis.',
        });
        return;
      }

      const [store, { vaultKey }] = await Promise.all([
        loadUsersStoreAsync(),
        getSigningContext(),
      ]);
      if (
        store.users.some(
          (u) => u.id === archived.record.id || u.username === archived.record.username
        )
      ) {
        res.status(409).json({ error: 'Username atau ID pengguna sudah digunakan akun lain.' });
        return;
      }

      const restored: ManagedUserRecord = {
        ...archived.record,
        tokenVersion: archived.record.tokenVersion + 1,
        updatedAt: new Date().toISOString(),
      };
      store.users.push(restored);
      await saveUsersStoreAsync(store);
      deletedUsersArchive.delete(targetId);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ user: sanitizeAdminUser(restored, vaultKey) });
    })
  );

  // 6. Authenticated Google Drive / Docs Link Validation
  app.post('/api/drive/validate-link', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const result = parseDriveUrl(rawUrl);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // 7. Authenticated Server-Side AKM CBT Scoring Endpoint
  app.post('/api/akm/grade', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const questions = Array.isArray(req.body?.questions)
      ? (req.body.questions as AkmQuestionInput[]).slice(0, 100)
      : [];
    const answers =
      req.body?.answers && typeof req.body.answers === 'object'
        ? (req.body.answers as Record<string, unknown>)
        : {};

    if (questions.length === 0) {
      res.status(400).json({ error: 'Daftar soal tidak ditemukan.' });
      return;
    }

    let earnedPoints = 0;
    let totalPossible = 0;

    for (const q of questions) {
      const qPts = Math.max(1, Math.min(100, Number(q.points) || 20));
      totalPossible += qPts;
      const userAns = answers[String(q.id)];
      if (userAns === undefined || userAns === null) continue;

      if (q.type === 'pilihan_ganda') {
        if (userAns === q.correctOptionId) earnedPoints += qPts;
      } else if (q.type === 'pilihan_ganda_kompleks') {
        const correctSet = Array.isArray(q.correctOptionIds) ? q.correctOptionIds : [];
        const userSet = Array.isArray(userAns) ? (userAns as string[]) : [];
        if (
          correctSet.length > 0 &&
          correctSet.length === userSet.length &&
          correctSet.every((val) => userSet.includes(val))
        ) {
          earnedPoints += qPts;
        }
      } else if (q.type === 'menjodohkan' && Array.isArray(q.matchingPairs) && q.matchingPairs.length > 0) {
        const ansObj = typeof userAns === 'object' ? (userAns as Record<string, unknown>) : {};
        let correctMatches = 0;
        q.matchingPairs.forEach((pair, idx) => {
          if (ansObj[String(idx)] === pair.right) correctMatches += 1;
        });
        earnedPoints += (correctMatches / q.matchingPairs.length) * qPts;
      } else if (q.type === 'drag_drop' && Array.isArray(q.dragItems) && q.dragItems.length > 0) {
        const ansObj = typeof userAns === 'object' ? (userAns as Record<string, unknown>) : {};
        let correctTargets = 0;
        q.dragItems.forEach((item) => {
          if (ansObj[item.targetId] === item.text) correctTargets += 1;
        });
        earnedPoints += (correctTargets / q.dragItems.length) * qPts;
      } else if (q.type === 'benar_salah' && Array.isArray(q.statements) && q.statements.length > 0) {
        const ansObj = typeof userAns === 'object' ? (userAns as Record<string, unknown>) : {};
        let correctStmts = 0;
        q.statements.forEach((stmt) => {
          if (ansObj[stmt.id] === stmt.isTrue) correctStmts += 1;
        });
        earnedPoints += (correctStmts / q.statements.length) * qPts;
      }
    }

    const finalScore = Math.round((earnedPoints / (totalPossible || 1)) * 100);
    const statusLulus = finalScore >= 75 ? 'TUNTAS' : 'REMIDI';

    res.json({
      scoreEarned: Math.round(earnedPoints),
      totalPossible,
      finalScore,
      statusLulus,
      gradedByUid: req.caller?.uid,
      gradedAt: new Date().toISOString(),
    });
  });

  // 8. Authenticated System Architecture & Readiness Stats
  app.get(
    '/api/stats',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const store = await loadUsersStoreAsync();
      res.json({
        user: req.caller,
        databaseEngine: 'Cloud Firestore Enterprise',
        databaseId: firebaseConfig?.firestoreDatabaseId || '',
        driveIntegration: 'Tautan Google Drive Tervalidasi HTTPS (PDF, Video, Docs, Sheets)',
        managedUsersActive: store.users.filter((u) => u.active).length,
        persistence: getPersistenceInfo(),
        maxConcurrentUsers: '1.000+ murid serentak',
        uptimeSeconds: Math.round(process.uptime()),
        serverTime: new Date().toISOString(),
      });
    })
  );

  // Ensure unmatched /api/* routes & JSON errors always return JSON (never HTML/plain text)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API LMS tidak ditemukan.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      const msg =
        err instanceof SyntaxError
          ? 'Format body JSON permintaan tidak valid.'
          : err instanceof Error
          ? err.message
          : 'Terjadi kesalahan internal pada server API.';
      res.status(err instanceof SyntaxError ? 400 : 500).json({ error: msg });
      return;
    }
    next(err);
  });

  return app;
}
