import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Check,
  Copy,
  Save,
  Send,
  AlertCircle,
  Database,
  ShieldCheck,
  RefreshCw,
  Zap,
  CheckCircle2,
  X,
  Cloud,
  Users,
  HardDrive,
  ExternalLink,
  FolderPlus,
  Plus,
  Upload,
} from 'lucide-react';
import {
  ApiHealthResponse,
  CloudRole,
  CloudUserProfile,
  fetchApiHealth,
  formatFirestoreErrorMessage,
  listCloudClasses,
  listCloudGrades,
  listCloudPklJournals,
  listUserProfilesForStaff,
  updateUserRoleAsAdmin,
} from '../services/firestoreLms';
import {
  ActiveSpreadsheetMeta,
  LMS_SHEET_DEFINITIONS,
  createLmsSpreadsheet,
  ensureWorkspaceAccessToken,
  extractSpreadsheetId,
  findOrCreateLmsDriveFolder,
  getSpreadsheetMetadata,
  hasWorkspaceSessionToken,
  loadActiveSpreadsheetMeta,
  persistActiveSpreadsheetMeta,
  syncSheetTabRows,
} from '../services/googleWorkspace';
import { WorkspaceConfirmModal, WorkspaceConfirmRequest } from './WorkspaceConfirmModal';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { isValidAppsScriptUrl, setAppsScriptUrl } from '../services/appsScriptSync';

interface GoogleAppsScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudUser?: CloudUserProfile | null;
}

