import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

const configuredDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId?.trim() ||
  undefined;

// Enable IndexedDB persistent local cache to reduce repeat Firestore reads for 1,000+ users on free tier.
function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      configuredDatabaseId
    );
  } catch {
    return configuredDatabaseId
      ? getFirestore(app, configuredDatabaseId)
      : getFirestore(app);
  }
}

// Pass provisioned database ID when present in firebase-applet-config.json.
export const db = createFirestoreInstance();
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

export const googleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => {
  googleProvider.addScope(scope);
});
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Security requirement: keep Google Workspace OAuth access token strictly in JS memory.
// Never persist access tokens in localStorage or sessionStorage.
let memoryWorkspaceAccessToken: string | null = null;
let memoryWorkspaceTokenExpiresAt = 0;

export function getWorkspaceAccessToken(): string | null {
  if (!memoryWorkspaceAccessToken) return null;
  if (Date.now() >= memoryWorkspaceTokenExpiresAt) {
    memoryWorkspaceAccessToken = null;
    memoryWorkspaceTokenExpiresAt = 0;
    return null;
  }
  return memoryWorkspaceAccessToken;
}

export function setWorkspaceAccessToken(token: string | null): void {
  if (!token) {
    memoryWorkspaceAccessToken = null;
    memoryWorkspaceTokenExpiresAt = 0;
    return;
  }
  memoryWorkspaceAccessToken = token;
  // Standard Google OAuth access tokens expire after ~60 minutes; refresh safely at 55 minutes.
  memoryWorkspaceTokenExpiresAt = Date.now() + 55 * 60 * 1000;
}

export function clearWorkspaceAccessToken(): void {
  memoryWorkspaceAccessToken = null;
  memoryWorkspaceTokenExpiresAt = 0;
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (accessToken) {
    setWorkspaceAccessToken(accessToken);
  }
  return { user: result.user, accessToken };
}

export async function signOutGoogleWorkspace(): Promise<void> {
  clearWorkspaceAccessToken();
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export const FIREBASE_META = {
  projectId: firebaseConfig.projectId,
  databaseId: configuredDatabaseId || '(default)',
  authDomain: firebaseConfig.authDomain,
};

export const ADMIN_BOOTSTRAP_EMAILS = [
  'heru@smanike-gresik.sch.id',
  'ahmadwibowo62@guru.sma.belajar.id',
] as const;

export const ADMIN_BOOTSTRAP_EMAIL = ADMIN_BOOTSTRAP_EMAILS[0];

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_BOOTSTRAP_EMAILS.some((adminEmail) => adminEmail.toLowerCase() === normalized);
}

export const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

export function clampText(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const str = String(val ?? '').trim();
  if (!str) return fallback;
  return str.slice(0, maxLen);
}

export function isValidHttpsUrl(val: string | undefined | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (trimmed.length > 500) return false;
  return /^https:\/\/[^\s]+$/i.test(trimmed);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested || !auth.currentUser) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore offline. Periksa konfigurasi Firebase.');
      return false;
    }
    return true;
  }
}
