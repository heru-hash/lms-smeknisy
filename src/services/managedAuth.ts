import { auth } from '../firebase';
import type { CloudRole, CloudUserProfile, SchoolMajor } from './firestoreLms';

export interface ManagedUserItem {
  id: string;
  username: string;
  displayName: string;
  role: CloudRole;
  className: string;
  major: SchoolMajor;
  nisnOrNip: string;
  active: boolean;
  mustChangePassword: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  adminViewPassword?: string | null;
}

export interface ManagedPersistenceInfo {
  mode: 'cloud-kv' | 'local-disk' | 'ephemeral-tmp';
  persistentCrossDevice: boolean;
  label: string;
}

export interface ManagedSessionProfile extends CloudUserProfile {
  authType: 'managed' | 'google';
  username: string;
  nisnOrNip: string;
  mustChangePassword: boolean;
}

// Strict security policy: keep server-issued session tokens exclusively in JS memory.
// Never store tokens or passwords in localStorage or sessionStorage.
let memoryManagedToken: string | null = null;
let memoryManagedUser: ManagedSessionProfile | null = null;

export function getManagedSessionToken(): string | null {
  return memoryManagedToken;
}

export function getManagedSessionUser(): ManagedSessionProfile | null {
  return memoryManagedUser;
}

export function setManagedSession(token: string | null, user: ManagedSessionProfile | null): void {
  memoryManagedToken = token;
  memoryManagedUser = user;
}

export function clearManagedSession(): void {
  memoryManagedToken = null;
  memoryManagedUser = null;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return memoryManagedToken;
    }
  }
  return memoryManagedToken;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const token = await getActiveBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function toSessionProfile(u: ManagedUserItem): ManagedSessionProfile {
  return {
    authType: 'managed',
    uid: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    className: u.className,
    major: u.major,
    nisnOrNip: u.nisnOrNip,
    email: u.username.includes('@') ? u.username : `${u.username}@smkn1sidayu.sch.id`,
    mustChangePassword: u.mustChangePassword,
  };
}

async function readJsonSafe<T>(res: Response, fallbackError: string): Promise<T> {
  const rawText = await res.text();
  if (!rawText) {
    if (!res.ok) {
      throw new Error(fallbackError);
    }
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error(
      res.ok
        ? 'Respons server API tidak dalam format JSON yang valid.'
        : `${fallbackError} (Layanan API mengembalikan status HTTP ${res.status}).`
    );
  }
}

export async function fetchBootstrapStatus(): Promise<{ needsBootstrap: boolean }> {
  try {
    const res = await fetch('/api/auth/bootstrap-status');
    if (!res.ok) {
      return { needsBootstrap: false };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { needsBootstrap: false };
    }
    const data = await readJsonSafe<{ needsBootstrap?: boolean }>(
      res,
      'Gagal memeriksa status server.'
    );
    return { needsBootstrap: Boolean(data.needsBootstrap) };
  } catch {
    return { needsBootstrap: false };
  }
}

export async function bootstrapFirstAdmin(input: {
  username: string;
  displayName: string;
  password: string;
}): Promise<ManagedSessionProfile> {
  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readJsonSafe<{
    token?: string;
    user?: ManagedUserItem;
    error?: string;
  }>(res, 'Gagal menyiapkan akun Admin awal.');
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Gagal menyiapkan akun Admin awal.');
  }
  const profile = toSessionProfile(data.user);
  setManagedSession(data.token, profile);
  return profile;
}

export async function loginManagedAccount(
  username: string,
  password: string
): Promise<ManagedSessionProfile> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await readJsonSafe<{
    token?: string;
    user?: ManagedUserItem;
    error?: string;
  }>(res, 'Username/NISN/NIP atau kata sandi tidak valid.');
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Username/NISN/NIP atau kata sandi tidak valid.');
  }
  const profile = toSessionProfile(data.user);
  setManagedSession(data.token, profile);
  return profile;
}

export async function logoutManagedAccount(): Promise<void> {
  const token = memoryManagedToken;
  clearManagedSession();
  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Abaikan error jaringan saat logout
  }
}

