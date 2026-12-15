import React, { useState, useRef, useEffect } from 'react';
import { SchoolLogo } from './SchoolLogo';
import { useToast } from './ToastContext';
import type { CloudUserProfile } from '../services/firestoreLms';
import {
  changeManagedPassword,
  type ManagedSessionProfile,
} from '../services/managedAuth';
import {
  LayoutDashboard,
  BookOpen,
  User,
  Bell,
  X,
  ChevronDown,
  LogOut,
  KeyRound,
  Settings,
  Award,
  FileText,
  HelpCircle,
  FileSpreadsheet,
  MessageCircle,
  NotebookPen,
  ShieldCheck,
  Users,
} from 'lucide-react';

export type UserRole = 'Superadmin' | 'Admin' | 'Guru' | 'Siswa' | 'Wali Kelas' | 'Kepala Sekolah';

export interface NavbarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  cloudUser?: CloudUserProfile | null;
  sessionUser?: ManagedSessionProfile | null;
  onPasswordChanged?: (updated: ManagedSessionProfile) => void;
  onOpenAdminUsersModal?: () => void;
  onOpenSheetsModal?: () => void;
  onLogout?: () => void;
}

export function getUserInfoByRole(role: UserRole) {
  switch (role) {
    case 'Guru':
      return {
        name: 'Guru SMKN 1 Sidayu',
        initials: 'GR',
        idLabel: 'Akun Guru',
        email: 'guru@smkn1sidayu.sch.id',
        subtitle: 'Guru Mata Pelajaran',
      };
    case 'Siswa':
      return {
        name: 'Murid SMKN 1 Sidayu',
        initials: 'MR',
        idLabel: 'Akun Murid',
        email: 'murid@smkn1sidayu.sch.id',
        subtitle: 'Murid SMKN 1 Sidayu',
      };
    case 'Kepala Sekolah':
      return {
        name: 'Kepala Sekolah',
        initials: 'KS',
        idLabel: 'Pimpinan Sekolah',
        email: 'kepsek@smkn1sidayu.sch.id',
        subtitle: 'Kepala Sekolah SMKN 1 Sidayu',
      };
    case 'Wali Kelas':
      return {
        name: 'Wali Kelas',
        initials: 'WK',
        idLabel: 'Wali Kelas',
        email: 'walikelas@smkn1sidayu.sch.id',
        subtitle: 'Wali Kelas SMKN 1 Sidayu',
      };
    default:
      return {
        name: 'Administrator Sistem',
        initials: 'AD',
        idLabel: 'Admin IT',
        email: 'admin@smkn1sidayu.sch.id',
        subtitle: 'Admin IT & Tata Usaha',
      };
  }
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  activeRole,
  onChangeRole,
  cloudUser,
  sessionUser,
  onPasswordChanged,
  onOpenAdminUsersModal,
  onOpenSheetsModal,
  onLogout,
}) => {
  const { showToast } = useToast();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(3);
  const [activeInfoModal, setActiveInfoModal] = useState<'password' | 'help' | 'school' | null>(null);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [isSavingPass, setIsSavingPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const effectiveProfile = cloudUser || sessionUser;
  const actualAccountRole = effectiveProfile?.role || activeRole;
  const isActualAdmin = actualAccountRole === 'Admin';
  const isManagedAccount = sessionUser?.authType === 'managed' && !cloudUser;

  const fallbackInfo = getUserInfoByRole(activeRole);
  const displayName = effectiveProfile?.displayName || fallbackInfo.name;
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || fallbackInfo.initials;

  const userInfo = {
    name: displayName,
    initials,
    idLabel: cloudUser?.email || sessionUser?.nisnOrNip || sessionUser?.username || fallbackInfo.idLabel,
    email: effectiveProfile?.email || fallbackInfo.email,
    subtitle: cloudUser
      ? `${cloudUser.className} · Akun Google Terverifikasi`
      : sessionUser
      ? `${sessionUser.className} · Akun Sekolah Terverifikasi`
      : fallbackInfo.subtitle,
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const dockItems = [
    { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
    { id: 'courses', label: 'Kelas', icon: BookOpen },
    { id: 'chat', label: 'Obrolan', icon: MessageCircle },
    { id: 'assignments', label: 'Tugas', icon: FileText },
    ...(activeRole === 'Siswa' ? [{ id: 'jurnal', label: 'Jurnal', icon: NotebookPen }] : []),
    { id: 'grades', label: 'Nilai', icon: Award },
    { id: 'profile', label: 'Profil', icon: User },
  ];

  const [notifications, setNotifications] = useState([
    {
      id: 1,
      title: 'Tugas Baru: Pemrograman Web X TKJ 1',
      time: '15 menit yang lalu',
      targetTab: 'assignments',
      unread: true,
    },
    {
      id: 2,
      title: 'Jadwal PTS Semester Ganjil 2026/2027',
      time: '2 jam yang lalu',
      targetTab: 'dashboard',
      unread: true,
    },
    {
      id: 3,
      title: 'Materi Pertemuan 6 telah ditambahkan',
      time: '1 hari yang lalu',
      targetTab: 'courses',
      unread: true,
    },
  ]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    if (!isManagedAccount) {
      setPassError('Kata sandi akun Google dikelola langsung di keamanan akun Google Anda.');
      return;
    }
    if (!currentPass || !newPass || !confirmPass) {
      setPassError('Semua kolom kata sandi wajib diisi.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsSavingPass(true);
    try {
      const updated = await changeManagedPassword(currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setActiveInfoModal(null);
      onPasswordChanged?.(updated);
      showToast('Kata sandi akun berhasil diperbarui dengan aman.');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setIsSavingPass(false);
    }
  };

  return (
    <>
      {/* Clean Translucent Top Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="flex items-center gap-2 sm:gap-2.5 cursor-pointer select-none min-w-0 text-left"
            >
              <SchoolLogo size="navbar" className="max-h-[30px] sm:max-h-[32px] shrink-0" />
              <span className="font-extrabold text-sm sm:text-lg tracking-tight text-slate-900 truncate">
                LMS SMKN 1 Sidayu
              </span>
            </button>

            {/* Zone 2: Quiet Academic Period Label (Desktop) */}
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
              <span>SMKN 1 Sidayu Gresik</span>
              <span aria-hidden="true">·</span>
              <span>Semester Ganjil 2026/2027</span>
            </div>

            {/* Zone 3: Quick Actions & Account */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isActualAdmin && onOpenAdminUsersModal && (
                <button
                  type="button"
                  onClick={onOpenAdminUsersModal}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[#047857] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Kelola User &amp; Role</span>
                  <span className="sm:hidden">User</span>
                </button>
              )}

              {(activeRole === 'Admin' ||
                activeRole === 'Superadmin' ||
                activeRole === 'Guru' ||
                activeRole === 'Wali Kelas' ||
                activeRole === 'Kepala Sekolah') &&
                onOpenSheetsModal && (
                  <button
                    type="button"
                    onClick={onOpenSheetsModal}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200/80 bg-white/80 hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="hidden md:inline">Drive &amp; Sheets</span>
                    <span className="md:hidden">Drive</span>
                  </button>
                )}

              {/* Notifications */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(!notificationsOpen)}
                  className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                  aria-label="Notifikasi"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="fixed left-3 right-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-2xl bg-white/95 backdrop-blur-xl text-slate-800 shadow-xl border border-slate-200 py-2 max-h-[calc(100dvh-7rem)] overflow-y-auto z-50">
                    <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">Notifikasi</h3>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setUnreadCount(0);
                            setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                          }}
                          className="text-xs text-[#059669] hover:text-[#047857] font-semibold cursor-pointer"
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {notifications.map((notif) => (
                        <button
                          key={notif.id}
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            onSelectTab(notif.targetTab);
                          }}
                          className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors cursor-pointer block ${
                            notif.unread && unreadCount > 0 ? 'bg-emerald-50/40' : ''
                          }`}
                        >
                          <p className="text-sm font-semibold text-slate-900 leading-snug">
                            {notif.title}
                          </p>
                          <span className="text-xs text-slate-500 mt-1 block">{notif.time}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* User Menu */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-900/5 transition-colors cursor-pointer min-h-[40px]"
                  aria-expanded={userDropdownOpen}
                >
                  <div className="w-8 h-8 rounded-full bg-[#059669] flex items-center justify-center font-bold text-xs text-white shrink-0">
                    {userInfo.initials}
                  </div>
                  <div className="hidden sm:flex flex-col text-left">
                    <span className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[130px]">
                      {userInfo.name}
                    </span>
                    <span className="text-xs text-slate-500">
                      {activeRole === 'Siswa' ? 'Murid' : activeRole}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-500 hidden sm:block" />
                </button>

                {userDropdownOpen && (
                  <div className="fixed left-3 right-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-72 rounded-2xl bg-white/95 backdrop-blur-xl text-slate-800 shadow-xl border border-slate-200 py-1.5 max-h-[calc(100dvh-7rem)] overflow-y-auto z-50">
                    <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80">
                      <p className="text-sm font-bold text-slate-900">{userInfo.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                        {userInfo.idLabel}
                      </p>
                      <p className="text-[11px] font-semibold text-[#047857] mt-1">
                        Role Terverifikasi: {actualAccountRole === 'Siswa' ? 'Murid' : actualAccountRole}
                      </p>

                      {isActualAdmin && (
                        <div className="mt-2.5 pt-2 border-t border-slate-200/70">
                          <label
                            htmlFor="navbar-role-select"
                            className="block text-[11px] font-semibold text-slate-600 mb-1"
                          >
                            Pratinjau Tampilan Peran (Khusus Admin)
                          </label>
                          <select
                            id="navbar-role-select"
                            value={activeRole}
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              onChangeRole(nextRole);
                              showToast(
                                `Pratinjau tampilan dialihkan ke ${
                                  nextRole === 'Siswa' ? 'Murid' : nextRole
                                }`,
                                'info'
                              );
                            }}
                            className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value="Admin">Admin (Default)</option>
                            <option value="Guru">Pratinjau Guru</option>
                            <option value="Siswa">Pratinjau Murid</option>
                            <option value="Wali Kelas">Pratinjau Wali Kelas</option>
                            <option value="Kepala Sekolah">Pratinjau Kepala Sekolah</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab('profile');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-100 font-medium text-left cursor-pointer"
                      >
                        <User className="w-4 h-4 text-[#059669]" />
                        Profil Akun
                      </button>

                      {isActualAdmin && onOpenAdminUsersModal && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onOpenAdminUsersModal();
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#047857] hover:bg-emerald-50 font-semibold text-left cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-[#059669]" />
                          Kelola User, Sandi &amp; Role
                        </button>
                      )}

                      {(activeRole === 'Superadmin' ||
                        activeRole === 'Admin' ||
                        activeRole === 'Guru' ||
                        activeRole === 'Wali Kelas' ||
                        activeRole === 'Kepala Sekolah') &&
                        onOpenSheetsModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setUserDropdownOpen(false);
                              onOpenSheetsModal();
                            }}
                            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-100 font-medium text-left cursor-pointer"
                          >
                            <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
                            Cloud, Drive &amp; Sheets
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => {
                          setPassError(null);
                          setCurrentPass('');
                          setNewPass('');
                          setConfirmPass('');
                          setActiveInfoModal('password');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-100 font-medium text-left cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4 text-amber-600" />
                        Ganti Kata Sandi
                      </button>

                      {isActualAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveInfoModal('school');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-100 font-medium text-left cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-slate-600" />
                          Informasi Sekolah
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setActiveInfoModal('help');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-100 font-medium text-left cursor-pointer"
                      >
                        <HelpCircle className="w-4 h-4 text-sky-600" />
                        Bantuan Singkat
                      </button>
                    </div>

                    <div className="border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          if (onLogout) onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-rose-600 hover:bg-rose-50 font-semibold text-left cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-600" />
                        Keluar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Modern Floating Translucent Bottom Navigation Dock */}
      <nav
        aria-label="Navigasi utama LMS"
        className={`fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-0.75rem)] sm:w-[calc(100%-1.5rem)] ${
          dockItems.length === 7 ? 'max-w-2xl' : 'max-w-xl'
        }`}
      >
        <div
          className={`bg-white/75 backdrop-blur-2xl border border-white/80 ring-1 ring-slate-900/8 shadow-[0_14px_40px_-8px_rgba(15,23,42,0.18)] rounded-2xl px-1 sm:px-2 py-1.5 grid ${
            dockItems.length === 7 ? 'grid-cols-7' : 'grid-cols-6'
          } gap-0.5 sm:gap-1`}
        >
          {dockItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative min-w-0 flex flex-col items-center justify-center min-h-[46px] px-0.5 sm:px-1.5 py-1.5 rounded-xl transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-[#059669]/12 text-[#047857]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5'
                }`}
              >
                <Icon
                  className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-150 shrink-0 ${
                    isActive ? 'text-[#059669] scale-105' : ''
                  }`}
                />
                <span
                  className={`max-w-full truncate text-[9.5px] sm:text-[11px] mt-0.5 leading-none tracking-tight ${
                    isActive ? 'font-bold text-[#047857]' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="mt-1 w-4 h-0.5 rounded-full bg-[#059669]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Clean Info Modals */}
      {activeInfoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {activeInfoModal === 'password'
                  ? 'Ganti Kata Sandi'
                  : activeInfoModal === 'school'
                  ? 'Informasi Sekolah'
                  : 'Panduan Singkat LMS'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveInfoModal(null)}
                aria-label="Tutup"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeInfoModal === 'password' && (
              isManagedAccount ? (
                <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3.5 text-sm">
                  {passError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      {passError}
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kata Sandi Saat Ini
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPass}
                      onChange={(e) => setCurrentPass(e.target.value)}
                      placeholder="Masukkan kata sandi lama"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kata Sandi Baru (min. 8 karakter, huruf &amp; angka)
                    </label>
                    <input
                      type="password"
                      required
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ulangi Kata Sandi Baru
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      placeholder="Ketik ulang kata sandi baru"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveInfoModal(null)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingPass}
                      className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-semibold text-xs cursor-pointer"
                    >
                      {isSavingPass ? 'Menyimpan...' : 'Simpan Sandi'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  <p>
                    Anda saat ini masuk menggunakan <strong>Akun Google Terverifikasi</strong>.
                  </p>
                  <p className="text-xs text-slate-600">
                    Kata sandi akun Google tidak disimpan di LMS dan dikelola langsung melalui halaman Keamanan Akun Google Anda (myaccount.google.com).
                  </p>
                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveInfoModal(null)}
                      className="px-4 py-2 rounded-xl bg-[#059669] text-white font-semibold text-xs cursor-pointer"
                    >
                      Mengerti
                    </button>
                  </div>
                </div>
              )
            )}

            {activeInfoModal === 'school' && (
              <div className="space-y-2.5 text-sm text-slate-700">
                <p><strong>Sekolah:</strong> SMKN 1 Sidayu Gresik (NPSN: 20500472)</p>
                <p><strong>Tahun Pelajaran:</strong> 2026/2027 · Semester Ganjil</p>
                <p><strong>Program Keahlian:</strong> TKR, TITL, APHPi, dan TKJ</p>
                <div className="flex justify-end pt-3">
                  <button
                    type="button"
                    onClick={() => setActiveInfoModal(null)}
                    className="px-4 py-2 rounded-xl bg-[#059669] text-white font-semibold text-xs cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {activeInfoModal === 'help' && (
              <div className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                <p><strong>1. Navigasi Bawah:</strong> Gunakan bilah transparan di bagian bawah layar untuk berpindah cepat antara Beranda, Kelas, Obrolan, Tugas, {activeRole === 'Siswa' ? 'Jurnal, ' : ''}Nilai, dan Profil.</p>
                <p><strong>2. Keamanan Akun:</strong> Akun, kata sandi, dan hak akses role dikelola langsung oleh Admin IT SMKN 1 Sidayu.</p>
                <p><strong>3. Ujian AKM CBT:</strong> Buka menu <em>Tugas</em> untuk mengerjakan ujian atau membuat soal baru.</p>
                <p><strong>4. Bantuan IT:</strong> Hubungi Admin IT di <span className="font-mono text-[#047857]">admin@smkn1sidayu.sch.id</span>.</p>
                <div className="flex justify-end pt-3">
                  <button
                    type="button"
                    onClick={() => setActiveInfoModal(null)}
                    className="px-4 py-2 rounded-xl bg-[#059669] text-white font-semibold text-xs cursor-pointer"
                  >
                    Mengerti
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