export const GoogleAppsScriptModal: React.FC<GoogleAppsScriptModalProps> = ({
  isOpen,
  onClose,
  cloudUser,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'workspace' | 'cloud' | 'appsscript'>(
    'workspace'
  );
  const [scriptUrl, setScriptUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState<string>('');
  const [apiHealth, setApiHealth] = useState<ApiHealthResponse | null>(null);
  const [isCheckingApi, setIsCheckingApi] = useState(false);
  const [registeredUsers, setRegisteredUsers] = useState<CloudUserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [roleNotice, setRoleNotice] = useState<string | null>(null);

  // Direct Google Workspace (Drive & Sheets OAuth) state
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(
    hasWorkspaceSessionToken()
  );
  const [activeSheetMeta, setActiveSheetMeta] = useState<ActiveSpreadsheetMeta | null>(null);
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [sheetTabNames, setSheetTabNames] = useState<string[]>([]);
  const [workspaceStatus, setWorkspaceStatus] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [isBusyWorkspace, setIsBusyWorkspace] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerFilter, setPickerFilter] = useState<'all' | 'spreadsheets'>('spreadsheets');
  const [confirmRequest, setConfirmRequest] = useState<WorkspaceConfirmRequest | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<(() => Promise<void>) | null>(
    null
  );

  useEffect(() => {
    const saved = localStorage.getItem('smkn1sidayu_apps_script_url');
    if (saved) {
      setScriptUrl(saved);
    }
  }, []);

  const refreshCloudStatus = async () => {
    setIsCheckingApi(true);
    setWorkspaceConnected(hasWorkspaceSessionToken());
    const [health, sheetMeta] = await Promise.all([
      fetchApiHealth(),
      loadActiveSpreadsheetMeta(false),
    ]);
    setApiHealth(health);
    setActiveSheetMeta(sheetMeta);
    if (sheetMeta?.spreadsheetUrl) {
      setSheetUrlInput(sheetMeta.spreadsheetUrl);
    }
    setIsCheckingApi(false);

    if (
      cloudUser &&
      (cloudUser.role === 'Admin' ||
        cloudUser.role === 'Guru' ||
        cloudUser.role === 'Wali Kelas')
    ) {
      setLoadingUsers(true);
      try {
        const list = await listUserProfilesForStaff(true);
        setRegisteredUsers(list);
      } catch {
        // Ignore if unauthenticated
      } finally {
        setLoadingUsers(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      void refreshCloudStatus();
    }
  }, [isOpen, cloudUser?.uid]);

  const requestConfirmedAction = (
    request: WorkspaceConfirmRequest,
    action: () => Promise<void>
  ) => {
    setConfirmRequest(request);
    setPendingConfirmAction(() => action);
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirmAction) return;
    setIsBusyWorkspace(true);
    setWorkspaceStatus(null);
    try {
      await pendingConfirmAction();
    } catch (err) {
      setWorkspaceStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menjalankan aksi Google Workspace.',
      });
    } finally {
      setIsBusyWorkspace(false);
      setConfirmRequest(null);
      setPendingConfirmAction(null);
    }
  };

  const handleConnectWorkspaceSession = async () => {
    setIsBusyWorkspace(true);
    setWorkspaceStatus(null);
    try {
      await ensureWorkspaceAccessToken();
      setWorkspaceConnected(true);
      setWorkspaceStatus({
        type: 'success',
        text: 'Sesi Google Drive & Google Sheets aktif. Anda siap mengelola file dan spreadsheet.',
      });
    } catch (err) {
      setWorkspaceStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan izin Google Drive & Google Sheets.',
      });
    } finally {
      setIsBusyWorkspace(false);
    }
  };

  const handleCreateNewLmsSpreadsheet = () => {
    requestConfirmedAction(
      {
        title: 'Buat Spreadsheet Database LMS Baru?',
        description:
          'Google Spreadsheet baru akan dibuat di Google Drive Anda lengkap dengan 4 tab resmi (Daftar_Kelas, Nilai_Kuis_AKM, Jurnal_PKL, Data_Siswa) dan header hijau SMKN 1 Sidayu.',
        targetLabel: 'Database LMS SMKN 1 Sidayu Gresik',
        confirmLabel: 'Buat Spreadsheet',
      },
      async () => {
        const created = await createLmsSpreadsheet('Database LMS SMKN 1 Sidayu Gresik');
        setWorkspaceConnected(true);
        await persistActiveSpreadsheetMeta(created, cloudUser?.displayName || 'Admin LMS');
        setActiveSheetMeta(created);
        setSheetUrlInput(created.spreadsheetUrl);
        setSheetTabNames(created.sheetNames);
        setWorkspaceStatus({
          type: 'success',
          text: `Spreadsheet "${created.spreadsheetTitle}" berhasil dibuat dan terhubung.`,
        });
      }
    );
  };

  const handleInspectAndLinkSpreadsheet = async (rawIdOrUrl: string) => {
    const id = extractSpreadsheetId(rawIdOrUrl);
    if (!id) {
      setWorkspaceStatus({
        type: 'error',
        text: 'Format URL atau ID Google Spreadsheet tidak valid.',
      });
      return;
    }
    setIsBusyWorkspace(true);
    setWorkspaceStatus(null);
    try {
      const meta = await getSpreadsheetMetadata(id);
      setWorkspaceConnected(true);
      const nextMeta: ActiveSpreadsheetMeta = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        driveFolderId: activeSheetMeta?.driveFolderId,
        driveFolderName: activeSheetMeta?.driveFolderName,
      };
      await persistActiveSpreadsheetMeta(nextMeta, cloudUser?.displayName || 'Admin LMS');
      setActiveSheetMeta(nextMeta);
      setSheetUrlInput(meta.spreadsheetUrl);
      setSheetTabNames(meta.sheets.map((s) => s.title));
      setWorkspaceStatus({
        type: 'success',
        text: `Terhubung ke "${meta.title}" (${meta.sheets.length} tab ditemukan: ${meta.sheets
          .map((s) => s.title)
          .join(', ')}).`,
      });
    } catch (err) {
      setWorkspaceStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca Google Spreadsheet.',
      });
    } finally {
      setIsBusyWorkspace(false);
    }
  };

  const handleSyncClassesToSheet = () => {
    if (!activeSheetMeta?.spreadsheetId) {
      setWorkspaceStatus({
        type: 'error',
        text: 'Hubungkan atau buat Google Spreadsheet terlebih dahulu.',
      });
      return;
    }
    requestConfirmedAction(
      {
        title: 'Sinkronkan Daftar Kelas ke Google Sheets?',
        description:
          'Data kelas dari Cloud Firestore akan ditulis ke tab "Daftar_Kelas" pada Google Spreadsheet terhubung (mengganti isi tab Daftar_Kelas saat ini).',
        targetLabel: `${activeSheetMeta.spreadsheetTitle} → Tab Daftar_Kelas`,
        confirmLabel: 'Sinkronkan Kelas',
      },
      async () => {
        const classes = await listCloudClasses(true);
        const rows = classes.map((c) => [
          c.id,
          c.className,
          c.title,
          c.major,
          c.teacherName,
          c.studentsCount,
          c.joinCode,
        ]);
        const headers = Array.from(LMS_SHEET_DEFINITIONS[0].headers);
        await syncSheetTabRows(activeSheetMeta.spreadsheetId, 'Daftar_Kelas', headers, rows);
        setWorkspaceStatus({
          type: 'success',
          text: `${rows.length} data kelas berhasil disinkronkan ke tab Daftar_Kelas.`,
        });
      }
    );
  };

  const handleSyncGradesToSheet = () => {
    if (!activeSheetMeta?.spreadsheetId) {
      setWorkspaceStatus({
        type: 'error',
        text: 'Hubungkan atau buat Google Spreadsheet terlebih dahulu.',
      });
      return;
    }
    requestConfirmedAction(
      {
        title: 'Sinkronkan Rekap Nilai AKM ke Google Sheets?',
        description:
          'Data nilai murid dari Cloud Firestore akan ditulis ke tab "Nilai_Kuis_AKM" pada Google Spreadsheet terhubung.',
        targetLabel: `${activeSheetMeta.spreadsheetTitle} → Tab Nilai_Kuis_AKM`,
        confirmLabel: 'Sinkronkan Nilai',
      },
      async () => {
        const isStaff =
          !cloudUser ||
          cloudUser.role === 'Admin' ||
          cloudUser.role === 'Guru' ||
          cloudUser.role === 'Wali Kelas' ||
          cloudUser.role === 'Kepala Sekolah';
        const grades = await listCloudGrades(isStaff, true);
        const timestamp = new Date().toLocaleString('id-ID');
        const rows = grades.map((g) => [
          timestamp,
          g.nisn,
          g.studentName,
          g.courseName,
          g.tugasScore,
          g.kuisScore,
          g.praktikScore,
          g.avgScore,
          g.statusLulus,
        ]);
        const headers = Array.from(LMS_SHEET_DEFINITIONS[1].headers);
        await syncSheetTabRows(activeSheetMeta.spreadsheetId, 'Nilai_Kuis_AKM', headers, rows);
        setWorkspaceStatus({
          type: 'success',
          text: `${rows.length} baris nilai AKM berhasil disinkronkan ke tab Nilai_Kuis_AKM.`,
        });
      }
    );
  };

  const handleSyncPklToSheet = () => {
    if (!activeSheetMeta?.spreadsheetId) {
      setWorkspaceStatus({
        type: 'error',
        text: 'Hubungkan atau buat Google Spreadsheet terlebih dahulu.',
      });
      return;
    }
    requestConfirmedAction(
      {
        title: 'Sinkronkan Jurnal PKL ke Google Sheets?',
        description:
          'Rekap catatan harian PKL murid akan ditulis ke tab "Jurnal_PKL" pada Google Spreadsheet terhubung.',
        targetLabel: `${activeSheetMeta.spreadsheetTitle} → Tab Jurnal_PKL`,
        confirmLabel: 'Sinkronkan Jurnal PKL',
      },
      async () => {
        const isStaff =
          !cloudUser ||
          cloudUser.role === 'Admin' ||
          cloudUser.role === 'Guru' ||
          cloudUser.role === 'Wali Kelas' ||
          cloudUser.role === 'Kepala Sekolah';
        const entries = await listCloudPklJournals(isStaff, true);
        const rows = entries.map((e) => [
          e.date,
          e.nisn,
          e.studentName,
          e.className,
          e.companyName,
          e.division,
          e.attendance,
          e.activities,
          e.status,
        ]);
        const headers = Array.from(LMS_SHEET_DEFINITIONS[2].headers);
        await syncSheetTabRows(activeSheetMeta.spreadsheetId, 'Jurnal_PKL', headers, rows);
        setWorkspaceStatus({
          type: 'success',
          text: `${rows.length} entri Jurnal PKL berhasil disinkronkan ke tab Jurnal_PKL.`,
        });
      }
    );
  };

  const handleSetupDriveFolder = () => {
    requestConfirmedAction(
      {
        title: 'Siapkan Folder LMS di Google Drive?',
        description:
          'Sistem akan memeriksa atau membuat folder "LMS SMKN 1 Sidayu" di Google Drive Anda untuk menyimpan materi ajar dan lampiran tugas.',
        targetLabel: 'Google Drive / LMS SMKN 1 Sidayu',
        confirmLabel: 'Siapkan Folder',
      },
      async () => {
        const folder = await findOrCreateLmsDriveFolder('LMS SMKN 1 Sidayu');
        setWorkspaceConnected(true);
        const nextMeta: ActiveSpreadsheetMeta = {
          spreadsheetId: activeSheetMeta?.spreadsheetId || '',
          spreadsheetTitle: activeSheetMeta?.spreadsheetTitle || '',
          spreadsheetUrl: activeSheetMeta?.spreadsheetUrl || '',
          driveFolderId: folder.id,
          driveFolderName: folder.name,
        };
        if (nextMeta.spreadsheetId) {
          await persistActiveSpreadsheetMeta(nextMeta, cloudUser?.displayName || 'Admin LMS');
        }
        setActiveSheetMeta(nextMeta);
        setWorkspaceStatus({
          type: 'success',
          text: `Folder Google Drive "${folder.name}" siap digunakan.`,
        });
      }
    );
  };

  const handleRoleChange = async (user: CloudUserProfile, nextRole: CloudRole) => {
    try {
      await updateUserRoleAsAdmin(user.uid, nextRole, undefined, undefined, user.displayName);
      setRegisteredUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, role: nextRole } : u))
      );
      setRoleNotice(
        `Peran ${user.displayName} berhasil diperbarui ke ${nextRole === 'Siswa' ? 'Murid' : nextRole}.`
      );
      setTimeout(() => setRoleNotice(null), 3500);
    } catch (err) {
      setRoleNotice(formatFirestoreErrorMessage(err));
    }
  };

  const handleSaveUrl = () => {
    const trimmed = scriptUrl.trim();
    if (trimmed && !isValidAppsScriptUrl(trimmed)) {
      setTestStatus('error');
      setTestMessage(
        'URL tidak valid. Gunakan format resmi https://script.google.com/macros/s/.../exec'
      );
      return;
    }
    setAppsScriptUrl(trimmed);
    setTestStatus('success');
    setTestMessage('URL Google Apps Script berhasil disimpan.');
    setTimeout(() => setTestStatus('idle'), 3000);
  };

  const sampleAppsScriptCode = `// Opsional: Gunakan tab "Google Sheets & Drive" untuk koneksi OAuth langsung tanpa copy-paste script.
function setupDatabaseOtomatis() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log("Gunakan integrasi OAuth langsung di LMS SMKN 1 Sidayu: " + ss.getName());
}`;

  const copyCodeToClipboard = () => {
    navigator.clipboard.writeText(sampleAppsScriptCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleTestConnection = async () => {
    const trimmed = scriptUrl.trim();
    if (!trimmed) {
      setTestStatus('error');
      setTestMessage('Masukkan URL Web App Apps Script terlebih dahulu.');
      return;
    }
    if (!isValidAppsScriptUrl(trimmed)) {
      setTestStatus('error');
      setTestMessage(
        'URL ditolak demi keamanan. Gunakan domain resmi https://script.google.com/macros/s/.../exec'
      );
      return;
    }
    setTestStatus('testing');
    setTestMessage('Menguji koneksi ke Google Apps Script...');
    try {
      const target = trimmed.includes('?') ? `${trimmed}&action=ping` : `${trimmed}?action=ping`;
      const response = await fetch(target, { method: 'GET', mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.status === 'success') {
        setTestStatus('success');
        setTestMessage(`Terhubung dengan ${data.school || 'SMKN 1 Sidayu'} (${data.message})`);
        setAppsScriptUrl(trimmed);
      } else {
        setTestStatus('error');
        setTestMessage(data.message || 'Gagal memverifikasi endpoint.');
      }
    } catch (err: unknown) {
      setTestStatus('error');
      setTestMessage(
        `Gagal terhubung (${err instanceof Error ? err.message : 'periksa hak akses Web App "Anyone"'}).`
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-[#059669]">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Google Drive, Google Sheets &amp; Cloud Database
              </h2>
              <p className="text-xs text-slate-500">
                Gratis 1.000+ user aktif dengan sinkronisasi Google Workspace langsung
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-2 overflow-x-auto bg-slate-50">
          {[
            { id: 'workspace', label: 'Google Sheets & Drive', icon: HardDrive },
            { id: 'cloud', label: 'Cloud & Peran (1.000+ User)', icon: Users },
            { id: 'appsscript', label: 'Apps Script (Opsional)', icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  isActive
                    ? 'border-[#059669] text-[#047857] bg-white rounded-t-xl'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {activeSubTab === 'workspace' && (
            <div className="space-y-5">
              {/* Connection Status Card */}
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#047857]">
                    <Cloud className="w-4 h-4" />
                    <span>
                      Status OAuth Google Workspace:{' '}
                      {workspaceConnected ? 'Aktif di Sesi Ini' : 'Perlu Hubungkan Sesi'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {workspaceConnected
                      ? 'Token akses Google Drive & Google Sheets aktif di memori aman. Anda dapat membuat spreadsheet, memilih file Drive, dan menyinkronkan data.'
                      : 'Klik "Hubungkan Drive & Sheets" untuk memberi izin akses file Drive dan Spreadsheet pada sesi browser ini.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleConnectWorkspaceSession()}
                  disabled={isBusyWorkspace}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusyWorkspace ? 'animate-spin' : ''}`} />
                  <span>{workspaceConnected ? 'Segarkan Izin' : 'Hubungkan Drive & Sheets'}</span>
                </button>
              </div>

              {workspaceStatus && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                    workspaceStatus.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-[#047857]'
                      : workspaceStatus.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {workspaceStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{workspaceStatus.text}</span>
                </div>
              )}

              {/* Connected Google Spreadsheet Section */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Koneksi Google Spreadsheet Resmi Sekolah
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Buat spreadsheet baru otomatis atau pilih spreadsheet yang sudah ada di Google Drive.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPickerFilter('spreadsheets');
                        setIsPickerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Pilih dari Drive</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNewLmsSpreadsheet}
                      disabled={isBusyWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buat Spreadsheet Baru</span>
                    </button>
                  </div>
                </div>

                {activeSheetMeta?.spreadsheetId && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        Terhubung: {activeSheetMeta.spreadsheetTitle}
                      </p>
                      <p className="text-slate-500 font-mono truncate">
                        ID: {activeSheetMeta.spreadsheetId}
                        {sheetTabNames.length > 0 ? ` · Tab: ${sheetTabNames.join(', ')}` : ''}
                      </p>
                    </div>
                    {activeSheetMeta.spreadsheetUrl && (
                      <a
                        href={activeSheetMeta.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-[#047857] font-semibold shrink-0"
                      >
                        <span>Buka Sheets</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sheetUrlInput}
                    onChange={(e) => setSheetUrlInput(e.target.value)}
                    placeholder="Atau tempel URL / ID Google Spreadsheet (https://docs.google.com/spreadsheets/d/...)"
                    className="flex-1 px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleInspectAndLinkSpreadsheet(sheetUrlInput)}
                    disabled={isBusyWorkspace || !sheetUrlInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Hubungkan Spreadsheet</span>
                  </button>
                </div>

                {/* Direct Export / Sync Actions */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    2. Sinkronkan Data Cloud Firestore ke Google Sheets
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSyncClassesToSheet}
                      disabled={isBusyWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Sinkron Daftar Kelas</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncGradesToSheet}
                      disabled={isBusyWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Sinkron Nilai AKM</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncPklToSheet}
                      disabled={isBusyWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Sinkron Jurnal PKL</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Google Drive Folder Integration */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FolderPlus className="w-4 h-4 text-[#059669]" />
                    <span>3. Penyimpanan Berkas Besar Google Drive</span>
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Folder <span className="font-semibold">LMS SMKN 1 Sidayu</span> menyimpan PDF modul, tugas, dan foto PKL agar database Firestore tetap ringan &amp; gratis untuk 1.000+ murid.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSetupDriveFolder}
                    disabled={isBusyWorkspace}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Siapkan Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerFilter('all');
                      setIsPickerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>Jelajah Drive</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'cloud' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#047857] font-bold text-xs">
                    <Database className="w-4 h-4" />
                    <span>Arsitektur Gratis 1.000+ User</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Menggunakan cache lokal IndexedDB + cache memori TTL 90 detik &amp; kueri terbatasi sehingga 1.000+ murid tetap hemat dalam kuota gratis Cloud Firestore Spark.
                  </p>
                  <p className="text-[11px] font-mono text-[#047857]">
                    API: {apiHealth?.apiReady ? 'Aktif (/api/health OK)' : 'Memeriksa...'} ·{' '}
                    {apiHealth?.capacityLabel || '1.000+ murid'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4 text-[#059669]" />
                    <span>Keamanan Akses &amp; Peran</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Akun baru otomatis terdaftar sebagai Murid. Admin IT dapat mempromosikan akun ke Guru, Wali Kelas, Kepala Sekolah, atau Admin secara langsung di bawah ini.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#059669]" />
                  <span>Manajemen Peran Akun Google Terdaftar</span>
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshCloudStatus()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#059669] ${
                      isCheckingApi || loadingUsers ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Segarkan</span>
                </button>
              </div>

              {roleNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#047857]">
                  {roleNotice}
                </div>
              )}

              {!cloudUser ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  Untuk mengelola daftar profil Google Cloud secara langsung, masuk dengan akun{' '}
                  <strong>Google Admin IT</strong> (<span className="font-mono">heru@smanike-gresik.sch.id</span>).
                  Untuk mengelola akun username/NISN/NIP &amp; kata sandi sekolah, gunakan menu{' '}
                  <strong>Kelola User &amp; Role</strong> di header atas.
                </div>
              ) : registeredUsers.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  {loadingUsers
                    ? 'Memuat daftar pengguna Cloud Firestore...'
                    : 'Belum ada pengguna lain yang masuk dengan Google.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {registeredUsers.map((u) => (
                    <div
                      key={u.uid}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{u.displayName}</p>
                        <p className="text-slate-500">
                          {u.className} · {u.major}
                        </p>
                      </div>
                      {cloudUser.role === 'Admin' ? (
                        <select
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u, e.target.value as CloudRole)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                        >
                          <option value="Siswa">Murid</option>
                          <option value="Guru">Guru</option>
                          <option value="Wali Kelas">Wali Kelas</option>
                          <option value="Kepala Sekolah">Kepala Sekolah</option>
                          <option value="Admin">Admin</option>
                        </select>
                      ) : (
                        <span className="font-semibold text-[#047857]">
                          {u.role === 'Siswa' ? 'Murid' : u.role}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSubTab === 'appsscript' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                <p className="font-bold text-slate-900">Mode Cadangan Apps Script (Opsional):</p>
                <p>
                  Disarankan menggunakan tab <strong>Google Sheets &amp; Drive</strong> di sebelah
                  kiri agar tersambung langsung lewat OAuth Google tanpa perlu menyalin skrip. Gunakan
                  kolom di bawah hanya jika sekolah sudah memiliki URL Web App Apps Script.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  URL Web App Google Apps Script
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={scriptUrl}
                    onChange={(e) => setScriptUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveUrl}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan URL</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Uji Koneksi</span>
                </button>
                <button
                  type="button"
                  onClick={copyCodeToClipboard}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Disalin' : 'Salin Contoh Script'}</span>
                </button>
              </div>

              {testStatus !== 'idle' && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                    testStatus === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-[#047857]'
                      : testStatus === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {testStatus === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : testStatus === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <RefreshCw className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                  )}
                  <span>{testMessage}</span>
                </div>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {LMS_SHEET_DEFINITIONS.map((tbl) => (
                  <div
                    key={tbl.title}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <span className="font-mono font-bold text-[#047857]">{tbl.title}</span>
                    <span className="text-slate-600 truncate">{tbl.headers.join(', ')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <GoogleDrivePickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        initialFilter={pickerFilter}
        title={
          pickerFilter === 'spreadsheets'
            ? 'Pilih Google Spreadsheet dari Drive'
            : 'Jelajah File Google Drive LMS'
        }
        allowUpload={pickerFilter !== 'spreadsheets'}
        onSelectFile={(file) => {
          if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
            void handleInspectAndLinkSpreadsheet(file.id);
          } else {
            setWorkspaceStatus({
              type: 'success',
              text: `File "${file.name}" (${file.fileType}) siap diakses di Google Drive.`,
            });
          }
        }}
      />

      <WorkspaceConfirmModal
        request={confirmRequest}
        isLoading={isBusyWorkspace}
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => {
          setConfirmRequest(null);
          setPendingConfirmAction(null);
        }}
      />
    </div>
  );
};