export async function changeManagedPassword(
  currentPassword: string,
  newPassword: string
): Promise<ManagedSessionProfile> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers,
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await readJsonSafe<{
    token?: string;
    user?: ManagedUserItem;
    error?: string;
  }>(res, 'Gagal memperbarui kata sandi.');
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Gagal memperbarui kata sandi.');
  }
  const profile = toSessionProfile(data.user);
  setManagedSession(data.token, profile);
  return profile;
}

// ===========================================================================
// ADMIN USER & ROLE MANAGEMENT API CLIENT
// ===========================================================================
export async function listManagedUsersWithMetaAdmin(): Promise<{
  users: ManagedUserItem[];
  persistence: ManagedPersistenceInfo | null;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/users', { headers, cache: 'no-store' });
  const data = await readJsonSafe<{
    users?: ManagedUserItem[];
    persistence?: ManagedPersistenceInfo;
    error?: string;
  }>(res, 'Gagal mengambil daftar pengguna sekolah.');
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengambil daftar pengguna sekolah.');
  }
  return {
    users: data.users || [],
    persistence: data.persistence || null,
  };
}

export async function listManagedUsersAdmin(): Promise<ManagedUserItem[]> {
  const result = await listManagedUsersWithMetaAdmin();
  return result.users;
}

export interface ImportManagedUserInput {
  username: string;
  displayName: string;
  role: CloudRole;
  major: SchoolMajor;
  className: string;
  nisnOrNip: string;
  password: string;
  active?: boolean;
  mustChangePassword?: boolean;
}

export async function importManagedUsersAdmin(users: ImportManagedUserInput[]): Promise<{
  importedCount: number;
  skippedCount: number;
  users: ManagedUserItem[];
  persistence: ManagedPersistenceInfo | null;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/users/import', {
    method: 'POST',
    headers,
    cache: 'no-store',
    body: JSON.stringify({ users }),
  });
  const data = await readJsonSafe<{
    importedCount?: number;
    skippedCount?: number;
    users?: ManagedUserItem[];
    persistence?: ManagedPersistenceInfo;
    error?: string;
  }>(res, 'Gagal mengimpor cadangan daftar pengguna sekolah.');
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengimpor cadangan daftar pengguna sekolah.');
  }
  return {
    importedCount: Number(data.importedCount || 0),
    skippedCount: Number(data.skippedCount || 0),
    users: data.users || [],
    persistence: data.persistence || null,
  };
}

export async function createManagedUserAdmin(input: {
  username: string;
  displayName: string;
  role: CloudRole;
  className: string;
  major: SchoolMajor;
  nisnOrNip: string;
  password: string;
  mustChangePassword: boolean;
}): Promise<ManagedUserItem> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = await readJsonSafe<{ user?: ManagedUserItem; error?: string }>(
    res,
    'Gagal membuat akun pengguna baru.'
  );
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Gagal membuat akun pengguna baru.');
  }
  return data.user;
}

export async function updateManagedUserAdmin(
  id: string,
  updates: {
    displayName?: string;
    role?: CloudRole;
    className?: string;
    major?: SchoolMajor;
    nisnOrNip?: string;
    active?: boolean;
  }
): Promise<ManagedUserItem> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const data = await readJsonSafe<{ user?: ManagedUserItem; error?: string }>(
    res,
    'Gagal memperbarui data pengguna.'
  );
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Gagal memperbarui data pengguna.');
  }
  return data.user;
}

export async function resetManagedUserPasswordAdmin(
  id: string,
  newPassword: string,
  mustChangePassword = true
): Promise<ManagedUserItem> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ newPassword, mustChangePassword }),
  });
  const data = await readJsonSafe<{ user?: ManagedUserItem; error?: string }>(
    res,
    'Gagal mengatur ulang kata sandi pengguna.'
  );
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Gagal mengatur ulang kata sandi pengguna.');
  }
  return data.user;
}

export async function deleteManagedUserAdmin(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await readJsonSafe<{ deleted?: boolean; error?: string }>(
    res,
    'Gagal menghapus akun pengguna.'
  );
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus akun pengguna.');
  }
}

export async function restoreManagedUserAdmin(id: string): Promise<ManagedUserItem> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    headers,
  });
  const data = await readJsonSafe<{ user?: ManagedUserItem; error?: string }>(
    res,
    'Gagal memulihkan akun pengguna.'
  );
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Gagal memulihkan akun pengguna.');
  }
  return data.user;
}
