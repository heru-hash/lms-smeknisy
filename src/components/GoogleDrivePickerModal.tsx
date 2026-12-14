import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  DriveFileItem,
  hasWorkspaceSessionToken,
  listDriveFiles,
  uploadFileToDrive,
} from '../services/googleWorkspace';
import { WorkspaceConfirmModal, WorkspaceConfirmRequest } from './WorkspaceConfirmModal';

interface GoogleDrivePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFile: (file: DriveFileItem) => void;
  initialFilter?: 'all' | 'spreadsheets' | 'documents' | 'media';
  title?: string;
  allowUpload?: boolean;
}

export const GoogleDrivePickerModal: React.FC<GoogleDrivePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectFile,
  initialFilter = 'all',
  title = 'Pilih atau Unggah File Google Drive',
  allowUpload = true,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'spreadsheets' | 'documents' | 'media'>(
    initialFilter
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(hasWorkspaceSessionToken());
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<WorkspaceConfirmRequest | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const loadFiles = async (activeFilter = filter, q = searchQuery) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await listDriveFiles({
        filter: activeFilter,
        searchQuery: q,
        pageSize: 25,
      });
      setIsConnected(true);
      setFiles(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat file Google Drive. Pastikan izin akses Google Drive telah diberikan.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setFilter(initialFilter);
    const connected = hasWorkspaceSessionToken();
    setIsConnected(connected);
    if (connected) {
      void loadFiles(initialFilter, '');
    }
  }, [isOpen, initialFilter]);

  if (!isOpen) return null;

  const handleConfirmUpload = async () => {
    if (!pendingUploadFile) return;
    setIsUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadFileToDrive(pendingUploadFile, 'LMS SMKN 1 Sidayu');
      setConfirmRequest(null);
      setPendingUploadFile(null);
      onSelectFile(uploaded);
      onClose();
    } catch (err) {
      setConfirmRequest(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah file ke Google Drive.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-[#059669]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">
                Terhubung langsung ke Google Drive akun sekolah Anda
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

        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {!isConnected && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700 space-y-1">
                <p className="font-bold text-slate-900">Hubungkan Sesi Google Drive</p>
                <p>
                  Untuk keamanan, akses Google Drive hanya disimpan di memori sesi aktif. Klik tombol di kanan untuk memilih atau mengunggah file Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadFiles(filter, searchQuery)}
                disabled={isLoading}
                className="px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? 'Menghubungkan...' : 'Hubungkan Google Drive'}
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void loadFiles(filter, searchQuery);
                  }
                }}
                placeholder="Cari nama file di Google Drive..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadFiles(filter, searchQuery)}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Muat File</span>
            </button>

            {allowUpload && (
              <>
                <input
                  id="drive-direct-upload-input"
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPendingUploadFile(f);
                      setConfirmRequest({
                        title: 'Unggah File ke Google Drive?',
                        description:
                          'File akan diunggah ke folder "LMS SMKN 1 Sidayu" di Google Drive Anda lalu ditautkan ke LMS.',
                        targetLabel: `${f.name} (${(f.size / 1024).toFixed(1)} KB)`,
                        confirmLabel: 'Unggah ke Drive',
                      });
                    }
                    e.target.value = '';
                  }}
                />
                <label
                  htmlFor="drive-direct-upload-input"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah ke Drive</span>
                </label>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'documents', label: 'PDF & Dokumen' },
              { id: 'spreadsheets', label: 'Google Sheets' },
              { id: 'media', label: 'Gambar & Video' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  const next = item.id as typeof filter;
                  setFilter(next);
                  if (isConnected) void loadFiles(next, searchQuery);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filter === item.id
                    ? 'bg-white text-[#047857] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 text-[#059669] animate-spin" />
              <span>Memuat daftar file dari Google Drive...</span>
            </div>
          ) : files.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 space-y-1">
              <p className="text-sm font-bold text-slate-800">
                {isConnected ? 'Tidak ada file ditemukan' : 'Belum memuat daftar Google Drive'}
              </p>
              <p className="text-xs text-slate-500">
                {isConnected
                  ? 'Coba ubah kata kunci pencarian atau unggah file baru langsung ke Google Drive.'
                  : 'Klik "Hubungkan Google Drive" di atas untuk melihat file Anda.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="p-3.5 bg-white hover:bg-emerald-50/40 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#047857] flex items-center justify-center shrink-0">
                      {file.fileType === 'SHEETS' ? (
                        <FileSpreadsheet className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {file.fileType} · {file.sizeLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFile(file);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Pilih</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <WorkspaceConfirmModal
        request={confirmRequest}
        isLoading={isUploading}
        onConfirm={() => void handleConfirmUpload()}
        onCancel={() => {
          setConfirmRequest(null);
          setPendingUploadFile(null);
        }}
      />
    </div>
  );
};
