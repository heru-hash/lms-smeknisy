import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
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
  Download,
  FileSpreadsheet,
  Printer,
  Share2,
  Upload,
  AlertTriangle,
  FileJson,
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
  ImportManagedUserInput,
  ManagedPersistenceInfo,
  ManagedUserItem,
  createManagedUserAdmin,
  deleteManagedUserAdmin,
  importManagedUsersAdmin,
  listManagedUsersWithMetaAdmin,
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

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(raw: string, protectFormula = true): string {
  const str = String(raw ?? '');
  const safe = protectFormula && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatRoleLabel(role: CloudRole): string {
  return role === 'Siswa' ? 'Murid' : role;
}

function normalizeRoleInput(raw: unknown, fallback?: CloudRole): CloudRole | null {
  const val = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!val) return fallback ?? null;
  if (val === 'murid' || val === 'siswa' || val === 'student' || val === 'peserta didik') {
    return 'Siswa';
  }
  if (val === 'guru' || val === 'teacher' || val === 'pendidik' || val === 'guru mapel') {
    return 'Guru';
  }
  if (val === 'wali kelas' || val === 'walikelas' || val === 'walas') {
    return 'Wali Kelas';
  }
  if (val === 'kepala sekolah' || val === 'kepsek' || val === 'principal') {
    return 'Kepala Sekolah';
  }
  if (val === 'admin' || val === 'admin it' || val === 'administrator') {
    return 'Admin';
  }
  return fallback ?? null;
}

function normalizeMajorInput(raw: unknown): SchoolMajor {
  const val = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (val === 'TKJ' || val.includes('KOMPUTER')) return 'TKJ';
  if (val === 'TKR' || val.includes('KENDARAAN') || val.includes('OTOMOTIF')) return 'TKR';
  if (val === 'TITL' || val.includes('LISTRIK')) return 'TITL';
  if (val === 'APHPI' || val.includes('PERIKANAN') || val.includes('IKAN')) return 'APHPi';
  if (val === 'UMUM' || val.includes('STAF') || val.includes('ALL')) return 'UMUM';
  return 'TKJ';
}

interface ExcelPreviewRow extends ImportManagedUserInput {
  hasExplicitRoleInFile: boolean;
  autoPasswordGenerated: boolean;
}

