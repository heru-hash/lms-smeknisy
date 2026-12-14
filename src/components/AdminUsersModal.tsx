import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Users,
  KeyRound,
  Search,
  RefreshCw,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Wand2,
  Copy,
  Check,
  Ban,
  UserCheck,
  RotateCcw,
} from 'lucide-react';
import { useToast } from './ToastContext';
import {
  CloudRole,
  CloudUserProfile,
  SchoolMajor,
  formatFirestoreErrorMessage,
  listUserProfilesForStaff,
  updateUserRoleAsAdmin,
} from '../services/firestoreLms';
import {
  ManagedUserItem,
  createManagedUserAdmin,
  deleteManagedUserAdmin,
  listManagedUsersAdmin,
  resetManagedUserPasswordAdmin,
  restoreManagedUserAdmin,
  updateManagedUserAdmin,
} from '../services/managedAuth';

interface AdminUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: CloudUserProfile | null;
}

const ROLES: CloudRole[] = ['Siswa', 'Guru', 'Wali Kelas', 'Kepala Sekolah', 'Admin'];
const MAJORS: SchoolMajor[] = ['TKJ', 'TKR', 'TITL', 'APHPi', 'UMUM'];

function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const randomBytes = new Uint32Array(length);
  crypto.getRandomValues(randomBytes);

  const chars = [
    upper[randomBytes[0] % upper.length],
    lower[randomBytes[1] % lower.length],
    digits[randomBytes[2] % digits.length],
  ];
  for (let i = 3; i < length; i++) {
    chars.push(all[randomBytes[i] % all.length]);
  }
  // Shuffle deterministically with additional random values
  const shuffleBytes = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export const AdminUsersModal: React.FC<AdminUsersModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  const [activeTab, setActiveTab] = useState<'managed' | 'google'>('managed');
  const [managedUsers, setManagedUsers] = useState<ManagedUserItem[]>([]);
  const [googleUsers, setGoogleUsers] = useState<CloudUserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | CloudRole>('ALL');

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<CloudRole>('Siswa');
  const [newMajor, setNewMajor] = useState<SchoolMajor>('TKJ');
  const [newClassName, setNewClassName] = useState('X TKJ 1');
  const [newNisnOrNip, setNewNisnOrNip] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [newMustChange, setNewMustChange] = useState(true);
  const [copiedPass, setCopiedPass] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline password reset & delete confirmation state
  const [resetTarget, setResetTarget] = useState<ManagedUserItem | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetMustChange, setResetMustChange] = useState(true);
  const [showResetPass, setShowResetPass] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const loadAllUsers = async () => {
    setIsLoading(true);
    setNotice(null);
    try {
      const managed = await listManagedUsersAdmin();
      setManagedUsers(managed);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar akun sekolah.',
      });
    }

    try {
      const googleList = await listUserProfilesForStaff(true);
      setGoogleUsers(googleList);
    } catch {
      // Abaikan jika masuk via sesi lokal server tanpa Google Auth
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && currentUser?.role === 'Admin') {
      void loadAllUsers();
    }
  }, [isOpen, currentUser?.uid, currentUser?.role]);

  if (!isOpen) return null;

  if (currentUser?.role !== 'Admin') {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Akses Terbatas</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-sm text-slate-600">
            Manajemen pengguna, sandi, dan hak akses role hanya tersedia untuk Admin IT SMKN 1 Sidayu.
          </p>
        </div>
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setIsSubmitting(true);
    try {
      const created = await createManagedUserAdmin({
        username: newUsername.trim(),
        displayName: newDisplayName.trim(),
        role: newRole,
        major: newMajor,
        className: newClassName.trim() || 'X TKJ 1',
        nisnOrNip: newNisnOrNip.trim() || newUsername.trim(),
        password: newPassword,
        mustChangePassword: newMustChange,
      });
      setManagedUsers((prev) =>
        [...prev, created].sort((a, b) => a.displayName.localeCompare(b.displayName))
      );
      setNotice({
        type: 'success',
        text: `Akun "${created.displayName}" (${created.username}) dengan role ${
          created.role === 'Siswa' ? 'Murid' : created.role
        } berhasil dibuat.`,
      });
      setNewUsername('');
      setNewDisplayName('');
      setNewNisnOrNip('');
      setNewPassword('');
      setShowCreateForm(false);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat akun baru.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManagedRoleChange = async (user: ManagedUserItem, nextRole: CloudRole) => {
    setNotice(null);
    try {
      const updated = await updateManagedUserAdmin(user.id, { role: nextRole });
      setManagedUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice({
        type: 'success',
        text: `Role "${updated.displayName}" diubah ke ${
          updated.role === 'Siswa' ? 'Murid' : updated.role
        }. Sesi lama otomatis dicabut.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah role pengguna.',
      });
    }
  };

  const handleToggleManagedActive = async (user: ManagedUserItem) => {
    setNotice(null);
    try {
      const updated = await updateManagedUserAdmin(user.id, { active: !user.active });
      setManagedUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice({
        type: 'success',
        text: updated.active
          ? `Akun "${updated.displayName}" diaktifkan kembali.`
          : `Akun "${updated.displayName}" dinonaktifkan dan sesi loginnya dicabut.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah status aktif akun.',
      });
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setIsSubmitting(true);
    setNotice(null);
    try {
      const updated = await resetManagedUserPasswordAdmin(
        resetTarget.id,
        resetPasswordVal,
        resetMustChange
      );
      setManagedUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice({
        type: 'success',
        text: `Kata sandi "${updated.displayName}" berhasil direset.`,
      });
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset kata sandi.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const { registerDeletedItem } = useToast();
  const [lastDeletedUser, setLastDeletedUser] = useState<ManagedUserItem | null>(null);

  const handleRestoreDeletedUser = async (deletedUser: ManagedUserItem) => {
    const restored = await restoreManagedUserAdmin(deletedUser.id);
    setManagedUsers((prev) => {
      const exists = prev.some((u) => u.id === restored.id);
      if (exists) return prev;
      return [...prev, restored].sort((a, b) => a.displayName.localeCompare(b.displayName));
    });
    setLastDeletedUser((cur) => (cur?.id === restored.id ? null : cur));
    setNotice({
      type: 'success',
      text: `Akun "${restored.displayName}" berhasil dipulihkan beserta role dan sandinya.`,
    });
  };

  const handleDeleteUser = async (id: string) => {
    setNotice(null);
    const snapshot = managedUsers.find((u) => u.id === id);
    try {
      await deleteManagedUserAdmin(id);
      setManagedUsers((prev) => prev.filter((u) => u.id !== id));
      setDeleteConfirmId(null);
      if (snapshot) {
        setLastDeletedUser(snapshot);
        setNotice({
          type: 'success',
          text: `Akun "${snapshot.displayName}" dihapus. Anda dapat memulihkannya sekarang jika tidak sengaja.`,
        });
        registerDeletedItem({
          category: 'Akun Pengguna',
          label: snapshot.displayName,
          detail: `${snapshot.username} · Role ${snapshot.role}`,
          restore: () => handleRestoreDeletedUser(snapshot),
        });
      } else {
        setNotice({ type: 'success', text: 'Akun pengguna berhasil dihapus.' });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus akun.',
      });
    }
  };

  const handleGoogleRoleChange = async (user: CloudUserProfile, nextRole: CloudRole) => {
    setNotice(null);
    try {
      await updateUserRoleAsAdmin(user.uid, nextRole, undefined, undefined, user.displayName);
      setGoogleUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, role: nextRole } : u))
      );
      setNotice({
        type: 'success',
        text: `Peran akun Google "${user.displayName}" diubah ke ${
          nextRole === 'Siswa' ? 'Murid' : nextRole
        }.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: formatFirestoreErrorMessage(err) });
    }
  };

  const filteredManaged = managedUsers.filter((u) => {
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.nisnOrNip.toLowerCase().includes(q) ||
      u.className.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const copyPassword = (val: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedPass(true);
    setTimeout(() => setCopiedPass(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#059669] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Manajemen Pengguna, Kata Sandi &amp; Role (Admin IT)
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Buat akun, tetapkan role sekolah, reset kata sandi, dan kontrol status aktif pengguna
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup manajemen akun"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('managed')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                activeTab === 'managed'
                  ? 'border-[#059669] text-[#047857] bg-white rounded-t-xl'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>Akun &amp; Sandi Sekolah ({managedUsers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('google')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                activeTab === 'google'
                  ? 'border-[#059669] text-[#047857] bg-white rounded-t-xl'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Akun Google Terdaftar ({googleUsers.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-2">
            <button
              type="button"
              onClick={() => void loadAllUsers()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>

            {activeTab === 'managed' && (
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm((prev) => !prev);
                  if (!newPassword) {
                    setNewPassword(generateStrongPassword());
                    setShowNewPass(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showCreateForm ? 'Tutup Form' : 'Tambah Akun'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {notice && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-[#047857]'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 font-medium">{notice.text}</span>
              {lastDeletedUser && notice.type === 'success' && (
                <button
                  type="button"
                  onClick={() =>
                    void handleRestoreDeletedUser(lastDeletedUser).catch((err) =>
                      setNotice({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Gagal memulihkan akun.',
                      })
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[#047857] font-bold hover:bg-emerald-100 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Urungkan</span>
                </button>
              )}
            </div>
          )}

          {activeTab === 'managed' && (
            <>
              {showCreateForm && (
                <form
                  onSubmit={handleCreateUser}
                  className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      Tambah Akun Pengguna Baru
                    </h3>
                    <span className="text-[11px] font-semibold text-[#047857]">
                      Kata sandi dienkripsi aman di server
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Username / NISN / NIP *
                      </label>
                      <input
                        type="text"
                        required
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="Contoh: 0074128931 atau guru.tkj"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nama Lengkap *
                      </label>
                      <input
                        type="text"
                        required
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Nama guru atau murid"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Role *</label>
                      <select
                        value={newRole}
                        onChange={(e) => {
                          const r = e.target.value as CloudRole;
                          setNewRole(r);
                          if (r !== 'Siswa' && newClassName === 'X TKJ 1') {
                            setNewClassName(r === 'Admin' ? 'Admin IT' : `Staf ${r}`);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r === 'Siswa' ? 'Murid' : r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Program Keahlian
                      </label>
                      <select
                        value={newMajor}
                        onChange={(e) => setNewMajor(e.target.value as SchoolMajor)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      >
                        {MAJORS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Kelas / Unit Tugas
                      </label>
                      <input
                        type="text"
                        value={newClassName}
                        onChange={(e) => setNewClassName(e.target.value)}
                        placeholder="Contoh: X TKJ 1"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        NISN / NIP (Identitas)
                      </label>
                      <input
                        type="text"
                        value={newNisnOrNip}
                        onChange={(e) => setNewNisnOrNip(e.target.value)}
                        placeholder="Opsional (default sama username)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end text-xs">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700">
                          Kata Sandi Awal (min. 8 karakter, huruf &amp; angka) *
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setNewPassword(generateStrongPassword());
                            setShowNewPass(true);
                          }}
                          className="text-[#047857] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>Buat Sandi Kuat</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <input
                            type={showNewPass ? 'text' : 'password'}
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Minimal 8 karakter huruf & angka"
                            className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#059669]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPass((p) => !p)}
                            className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyPassword(newPassword)}
                          title="Salin kata sandi"
                          className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {copiedPass ? <Check className="w-4 h-4 text-[#059669]" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 pb-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newMustChange}
                        onChange={(e) => setNewMustChange(e.target.checked)}
                        className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                      />
                      <span className="text-slate-700 font-medium">
                        Wajibkan pengguna mengganti sandi saat login pertama
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isSubmitting ? 'Menyimpan...' : 'Simpan Akun Baru'}
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, username, NISN/NIP, atau kelas..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto">
                  {(['ALL', ...ROLES] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                        roleFilter === r
                          ? 'bg-white text-[#047857] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {r === 'ALL' ? 'Semua' : r === 'Siswa' ? 'Murid' : r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Password Reset Inline Card */}
              {resetTarget && (
                <form
                  onSubmit={handleConfirmResetPassword}
                  className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-slate-900">
                      Reset Kata Sandi: {resetTarget.displayName} ({resetTarget.username})
                    </p>
                    <button
                      type="button"
                      onClick={() => setResetTarget(null)}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showResetPass ? 'text' : 'password'}
                        required
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="Kata sandi baru (min. 8 karakter, huruf & angka)"
                        className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPass((p) => !p)}
                        className="absolute right-2.5 top-2 text-slate-500 cursor-pointer"
                      >
                        {showResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPasswordVal(generateStrongPassword());
                        setShowResetPass(true);
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                    >
                      Buat Sandi Acak
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold cursor-pointer"
                    >
                      Simpan Sandi Baru
                    </button>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resetMustChange}
                      onChange={(e) => setResetMustChange(e.target.checked)}
                    />
                    <span className="text-slate-700">
                      Wajibkan user ganti sandi setelah masuk dengan sandi baru ini
                    </span>
                  </label>
                </form>
              )}

              {/* Managed Users Table */}
              {filteredManaged.length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-2 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    Belum ada akun terkelola yang cocok dengan pencarian.
                  </p>
                  <p>
                    Klik tombol <strong>Tambah Akun</strong> di kanan atas untuk membuat akun Murid, Guru, Wali Kelas, Kepala Sekolah, atau Admin.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Pengguna &amp; Identitas</th>
                        <th className="py-3 px-3">Kelas / Jurusan</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Aksi Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredManaged.map((u) => {
                        const isSelf = currentUser?.uid === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">
                                {u.displayName}{' '}
                                {isSelf && (
                                  <span className="text-[10px] font-semibold text-[#047857]">
                                    (Anda)
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-slate-500 mt-0.5">{u.username}</div>
                              <div className="text-[11px] text-slate-400">
                                ID: {u.nisnOrNip}
                                {u.mustChangePassword ? ' · Wajib ganti sandi' : ''}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-slate-700">
                              <div className="font-medium">{u.className}</div>
                              <div className="text-[11px] text-slate-500">{u.major}</div>
                            </td>

                            <td className="py-3 px-3">
                              <select
                                value={u.role}
                                onChange={(e) =>
                                  void handleManagedRoleChange(u, e.target.value as CloudRole)
                                }
                                aria-label={`Role untuk ${u.displayName}`}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                              >
                                {ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r === 'Siswa' ? 'Murid' : r}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold ${
                                  u.active
                                    ? 'bg-emerald-50 text-[#047857]'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {u.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTarget(u);
                                    setResetPasswordVal(generateStrongPassword());
                                    setShowResetPass(true);
                                  }}
                                  title="Reset kata sandi"
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-amber-50 hover:border-amber-200 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Reset Sandi</span>
                                </button>

                                {!isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleManagedActive(u)}
                                      title={u.active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                                    >
                                      {u.active ? (
                                        <Ban className="w-3.5 h-3.5 text-amber-600" />
                                      ) : (
                                        <UserCheck className="w-3.5 h-3.5 text-[#059669]" />
                                      )}
                                    </button>

                                    {deleteConfirmId === u.id ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteUser(u.id)}
                                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                                      >
                                        Konfirmasi Hapus
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirmId(u.id)}
                                        title="Hapus akun"
                                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {activeTab === 'google' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                Akun yang masuk via <strong>Masuk dengan Google</strong> otomatis mendapat role{' '}
                <strong>Murid</strong> saat pertama bergabung. Admin dapat menaikkan atau mengubah perannya di sini (kata sandi akun Google dikelola langsung oleh Google).
              </div>

              {googleUsers.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 text-xs text-slate-500 text-center">
                  Belum ada profil akun Google yang dimuat (masuk dengan Google Admin untuk menyinkronkan daftar profil Cloud Firestore).
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {googleUsers.map((gu) => (
                    <div
                      key={gu.uid}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{gu.displayName}</p>
                        <p className="text-slate-500">
                          {gu.className} · {gu.major} · <span className="font-mono">{gu.uid}</span>
                        </p>
                      </div>
                      <select
                        value={gu.role}
                        onChange={(e) =>
                          void handleGoogleRoleChange(gu, e.target.value as CloudRole)
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r === 'Siswa' ? 'Murid' : r}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
