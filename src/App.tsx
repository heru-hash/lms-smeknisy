import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { Navbar, UserRole } from './components/Navbar';
import { MainViews } from './components/MainViews';
import { LoginView } from './components/LoginView';
import { SchoolLogo } from './components/SchoolLogo';
import { GoogleAppsScriptModal } from './components/GoogleAppsScriptModal';
import { AdminUsersModal } from './components/AdminUsersModal';
import { ToastProvider } from './components/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  auth,
  clearWorkspaceAccessToken,
  signOutGoogleWorkspace,
  testConnection,
} from './firebase';
import {
  CloudUserProfile,
  clearLmsCache,
  ensureCloudUserProfile,
  formatFirestoreErrorMessage,
} from './services/firestoreLms';
import {
  ManagedSessionProfile,
  changeManagedPassword,
  clearManagedSession,
  logoutManagedAccount,
} from './services/managedAuth';

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [activeRole, setActiveRole] = useState<UserRole>('Siswa');
  const [isAppsScriptOpen, setIsAppsScriptOpen] = useState<boolean>(false);
  const [isAdminUsersOpen, setIsAdminUsersOpen] = useState<boolean>(false);
  const [cloudUser, setCloudUser] = useState<CloudUserProfile | null>(null);
  const [managedUser, setManagedUser] = useState<ManagedSessionProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Forced first-login / reset password change modal state
  const [forceCurrentPass, setForceCurrentPass] = useState('');
  const [forceNewPass, setForceNewPass] = useState('');
  const [forceConfirmPass, setForceConfirmPass] = useState('');
  const [forcePassError, setForcePassError] = useState<string | null>(null);
  const [isUpdatingForcePass, setIsUpdatingForcePass] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        if (!fbUser.emailVerified) {
          clearWorkspaceAccessToken();
          setCloudUser(null);
          setIsLoggedIn(false);
          setAuthError(
            'Email akun Google belum terverifikasi. Silakan gunakan akun Google atau Belajar.id yang sudah terverifikasi.'
          );
          setAuthReady(true);
          return;
        }

        try {
          setAuthError(null);
          clearManagedSession();
          setManagedUser(null);
          void testConnection();
          const profile = await ensureCloudUserProfile(fbUser);
          setCloudUser(profile);
          setActiveRole(profile.role);
          setIsLoggedIn(true);

          const token = await fbUser.getIdToken();
          void fetch('/api/auth/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
          }).catch(() => undefined);
        } catch (err) {
          console.error('Gagal memuat profil pengguna cloud:', err);
          setCloudUser(null);
          setIsLoggedIn(false);
          setAuthError(formatFirestoreErrorMessage(err));
        }
      } else {
        clearWorkspaceAccessToken();
        clearLmsCache();
        setCloudUser(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const effectiveProfile = cloudUser || managedUser;
  const isActualAdmin = effectiveProfile?.role === 'Admin';

  const handleManagedLoginSuccess = (profile: ManagedSessionProfile) => {
    setAuthError(null);
    setCloudUser(null);
    setManagedUser(profile);
    setActiveRole(profile.role);
    setCurrentTab('dashboard');
    setIsLoggedIn(true);
  };

  const handleLogout = async () => {
    try {
      await signOutGoogleWorkspace();
    } catch {
      clearWorkspaceAccessToken();
    }
    await logoutManagedAccount();
    clearLmsCache();
    setCloudUser(null);
    setManagedUser(null);
    setIsAdminUsersOpen(false);
    setIsAppsScriptOpen(false);
    setAuthError(null);
    setIsLoggedIn(false);
    setCurrentTab('dashboard');
  };

  const handleForcePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForcePassError(null);
    if (!forceCurrentPass || !forceNewPass || !forceConfirmPass) {
      setForcePassError('Semua kolom kata sandi wajib diisi.');
      return;
    }
    if (forceNewPass !== forceConfirmPass) {
      setForcePassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setIsUpdatingForcePass(true);
    try {
      const updated = await changeManagedPassword(forceCurrentPass, forceNewPass);
      setManagedUser(updated);
      setForceCurrentPass('');
      setForceNewPass('');
      setForceConfirmPass('');
    } catch (err) {
      setForcePassError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setIsUpdatingForcePass(false);
    }
  };

  return (
    <ErrorBoundary>
      <ToastProvider>
        <div className="min-h-screen bg-[#F8FAFC] bg-[radial-gradient(ellipse_at_top,_rgba(5,150,105,0.06),_transparent_55%)] text-slate-900 flex flex-col font-sans antialiased">
          {!authReady ? (
            <div className="min-h-screen flex items-center justify-center p-6">
              <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 shadow-xs flex items-center gap-3">
                <div className="w-5 h-5 rounded-full border-2 border-[#059669] border-t-transparent animate-spin" />
                <span className="text-sm font-semibold text-slate-700">
                  Menyiapkan sesi aman LMS SMKN 1 Sidayu...
                </span>
              </div>
            </div>
          ) : !isLoggedIn ? (
            <LoginView
              onManagedLoginSuccess={handleManagedLoginSuccess}
              authError={authError}
              onClearAuthError={() => setAuthError(null)}
            />
          ) : (
            <>
              <Navbar
                currentTab={currentTab}
                onSelectTab={setCurrentTab}
                activeRole={activeRole}
                onChangeRole={(role) => {
                  if (!isActualAdmin) return;
                  setActiveRole(role);
                  setCurrentTab('dashboard');
                }}
                cloudUser={cloudUser}
                sessionUser={managedUser}
                onPasswordChanged={(updated) => setManagedUser(updated)}
                onOpenAdminUsersModal={
                  isActualAdmin ? () => setIsAdminUsersOpen(true) : undefined
                }
                onOpenSheetsModal={() => setIsAppsScriptOpen(true)}
                onLogout={handleLogout}
              />

              <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-8">
                <MainViews
                  currentTab={currentTab}
                  activeRole={activeRole}
                  cloudUser={cloudUser}
                  displayProfile={effectiveProfile}
                  onSelectTab={setCurrentTab}
                  onOpenSheetsModal={() => setIsAppsScriptOpen(true)}
                  onOpenAdminUsersModal={
                    isActualAdmin ? () => setIsAdminUsersOpen(true) : undefined
                  }
                />
              </main>

              <footer className="bg-white/70 backdrop-blur-md text-slate-500 border-t border-slate-200/80 mt-auto pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-28">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <SchoolLogo size="sm" className="h-6 w-auto" />
                    <span className="font-semibold text-slate-800">SMKN 1 Sidayu Gresik</span>
                    <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden sm:inline">Jl. Raya Golokan Sidayu, Gresik</span>
                  </div>

                  <div className="flex items-center gap-3 text-center sm:text-right">
                    <span className="text-[#047857] font-medium">TKR · TITL · APHPi · TKJ</span>
                    <span className="text-slate-300" aria-hidden="true">
                      |
                    </span>
                    <span>&copy; {new Date().getFullYear()} LMS SMKN 1 Sidayu</span>
                  </div>
                </div>
              </footer>

              <GoogleAppsScriptModal
                isOpen={isAppsScriptOpen}
                onClose={() => setIsAppsScriptOpen(false)}
                cloudUser={cloudUser}
              />

              {isActualAdmin && (
                <AdminUsersModal
                  isOpen={isAdminUsersOpen}
                  onClose={() => setIsAdminUsersOpen(false)}
                  currentUser={effectiveProfile}
                />
              )}

              {managedUser?.mustChangePassword && (
                <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
                    <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                      <div className="p-2 rounded-xl bg-amber-50 text-amber-600 shrink-0">
                        <KeyRound className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Wajib Ganti Kata Sandi Awal
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Demi keamanan akun Anda, ganti kata sandi sementara dari Admin sebelum melanjutkan.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={(e) => void handleForcePasswordSubmit(e)} className="space-y-3 text-xs">
                      {forcePassError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                          {forcePassError}
                        </div>
                      )}
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Kata Sandi Sementara Saat Ini
                        </label>
                        <input
                          type="password"
                          required
                          value={forceCurrentPass}
                          onChange={(e) => setForceCurrentPass(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Kata Sandi Baru (min. 8 karakter, huruf &amp; angka)
                        </label>
                        <input
                          type="password"
                          required
                          value={forceNewPass}
                          onChange={(e) => setForceNewPass(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Konfirmasi Kata Sandi Baru
                        </label>
                        <input
                          type="password"
                          required
                          value={forceConfirmPass}
                          onChange={(e) => setForceConfirmPass(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                        >
                          Keluar
                        </button>
                        <button
                          type="submit"
                          disabled={isUpdatingForcePass}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>{isUpdatingForcePass ? 'Menyimpan...' : 'Simpan & Lanjutkan'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </ToastProvider>
    </ErrorBoundary>
  );
}
