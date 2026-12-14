import React, { useEffect, useState } from 'react';
import { signInWithGoogleWorkspace } from '../firebase';
import { SchoolLogo } from './SchoolLogo';
import {
  ManagedSessionProfile,
  bootstrapFirstAdmin,
  fetchBootstrapStatus,
  loginManagedAccount,
} from '../services/managedAuth';
import {
  Lock,
  User,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  HelpCircle,
  AlertCircle,
  Loader2,
  Cloud,
  HardDrive,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';

interface LoginViewProps {
  onManagedLoginSuccess: (profile: ManagedSessionProfile) => void;
  authError?: string | null;
  onClearAuthError?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onManagedLoginSuccess,
  authError,
  onClearAuthError,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bgLoadError, setBgLoadError] = useState(false);

  // First-run Admin bootstrap state (active only when no Admin exists yet)
  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [bootUsername, setBootUsername] = useState('admin@smkn1sidayu.sch.id');
  const [bootDisplayName, setBootDisplayName] = useState('Admin IT SMKN 1 Sidayu');
  const [bootPassword, setBootPassword] = useState('');
  const [bootConfirmPassword, setBootConfirmPassword] = useState('');
  const [showBootPassword, setShowBootPassword] = useState(false);

  useEffect(() => {
    let active = true;
    fetchBootstrapStatus()
      .then((res) => {
        if (active) setNeedsBootstrap(res.needsBootstrap);
      })
      .finally(() => {
        if (active) setCheckingBootstrap(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleGoogleError = googleError || authError || null;

  const handleGoogleLogin = async () => {
    setGoogleError(null);
    onClearAuthError?.();
    setIsGoogleLoading(true);
    try {
      await signInWithGoogleWorkspace();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleError('Jendela login Google ditutup sebelum selesai. Silakan coba lagi.');
      } else if (code === 'auth/popup-blocked') {
        setGoogleError(
          'Browser memblokir jendela popup. Izinkan popup untuk situs ini lalu coba lagi.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setGoogleError(
          'Domain pratinjau belum terdaftar di autentikasi Google. Hubungi Admin IT sekolah atau gunakan login Akun Sekolah di atas.'
        );
      } else if (code === 'auth/network-request-failed') {
        setGoogleError(
          'Koneksi internet bermasalah saat menghubungi Google. Periksa jaringan Anda lalu coba lagi.'
        );
      } else {
        setGoogleError(
          'Gagal masuk dengan Google. Pastikan akun aktif, popup diizinkan, dan coba kembali.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleManagedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!identifier.trim()) {
      setFormError('Mohon isi Username, NISN, NIP, atau Email Sekolah Anda.');
      return;
    }
    if (!password) {
      setFormError('Mohon masukkan kata sandi akun Anda.');
      return;
    }

    setIsLoading(true);
    try {
      const profile = await loginManagedAccount(identifier.trim(), password);
      setPassword('');
      onManagedLoginSuccess(profile);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Autentikasi gagal. Periksa kembali kredensial Anda.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (bootPassword !== bootConfirmPassword) {
      setFormError('Konfirmasi kata sandi Admin tidak cocok.');
      return;
    }

    setIsLoading(true);
    try {
      const profile = await bootstrapFirstAdmin({
        username: bootUsername.trim(),
        displayName: bootDisplayName.trim(),
        password: bootPassword,
      });
      setBootPassword('');
      setBootConfirmPassword('');
      onManagedLoginSuccess(profile);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membuat akun Admin awal.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#0F172A] flex flex-col justify-between font-sans text-slate-900 overflow-x-hidden">
      {/* Campus Background Photo & Measured High-Contrast Scrim */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        {!bgLoadError && (
          <img
            src="/assets/aistudio/hal_smkn_1_sidayu_b04780dc.PNG"
            alt="Lingkungan Sekolah SMKN 1 Sidayu Gresik"
            referrerPolicy="no-referrer"
            onError={() => setBgLoadError(true)}
            className="w-full h-full object-cover object-center scale-[1.01]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-900/50 to-slate-950/80 backdrop-blur-[1.5px]" />
      </div>

      {/* Translucent Top Bar */}
      <header className="relative z-10 w-full bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolLogo size="navbar" className="max-h-[34px] shrink-0" />
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap truncate">
              LMS SMKN 1 Sidayu
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-[#047857]">
            <ShieldCheck className="w-4 h-4" />
            <span>Akses Terotentikasi &amp; Terenkripsi</span>
          </div>
        </div>
      </header>

      {/* Main Login Workspace */}
      <main className="relative z-10 flex-1 w-full max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col justify-center">
        <div className="text-center mb-6">
          <SchoolLogo
            size="lg"
            className="mx-auto mb-3.5 h-20 w-auto max-h-[84px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
          />
          <p className="text-xs font-semibold text-emerald-300 mb-1.5 drop-shadow-xs">
            SMKN 1 Sidayu Gresik · Tahun Pelajaran 2026/2027
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance drop-shadow-sm">
            Portal Pembelajaran Terpadu
          </h1>
          <p className="text-sm text-slate-100/90 mt-2 max-w-md mx-auto leading-relaxed drop-shadow-xs">
            Silakan masuk menggunakan akun resmi sekolah yang telah terdaftar atau melalui akun Google Workspace terverifikasi.
          </p>
        </div>

        {/* First-Run Bootstrap OR Standard Admin-Managed Credential Login */}
        <section className="bg-white/95 backdrop-blur-xl rounded-3xl border border-white/80 ring-1 ring-slate-950/10 shadow-[0_24px_56px_-12px_rgba(15,23,42,0.45)] p-6 mb-4 space-y-5">
          {checkingBootstrap ? (
            <div className="py-8 flex items-center justify-center gap-2.5 text-sm text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
              <span>Memeriksa status keamanan server...</span>
            </div>
          ) : needsBootstrap ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Aktivasi Awal Akun Admin IT
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Belum ada Admin terdaftar di server ini. Buat akun Administrator pertama untuk mengelola akun Murid, Guru, Wali Kelas, dan Kepala Sekolah.
                  </p>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username / Email Admin IT
                  </label>
                  <input
                    type="text"
                    required
                    value={bootUsername}
                    onChange={(e) => setBootUsername(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={bootDisplayName}
                    onChange={(e) => setBootDisplayName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi Admin (min. 8 huruf &amp; angka)
                    </label>
                    <div className="relative">
                      <input
                        type={showBootPassword ? 'text' : 'password'}
                        required
                        value={bootPassword}
                        onChange={(e) => setBootPassword(e.target.value)}
                        placeholder="Buat sandi kuat"
                        className="w-full min-h-[42px] pl-3.5 pr-9 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowBootPassword((p) => !p)}
                        className="absolute right-2.5 top-2.5 text-slate-500 cursor-pointer"
                      >
                        {showBootPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ulangi Kata Sandi
                    </label>
                    <input
                      type={showBootPassword ? 'text' : 'password'}
                      required
                      value={bootConfirmPassword}
                      onChange={(e) => setBootConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang sandi"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] py-2.5 px-4 bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengaktifkan Admin...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Simpan Admin Pertama &amp; Masuk</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleManagedSubmit} className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Username / NISN / NIP / Email Sekolah
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Masukkan username, NISN, atau NIP"
                      autoComplete="username"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="text-xs font-semibold text-slate-800"
                    >
                      Kata Sandi
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp((prev) => !prev)}
                      className="text-xs font-medium text-[#047857] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Lupa sandi?</span>
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Masukkan kata sandi dari Admin"
                      autoComplete="current-password"
                      className="w-full min-h-[44px] pl-10 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                      className="absolute right-3 top-3 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {showForgotHelp && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-slate-700 leading-relaxed">
                  <strong>Keamanan Akun Sekolah:</strong> Pendaftaran dan reset kata sandi hanya dapat dilakukan oleh <strong>Admin IT SMKN 1 Sidayu</strong>. Hubungi administrator sekolah untuk mendapatkan atau mereset kata sandi baru.
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] py-2.5 px-4 bg-[#059669] hover:bg-[#047857] disabled:opacity-70 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi Kredensial...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke LMS</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </section>

        {/* Cloud Database + Google Workspace Sign-In Card */}
        <section className="bg-white/95 backdrop-blur-xl rounded-3xl border border-emerald-200/80 ring-1 ring-emerald-900/5 shadow-[0_12px_32px_-12px_rgba(5,150,105,0.12)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857] flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Masuk dengan Google (Cloud, Drive &amp; Sheets)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Gunakan akun Google / Belajar.id terverifikasi untuk sinkronisasi Cloud Firestore, Google Drive, dan Spreadsheet.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isGoogleLoading}
              aria-label="Masuk dengan Google"
              className="inline-flex items-center justify-center gap-2.5 h-11 px-4 rounded-full bg-white hover:bg-[#f7f8f8] active:bg-[#eeeeee] disabled:opacity-60 border border-[#747775] text-[#1f1f1f] text-sm font-medium tracking-[0.25px] shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGoogleLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                  <span>Menghubungkan...</span>
                </>
              ) : (
                <>
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-[18px] h-[18px] shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                  <span>Masuk dengan Google</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#059669] shrink-0" />
              <span>Integrasi Google Drive sekolah</span>
            </div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#059669] shrink-0" />
              <span>Sinkron nilai &amp; kelas Google Sheets</span>
            </div>
          </div>

          {visibleGoogleError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="flex-1">{visibleGoogleError}</span>
            </div>
          )}
        </section>

        <p className="text-center text-xs font-medium text-slate-200/90 mt-6 drop-shadow-xs">
          Program Keahlian: TKR · TITL · APHPi · TKJ
        </p>
      </main>

      <footer className="relative z-10 w-full py-4 text-center text-xs text-slate-200 border-t border-white/15 bg-slate-950/65 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-1.5">
          <span>&copy; {new Date().getFullYear()} SMKN 1 Sidayu Gresik</span>
          <span>Jl. Raya Golokan Sidayu, Kabupaten Gresik, Jawa Timur</span>
        </div>
      </footer>
    </div>
  );
};