export const AdminUsersModal: React.FC<AdminUsersModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  const { registerDeletedItem } = useToast();
  const [lastDeletedUser, setLastDeletedUser] = useState<ManagedUserItem | null>(null);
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
  const [useManualRoleInput, setUseManualRoleInput] = useState(false);
  const [manualRoleText, setManualRoleText] = useState('Murid');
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

  // Admin password visibility & export/share controls
  const [revealAllPasswords, setRevealAllPasswords] = useState(false);
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Record<string, boolean>>({});
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [exportScope, setExportScope] = useState<'filtered' | 'all' | 'teachers' | 'students'>('filtered');
  const [exportIncludeInactive, setExportIncludeInactive] = useState(false);
  const [persistenceInfo, setPersistenceInfo] = useState<ManagedPersistenceInfo | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const importFileRef = React.useRef<HTMLInputElement | null>(null);

  // Excel template & bulk import state
  const [showExcelImportPanel, setShowExcelImportPanel] = useState(false);
  const [excelDefaultRole, setExcelDefaultRole] = useState<CloudRole>('Siswa');
  const [excelRoleInputText, setExcelRoleInputText] = useState('Murid');
  const [excelRoleMode, setExcelRoleMode] = useState<'fallback' | 'override'>('fallback');
  const [excelPreviewRows, setExcelPreviewRows] = useState<ExcelPreviewRow[]>([]);
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [excelSkippedInfo, setExcelSkippedInfo] = useState<number>(0);
  const excelFileRef = React.useRef<HTMLInputElement | null>(null);

  const loadAllUsers = async () => {
    setIsLoading(true);
    setNotice(null);
    try {
      const result = await listManagedUsersWithMetaAdmin();
      setManagedUsers(result.users);
      setPersistenceInfo(result.persistence);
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
    const resolvedRole = useManualRoleInput ? normalizeRoleInput(manualRoleText) : newRole;
    if (!resolvedRole) {
      setNotice({
        type: 'error',
        text: 'Role tidak dikenali. Pilih atau ketik salah satu: Murid, Guru, Wali Kelas, Kepala Sekolah, atau Admin.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const created = await createManagedUserAdmin({
        username: newUsername.trim(),
        displayName: newDisplayName.trim(),
        role: resolvedRole,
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

  const copyTextWithKey = async (val: string, key: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedCellKey(key);
      setTimeout(() => {
        setCopiedCellKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      setNotice({
        type: 'error',
        text: 'Tidak dapat menyalin ke clipboard browser. Silakan salin manual.',
      });
    }
  };

  const toggleRowPassword = (id: string) => {
    setRevealedPasswordIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const getExportUsers = (): ManagedUserItem[] => {
    let base: ManagedUserItem[];
    if (exportScope === 'filtered') {
      base = filteredManaged;
    } else if (exportScope === 'teachers') {
      base = managedUsers.filter(
        (u) => u.role === 'Guru' || u.role === 'Wali Kelas' || u.role === 'Kepala Sekolah'
      );
    } else if (exportScope === 'students') {
      base = managedUsers.filter((u) => u.role === 'Siswa');
    } else {
      base = managedUsers;
    }
    return exportIncludeInactive ? base : base.filter((u) => u.active);
  };

  const exportUsersList = getExportUsers();
  const exportDateStamp = new Date().toISOString().slice(0, 10);

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (exportUsersList.length === 0) {
      setNotice({ type: 'error', text: 'Tidak ada akun pada kategori ekspor yang dipilih.' });
      return;
    }
    const headers = [
      'No',
      'Nama Lengkap',
      'Role',
      'Kelas / Unit',
      'Jurusan',
      'NISN / NIP',
      'Username Login',
      'Kata Sandi',
      'Status Akun',
      'Wajib Ganti Sandi',
    ];
    const rows = exportUsersList.map((u, idx) => [
      escapeCsvCell(String(idx + 1), false),
      escapeCsvCell(u.displayName),
      escapeCsvCell(formatRoleLabel(u.role)),
      escapeCsvCell(u.className),
      escapeCsvCell(u.major),
      escapeCsvCell(u.nisnOrNip),
      escapeCsvCell(u.username),
      escapeCsvCell(u.adminViewPassword || '(Belum tersimpan - Reset sandi)', false),
      escapeCsvCell(u.active ? 'Aktif' : 'Nonaktif'),
      escapeCsvCell(u.mustChangePassword ? 'Ya' : 'Tidak'),
    ]);

    const csvBody = '\uFEFF' + [headers.map((h) => escapeCsvCell(h)).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const fileName = `daftar-akun-sandi-smkn1sidayu-${exportDateStamp}.csv`;
    triggerDownload(fileName, csvBody, 'text/csv;charset=utf-8;');
    setNotice({
      type: 'success',
      text: `File Excel/CSV berisi ${exportUsersList.length} akun dan kata sandi berhasil diunduh (${fileName}).`,
    });
  };

  const handleExportPrintableCards = () => {
    if (exportUsersList.length === 0) {
      setNotice({ type: 'error', text: 'Tidak ada akun pada kategori ekspor yang dipilih.' });
      return;
    }
    const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cardsHtml = exportUsersList
      .map((u, idx) => {
        const pwdText = u.adminViewPassword
          ? escapeHtml(u.adminViewPassword)
          : '<em>Belum tersimpan (Reset sandi)</em>';
        return `
          <div class="card">
            <div class="card-head">
              <div>
                <div class="school">SMKN 1 SIDAYU GRESIK</div>
                <div class="sub">Kartu Akses Portal Pembelajaran Terpadu</div>
              </div>
              <span class="badge">${escapeHtml(formatRoleLabel(u.role))}</span>
            </div>
            <div class="row"><span class="lbl">No. Urut</span><span class="val">#${idx + 1}</span></div>
            <div class="row"><span class="lbl">Nama Lengkap</span><span class="val"><strong>${escapeHtml(u.displayName)}</strong></span></div>
            <div class="row"><span class="lbl">Kelas / Unit</span><span class="val">${escapeHtml(u.className)} (${escapeHtml(u.major)})</span></div>
            <div class="row"><span class="lbl">NISN / NIP</span><span class="val">${escapeHtml(u.nisnOrNip)}</span></div>
            <div class="cred-box">
              <div class="cred-item"><span>Username</span><code>${escapeHtml(u.username)}</code></div>
              <div class="cred-item"><span>Kata Sandi</span><code>${pwdText}</code></div>
            </div>
            <div class="foot">Portal: ${escapeHtml(portalOrigin || '-')} · ${
              u.mustChangePassword ? 'Segera ganti sandi setelah masuk pertama.' : 'Jaga kerahasiaan akun Anda.'
            }</div>
          </div>`;
      })
      .join('\n');

    const fullHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Kartu Akun LMS SMKN 1 Sidayu (${exportDateStamp})</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
    body { margin: 20px; background: #f8fafc; color: #0f172a; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 18px; padding: 12px 16px; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; }
    .btn { padding: 8px 14px; border-radius: 8px; border: none; background: #059669; color: #fff; font-weight: 700; cursor: pointer; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .card { background: #fff; border: 1px dashed #94a3b8; border-radius: 12px; padding: 14px; page-break-inside: avoid; break-inside: avoid; }
    .card-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 8px; }
    .school { font-size: 12px; font-weight: 800; color: #065f46; letter-spacing: 0.03em; }
    .sub { font-size: 10px; color: #64748b; }
    .badge { font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 6px; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .row { display: flex; justify-content: space-between; font-size: 11px; padding: 2px 0; gap: 8px; }
    .lbl { color: #64748b; }
    .val { color: #0f172a; text-align: right; }
    .cred-box { margin-top: 8px; padding: 8px 10px; background: #f1f5f9; border-radius: 8px; display: grid; gap: 4px; }
    .cred-item { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
    .cred-item span { color: #475569; font-weight: 600; }
    .cred-item code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 700; color: #0f172a; background: #fff; padding: 2px 6px; border-radius: 4px; border: 1px solid #cbd5e1; }
    .foot { margin-top: 8px; font-size: 10px; color: #64748b; }
    @media print {
      body { margin: 8mm; background: #fff; }
      .toolbar { display: none; }
      .grid { gap: 10px; }
    }
    @media (max-width: 700px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Kartu Akun LMS SMKN 1 Sidayu Gresik</strong> (${exportUsersList.length} akun · ${exportDateStamp})
    </div>
    <button class="btn" onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  <div class="grid">
    ${cardsHtml}
  </div>
</body>
</html>`;

    const fileName = `kartu-akun-lms-smkn1sidayu-${exportDateStamp}.html`;
    triggerDownload(fileName, fullHtml, 'text/html;charset=utf-8;');
    setNotice({
      type: 'success',
      text: `Kartu login siap cetak (${exportUsersList.length} akun) berhasil diunduh. Buka file untuk mencetak atau menyimpan sebagai PDF.`,
    });
  };

  const handleCopyShareableText = async () => {
    if (exportUsersList.length === 0) {
      setNotice({ type: 'error', text: 'Tidak ada akun pada kategori ekspor yang dipilih.' });
      return;
    }
    const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const lines = [
      `*DAFTAR AKUN PORTAL PEMBELAJARAN TERPADU*`,
      `*SMKN 1 Sidayu Gresik*`,
      portalOrigin ? `Link Portal: ${portalOrigin}` : '',
      `Tanggal Ekspor: ${exportDateStamp}`,
      `Jumlah Akun: ${exportUsersList.length}`,
      '----------------------------------------',
      ...exportUsersList.map((u, idx) => {
        const pwd = u.adminViewPassword || '(Belum tersimpan - Reset sandi)';
        return [
          `${idx + 1}. *${u.displayName}* (${formatRoleLabel(u.role)})`,
          `   Kelas/Unit : ${u.className} (${u.major})`,
          `   Username   : ${u.username}`,
          `   Kata Sandi : ${pwd}`,
        ].join('\n');
      }),
      '----------------------------------------',
      '_Mohon simpan data login ini dan segera ganti kata sandi setelah masuk pertama kali._',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setNotice({
        type: 'success',
        text: `Daftar ${exportUsersList.length} akun beserta kata sandi berhasil disalin dan siap dibagikan via WhatsApp/Pesan.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Clipboard diblokir browser. Gunakan tombol Unduh Excel/CSV atau Kartu Cetak.',
      });
    }
  };

  const handleExportJsonBackup = () => {
    if (exportUsersList.length === 0) {
      setNotice({ type: 'error', text: 'Tidak ada akun pada kategori ekspor yang dipilih.' });
      return;
    }
    const portableAccounts = exportUsersList
      .filter((u) => typeof u.adminViewPassword === 'string' && u.adminViewPassword.length >= 8)
      .map((u) => ({
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        major: u.major,
        className: u.className,
        nisnOrNip: u.nisnOrNip,
        password: u.adminViewPassword as string,
        active: u.active,
        mustChangePassword: u.mustChangePassword,
      }));

    if (portableAccounts.length === 0) {
      setNotice({
        type: 'error',
        text: 'Belum ada akun dengan kata sandi tersimpan untuk dicadangkan. Reset sandi atau tambah akun terlebih dahulu.',
      });
      return;
    }

    const payload = JSON.stringify(
      {
        school: 'SMKN 1 Sidayu Gresik',
        exportedAt: new Date().toISOString(),
        users: portableAccounts,
      },
      null,
      2
    );
    const fileName = `cadangan-akun-lms-smkn1sidayu-${exportDateStamp}.json`;
    triggerDownload(fileName, payload, 'application/json;charset=utf-8;');
    setNotice({
      type: 'success',
      text: `Cadangan JSON berisi ${portableAccounts.length} akun berhasil diunduh (${fileName}). File ini bisa diimpor ulang di perangkat/deployment mana saja.`,
    });
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    setIsImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const rawList = Array.isArray(parsed)
        ? parsed
        : parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { users?: unknown[] }).users)
        ? (parsed as { users: unknown[] }).users
        : null;

      if (!rawList || rawList.length === 0) {
        throw new Error('Format file cadangan JSON tidak valid atau daftar akun kosong.');
      }

      const validRows: ImportManagedUserInput[] = [];
      let malformedCount = 0;

      for (const item of rawList) {
        if (!item || typeof item !== 'object') {
          malformedCount += 1;
          continue;
        }
        const rec = item as Record<string, unknown>;
        const username = typeof rec.username === 'string' ? rec.username.trim().toLowerCase() : '';
        const displayName = typeof rec.displayName === 'string' ? rec.displayName.trim() : '';
        const password = typeof rec.password === 'string' ? rec.password : '';
        const role = ROLES.includes(rec.role as CloudRole) ? (rec.role as CloudRole) : 'Siswa';
        const major = MAJORS.includes(rec.major as SchoolMajor)
          ? (rec.major as SchoolMajor)
          : 'TKJ';
        const className =
          typeof rec.className === 'string' && rec.className.trim()
            ? rec.className.trim()
            : 'X TKJ 1';
        const nisnOrNip =
          typeof rec.nisnOrNip === 'string' && rec.nisnOrNip.trim()
            ? rec.nisnOrNip.trim()
            : username;

        if (
          username.length < 3 ||
          displayName.length < 2 ||
          password.length < 8 ||
          !/[a-zA-Z]/.test(password) ||
          !/[0-9]/.test(password)
        ) {
          malformedCount += 1;
          continue;
        }

        validRows.push({
          username,
          displayName,
          role,
          major,
          className,
          nisnOrNip,
          password,
          active: rec.active !== false,
          mustChangePassword: rec.mustChangePassword !== false,
        });
      }

      if (validRows.length === 0) {
        throw new Error(
          'Tidak ada data akun yang memenuhi syarat untuk diimpor (pastikan username dan sandi min. 8 huruf & angka).'
        );
      }

      const result = await importManagedUsersAdmin(validRows);
      setManagedUsers(result.users);
      if (result.persistence) {
        setPersistenceInfo(result.persistence);
      }

      const totalSkipped = result.skippedCount + malformedCount;
      setNotice({
        type: 'success',
        text: `Impor selesai: ${result.importedCount} akun berhasil ditambahkan${
          totalSkipped > 0 ? `, ${totalSkipped} dilewati (sudah terdaftar/tidak lengkap)` : ''
        }.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file cadangan JSON.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadExcelTemplate = () => {
    const templateHeaders = [
      'Username_NISN_NIP',
      'Nama_Lengkap',
      'Role',
      'Program_Keahlian',
      'Kelas_Unit',
      'NISN_NIP',
      'Kata_Sandi',
      'Wajib_Ganti_Sandi',
    ];

    const selectedRoleLabel = formatRoleLabel(excelDefaultRole);
    const sampleRows = [
      [
        '0081234501',
        'Contoh Murid 1',
        selectedRoleLabel,
        'TKJ',
        excelDefaultRole === 'Siswa' ? 'X TKJ 1' : `Staf ${selectedRoleLabel}`,
        '0081234501',
        'Sidayu2026!',
        'Ya',
      ],
      [
        '0081234502',
        'Contoh Murid 2',
        'Murid',
        'TKR',
        'X TKR 1',
        '0081234502',
        'Sidayu2026@',
        'Ya',
      ],
      [
        'guru.contoh1',
        'Contoh Guru Pengampu',
        'Guru',
        'TKJ',
        'Guru Produktif TKJ',
        '198705122015031002',
        'GuruSmk2026!',
        'Ya',
      ],
      [
        'walas.tkj1',
        'Contoh Wali Kelas',
        'Wali Kelas',
        'TKJ',
        'Wali Kelas X TKJ 1',
        '199004182019032005',
        'WalasSmk2026!',
        'Ya',
      ],
    ];

    const guideRows = [
      ['PANDUAN PENGISIAN TEMPLATE AKUN LMS SMKN 1 SIDAYU GRESIK'],
      [''],
      ['Kolom', 'Wajib', 'Keterangan & Pilihan Valid'],
      ['Username_NISN_NIP', 'Ya', 'Minimal 3 karakter (huruf kecil, angka, titik, -, _, @). Contoh: NISN murid atau username guru.'],
      ['Nama_Lengkap', 'Ya', 'Nama lengkap pengguna minimal 2 karakter.'],
      ['Role', 'Opsional*', 'Isi salah satu: Murid, Guru, Wali Kelas, Kepala Sekolah, Admin. Jika kosong, mengikuti Input Role di aplikasi.'],
      ['Program_Keahlian', 'Opsional', 'Isi salah satu: TKJ, TKR, TITL, APHPi, UMUM (default: TKJ).'],
      ['Kelas_Unit', 'Opsional', 'Contoh: X TKJ 1, XI TKR 2, Staf Guru, Kepala Sekolah.'],
      ['NISN_NIP', 'Opsional', 'Nomor induk murid/guru. Jika kosong, otomatis menyamakan Username.'],
      ['Kata_Sandi', 'Opsional*', 'Min. 8 karakter kombinasi huruf & angka. Jika dikosongkan, sistem membuatkan sandi acak yang aman secara otomatis.'],
      ['Wajib_Ganti_Sandi', 'Opsional', 'Isi "Ya" (wajib ganti sandi saat login pertama) atau "Tidak" (default: Ya).'],
    ];

    const wb = XLSX.utils.book_new();
    const wsUsers = XLSX.utils.aoa_to_sheet([templateHeaders, ...sampleRows]);
    wsUsers['!cols'] = [
      { wch: 22 },
      { wch: 26 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsUsers, 'Template_Tambah_User');

    const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');

    const fileName = 'template-tambah-user-smkn1sidayu.xlsx';
    XLSX.writeFile(wb, fileName);
    setNotice({
      type: 'success',
      text: `Template Excel "${fileName}" berhasil diunduh. Isi data user lalu unggah kembali di panel ini.`,
    });
  };

  const handleSelectExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setNotice({
        type: 'error',
        text: 'Ukuran file Excel maksimal 5 MB.',
      });
      return;
    }

    setNotice(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        throw new Error('File Excel tidak memiliki lembar kerja (sheet).');
      }
      const ws = wb.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      if (!rawRows || rawRows.length === 0) {
        throw new Error('Tidak ada baris data pada file Excel yang dipilih.');
      }

      const pickCol = (row: Record<string, unknown>, candidates: string[]): unknown => {
        for (const key of Object.keys(row)) {
          const normalizedKey = key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (candidates.includes(normalizedKey)) {
            return row[key];
          }
        }
        return '';
      };

      const parsedRows: ExcelPreviewRow[] = [];
      let skippedInvalid = 0;

      for (const row of rawRows.slice(0, 500)) {
        const rawUsername = pickCol(row, [
          'usernamenisnnip',
          'username',
          'akun',
          'user',
          'email',
          'nisn',
        ]);
        const rawName = pickCol(row, ['namalengkap', 'nama', 'displayname', 'name']);
        const rawRole = pickCol(row, ['role', 'peran', 'jabatan', 'hakakses']);
        const rawMajor = pickCol(row, ['programkeahlian', 'jurusan', 'major', 'keahlian']);
        const rawClass = pickCol(row, ['kelasunit', 'kelas', 'classname', 'unit', 'rombel']);
        const rawNisn = pickCol(row, ['nisnnip', 'nisn', 'nip', 'nomorinduk']);
        const rawPassword = pickCol(row, ['katasandi', 'password', 'sandi', 'pass']);
        const rawMustChange = pickCol(row, [
          'wajibgantisandi',
          'mustchangepassword',
          'gantisandi',
        ]);

        const username = String(rawUsername ?? '')
          .trim()
          .toLowerCase();
        const displayName = String(rawName ?? '').trim();

        if (!username && !displayName) {
          continue;
        }
        if (!/^[a-z0-9._@-]{3,80}$/.test(username) || displayName.length < 2) {
          skippedInvalid += 1;
          continue;
        }

        const explicitRole = normalizeRoleInput(rawRole);
        const finalRole =
          excelRoleMode === 'override'
            ? excelDefaultRole
            : explicitRole || excelDefaultRole;

        const major = normalizeMajorInput(rawMajor);
        const classNameStr = String(rawClass ?? '').trim();
        const defaultClass =
          finalRole === 'Siswa'
            ? `X ${major === 'UMUM' ? 'TKJ' : major} 1`
            : finalRole === 'Admin'
            ? 'Admin IT'
            : `Staf ${finalRole}`;
        const nisnOrNip = String(rawNisn ?? '').trim() || username;

        const providedPass = String(rawPassword ?? '').trim();
        let password = providedPass;
        let autoPasswordGenerated = false;
        if (!password) {
          password = generateStrongPassword(10);
          autoPasswordGenerated = true;
        } else if (
          password.length < 8 ||
          !/[a-zA-Z]/.test(password) ||
          !/[0-9]/.test(password)
        ) {
          skippedInvalid += 1;
          continue;
        }

        const mustChangeRaw = String(rawMustChange ?? '')
          .trim()
          .toLowerCase();
        const mustChangePassword =
          mustChangeRaw === 'tidak' ||
          mustChangeRaw === 'no' ||
          mustChangeRaw === 'false' ||
          mustChangeRaw === '0'
            ? false
            : true;

        parsedRows.push({
          username,
          displayName: displayName.slice(0, 120),
          role: finalRole,
          major,
          className: (classNameStr || defaultClass).slice(0, 60),
          nisnOrNip: nisnOrNip.slice(0, 40),
          password,
          active: true,
          mustChangePassword,
          hasExplicitRoleInFile: Boolean(explicitRole),
          autoPasswordGenerated,
        });
      }

      if (parsedRows.length === 0) {
        throw new Error(
          'Tidak ada baris valid yang dapat dibaca. Pastikan kolom Username_NISN_NIP dan Nama_Lengkap terisi (sandi min. 8 huruf & angka atau kosongkan).'
        );
      }

      setExcelFileName(file.name);
      setExcelPreviewRows(parsedRows);
      setExcelSkippedInfo(skippedInvalid);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel.',
      });
    }
  };

  const handleExcelRoleSync = (nextRole: CloudRole, nextMode: 'fallback' | 'override') => {
    setExcelDefaultRole(nextRole);
    setExcelRoleInputText(formatRoleLabel(nextRole));
    setExcelRoleMode(nextMode);
    setExcelPreviewRows((prev) =>
      prev.map((row) => ({
        ...row,
        role: nextMode === 'override' || !row.hasExplicitRoleInFile ? nextRole : row.role,
      }))
    );
  };

  const handleConfirmExcelImport = async () => {
    if (excelPreviewRows.length === 0) return;
    setNotice(null);
    setIsImporting(true);
    try {
      const payload: ImportManagedUserInput[] = excelPreviewRows.map((row) => ({
        username: row.username,
        displayName: row.displayName,
        role: row.role,
        major: row.major,
        className: row.className,
        nisnOrNip: row.nisnOrNip,
        password: row.password,
        active: true,
        mustChangePassword: row.mustChangePassword,
      }));
      const result = await importManagedUsersAdmin(payload);
      setManagedUsers(result.users);
      if (result.persistence) {
        setPersistenceInfo(result.persistence);
      }
      const totalSkipped = result.skippedCount + excelSkippedInfo;
      setNotice({
        type: 'success',
        text: `Impor Excel selesai: ${result.importedCount} akun berhasil ditambahkan${
          totalSkipped > 0 ? `, ${totalSkipped} dilewati (username sudah terdaftar/tidak valid)` : ''
        }.`,
      });
      setExcelPreviewRows([]);
      setExcelFileName(null);
      setExcelSkippedInfo(0);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimpor akun dari Excel.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full flex flex-col max-h-[92vh] overflow-hidden">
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

          <div className="flex items-center gap-2 pb-2 flex-wrap">
            <button
              type="button"
              onClick={() => void loadAllUsers()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>

            {activeTab === 'managed' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowExcelImportPanel((prev) => !prev);
                    setShowExportPanel(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    showExcelImportPanel
                      ? 'border-emerald-300 bg-emerald-50 text-[#047857]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Template &amp; Impor Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowExportPanel((prev) => !prev);
                    setShowExcelImportPanel(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    showExportPanel
                      ? 'border-emerald-300 bg-emerald-50 text-[#047857]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Ekspor &amp; Bagikan</span>
                </button>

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
              </>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {persistenceInfo?.mode === 'ephemeral-tmp' && (
            <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5 leading-relaxed">
                <p className="font-bold">
                  Penyimpanan Cloud Lintas Perangkat Belum Terhubung (Mode Sementara Serverless)
                </p>
                <p>
                  Akun baru yang ditambahkan di server tanpa database Redis/KV hanya tersimpan sementara dan tidak akan sinkron ketika dibuka dari perangkat lain. Untuk sinkronisasi permanen lintas HP &amp; komputer di Vercel:
                </p>
                <ol className="list-decimal pl-4 space-y-0.5 font-medium text-amber-900">
                  <li>Buka proyek Anda di Dashboard Vercel lalu masuk ke tab <strong>Storage</strong>.</li>
                  <li>Tambahkan <strong>Upstash Redis / Vercel KV</strong> dan hubungkan ke proyek ini agar variabel <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">KV_REST_API_URL</code> terpasang otomatis.</li>
                  <li>Lakukan <strong>Redeploy</strong> satu kali, atau gunakan fitur <strong>Cadangan (.json)</strong> di menu Ekspor untuk memindahkan akun.</li>
                </ol>
              </div>
            </div>
          )}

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
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block font-semibold text-slate-700">Role *</label>
                        <button
                          type="button"
                          onClick={() => {
                            setUseManualRoleInput((prev) => !prev);
                            setManualRoleText(formatRoleLabel(newRole));
                          }}
                          className="text-[11px] font-semibold text-[#047857] hover:underline cursor-pointer"
                        >
                          {useManualRoleInput ? 'Pilih Dropdown' : 'Ketik Role'}
                        </button>
                      </div>
                      {useManualRoleInput ? (
                        <>
                          <input
                            type="text"
                            required
                            list="admin-user-role-suggestions"
                            value={manualRoleText}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualRoleText(val);
                              const mapped = normalizeRoleInput(val);
                              if (mapped) {
                                setNewRole(mapped);
                                if (mapped !== 'Siswa' && newClassName === 'X TKJ 1') {
                                  setNewClassName(mapped === 'Admin' ? 'Admin IT' : `Staf ${mapped}`);
                                }
                              }
                            }}
                            placeholder="Murid / Guru / Wali Kelas / Kepala Sekolah / Admin"
                            className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-[#059669]"
                          />
                          <datalist id="admin-user-role-suggestions">
                            <option value="Murid" />
                            <option value="Guru" />
                            <option value="Wali Kelas" />
                            <option value="Kepala Sekolah" />
                            <option value="Admin" />
                          </datalist>
                          {manualRoleText.trim().length > 0 && !normalizeRoleInput(manualRoleText) && (
                            <p className="mt-1 text-[11px] font-medium text-amber-700">
                              Gunakan role sekolah: Murid, Guru, Wali Kelas, Kepala Sekolah, atau Admin.
                            </p>
                          )}
                        </>
                      ) : (
                        <select
                          value={newRole}
                          onChange={(e) => {
                            const r = e.target.value as CloudRole;
                            setNewRole(r);
                            setManualRoleText(formatRoleLabel(r));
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
                      )}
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

              {/* Excel Template & Bulk Import Panel */}
              {showExcelImportPanel && (
                <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/45 space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
                        <span>Tambah Banyak User via Template Excel (.xlsx / .csv)</span>
                      </h3>
                      <p className="text-slate-600 mt-0.5">
                        Unduh template Excel resmi, isi daftar akun (NISN/username, nama, kelas, dan role), lalu unggah untuk menambahkan user sekaligus.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExcelImportPanel(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      aria-label="Tutup panel impor Excel"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Step 1: Role Input & Download Template */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end bg-white p-3.5 rounded-xl border border-emerald-200/80">
                    <div className="lg:col-span-5 space-y-1.5">
                      <label className="block font-bold text-slate-800">
                        Input Role Pengguna (Untuk Template / Impor Massal)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          list="excel-role-options"
                          value={excelRoleInputText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setExcelRoleInputText(val);
                            const mapped = normalizeRoleInput(val);
                            if (mapped) {
                              setExcelDefaultRole(mapped);
                              setExcelPreviewRows((prev) =>
                                prev.map((row) => ({
                                  ...row,
                                  role:
                                    excelRoleMode === 'override' || !row.hasExplicitRoleInFile
                                      ? mapped
                                      : row.role,
                                }))
                              );
                            }
                          }}
                          placeholder="Ketik / pilih: Murid, Guru, Wali Kelas..."
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                        />
                        <datalist id="excel-role-options">
                          <option value="Murid" />
                          <option value="Guru" />
                          <option value="Wali Kelas" />
                          <option value="Kepala Sekolah" />
                          <option value="Admin" />
                        </datalist>
                        <select
                          aria-label="Pilih role standar untuk impor Excel"
                          value={excelDefaultRole}
                          onChange={(e) =>
                            handleExcelRoleSync(e.target.value as CloudRole, excelRoleMode)
                          }
                          className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#059669]"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {formatRoleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </div>
                      {excelRoleInputText.trim().length > 0 &&
                        !normalizeRoleInput(excelRoleInputText) && (
                          <p className="text-[11px] font-medium text-amber-700">
                            Role valid: Murid, Guru, Wali Kelas, Kepala Sekolah, atau Admin.
                          </p>
                        )}
                    </div>

                    <div className="lg:col-span-4 space-y-1.5">
                      <label className="block font-semibold text-slate-700">
                        Aturan Kolom Role Saat Impor
                      </label>
                      <select
                        value={excelRoleMode}
                        onChange={(e) =>
                          handleExcelRoleSync(
                            excelDefaultRole,
                            e.target.value as 'fallback' | 'override'
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      >
                        <option value="fallback">
                          Pakai Role di atas jika kolom Role Excel kosong
                        </option>
                        <option value="override">
                          Tetapkan semua baris menjadi {formatRoleLabel(excelDefaultRole)}
                        </option>
                      </select>
                    </div>

                    <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadExcelTemplate}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#047857] font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Template Excel</span>
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Upload Excel File */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="text-slate-700">
                      {excelFileName ? (
                        <span>
                          File terpilih: <strong className="text-slate-900">{excelFileName}</strong> ·{' '}
                          <strong className="text-[#047857]">{excelPreviewRows.length} akun siap diimpor</strong>
                          {excelSkippedInfo > 0 && (
                            <span className="text-amber-700 ml-1.5">
                              ({excelSkippedInfo} baris tidak lengkap dilewati)
                            </span>
                          )}
                        </span>
                      ) : (
                        <span>
                          Mendukung format <strong>.xlsx</strong>, <strong>.xls</strong>, atau <strong>.csv</strong> (maks. 500 user per unggahan; kolom kata sandi kosong dibuatkan otomatis).
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        ref={excelFileRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={(e) => void handleSelectExcelFile(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => excelFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#059669]" />
                        <span>{excelFileName ? 'Ganti File Excel' : 'Unggah File Excel'}</span>
                      </button>

                      {excelPreviewRows.length > 0 && (
                        <button
                          type="button"
                          disabled={isImporting}
                          onClick={() => void handleConfirmExcelImport()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-bold cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>
                            {isImporting
                              ? 'Menyimpan...'
                              : `Tambahkan ${excelPreviewRows.length} User`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step 3: Excel Preview Table */}
                  {excelPreviewRows.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="max-h-56 overflow-y-auto overflow-x-auto">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Username</th>
                              <th className="py-2 px-3">Nama Lengkap</th>
                              <th className="py-2 px-3">Role</th>
                              <th className="py-2 px-3">Kelas / Jurusan</th>
                              <th className="py-2 px-3">Kata Sandi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {excelPreviewRows.slice(0, 50).map((row, idx) => (
                              <tr key={`${row.username}-${idx}`} className="hover:bg-slate-50">
                                <td className="py-1.5 px-3 font-mono text-slate-700">{row.username}</td>
                                <td className="py-1.5 px-3 font-semibold text-slate-900">{row.displayName}</td>
                                <td className="py-1.5 px-3">
                                  <select
                                    aria-label={`Ubah role untuk ${row.displayName}`}
                                    value={row.role}
                                    onChange={(e) => {
                                      const nextRole = e.target.value as CloudRole;
                                      setExcelPreviewRows((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, role: nextRole } : item
                                        )
                                      );
                                    }}
                                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-[#047857]"
                                  >
                                    {ROLES.map((r) => (
                                      <option key={r} value={r}>
                                        {formatRoleLabel(r)}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-1.5 px-3 text-slate-600">
                                  {row.className} · {row.major}
                                </td>
                                <td className="py-1.5 px-3 font-mono text-slate-700">
                                  {row.password}
                                  {row.autoPasswordGenerated && (
                                    <span className="ml-1 text-[10px] text-emerald-700 font-sans">
                                      (otomatis)
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {excelPreviewRows.length > 50 && (
                        <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
                          Menampilkan 50 baris pertama dari total {excelPreviewRows.length} baris yang akan ditambahkan.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Export & Share Credentials Panel */}
              {showExportPanel && (
                <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/45 space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Download className="w-4 h-4 text-[#059669]" />
                        <span>Ekspor Daftar Akun &amp; Kata Sandi untuk Dibagikan</span>
                      </h3>
                      <p className="text-slate-600 mt-0.5">
                        Unduh daftar username dan kata sandi Guru/Murid dalam format Excel/CSV, kartu cetak, atau salin teks siap kirim.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExportPanel(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      aria-label="Tutup panel ekspor"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          { id: 'filtered', label: `Sesuai Filter (${filteredManaged.length})` },
                          { id: 'all', label: `Semua Akun (${managedUsers.length})` },
                          { id: 'teachers', label: 'Khusus Guru & Wali Kelas' },
                          { id: 'students', label: 'Khusus Murid' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExportScope(opt.id)}
                          className={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer transition-colors ${
                            exportScope === opt.id
                              ? 'bg-[#059669] border-[#059669] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={exportIncludeInactive}
                        onChange={(e) => setExportIncludeInactive(e.target.checked)}
                        className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                      />
                      <span>Sertakan akun nonaktif</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-emerald-200/70">
                    <span className="text-slate-700 font-semibold">
                      Siap diekspor: <strong className="text-[#047857]">{exportUsersList.length} akun</strong>
                      {exportUsersList.some((u) => !u.adminViewPassword) && (
                        <span className="text-amber-700 font-normal ml-2">
                          (Akun lama yang belum tersimpan sandinya akan tampil keterangan untuk reset sandi)
                        </span>
                      )}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Unduh Excel / CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportPrintableCards}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Unduh Kartu Cetak / PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyShareableText()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Salin Teks Siap Bagikan</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportJsonBackup}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Unduh Cadangan (.json)</span>
                      </button>

                      <input
                        ref={importFileRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => void handleImportJsonFile(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => importFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-[#047857] font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isImporting ? 'Mengimpor...' : 'Pulihkan / Impor (.json)'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Search, Filter & Password Reveal Toggle */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, username, NISN/NIP, atau kelas..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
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

                  <button
                    type="button"
                    onClick={() => setRevealAllPasswords((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      revealAllPasswords
                        ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {revealAllPasswords ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Sembunyikan Sandi</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Lihat Semua Sandi</span>
                      </>
                    )}
                  </button>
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
                        <th className="py-3 px-3">Kata Sandi</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Aksi Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredManaged.map((u) => {
                        const isSelf = currentUser?.uid === u.id;
                        const hasSavedPassword =
                          typeof u.adminViewPassword === 'string' && u.adminViewPassword.length > 0;
                        const isRowRevealed =
                          revealAllPasswords || Boolean(revealedPasswordIds[u.id]);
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
                              {hasSavedPassword ? (
                                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                                  <span className="font-mono text-[11px] font-semibold text-slate-800 select-all">
                                    {isRowRevealed ? u.adminViewPassword : '••••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleRowPassword(u.id)}
                                    title={isRowRevealed ? 'Sembunyikan sandi' : 'Lihat sandi'}
                                    aria-label={
                                      isRowRevealed
                                        ? `Sembunyikan sandi ${u.displayName}`
                                        : `Lihat sandi ${u.displayName}`
                                    }
                                    className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                                  >
                                    {isRowRevealed ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyTextWithKey(u.adminViewPassword || '', `pwd-${u.id}`)
                                    }
                                    title="Salin kata sandi"
                                    aria-label={`Salin sandi ${u.displayName}`}
                                    className="p-0.5 text-slate-500 hover:text-[#059669] cursor-pointer"
                                  >
                                    {copiedCellKey === `pwd-${u.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span
                                  title="Akun dibuat sebelum fitur lihat sandi aktif. Gunakan tombol Reset Sandi untuk memperbarui agar sandi tampil & dapat diekspor."
                                  className="text-[11px] text-amber-700 font-medium"
                                >
                                  Reset sandi dulu
                                </span>
                              )}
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
