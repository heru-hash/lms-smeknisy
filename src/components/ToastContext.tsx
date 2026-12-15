import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X, RotateCcw, Trash2, History } from 'lucide-react';

export type ToastType = 'success' | 'info' | 'warning';

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ShowToastOptions {
  type?: ToastType;
  action?: ToastAction;
  durationMs?: number;
}

export interface DeletedRecoveryEntry {
  id: string;
  category: string;
  label: string;
  detail?: string;
  deletedAt: string;
  restore: () => void | Promise<void>;
}

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (message: string, typeOrOptions?: ToastType | ShowToastOptions) => void;
  deletedItems: DeletedRecoveryEntry[];
  registerDeletedItem: (
    entry: Omit<DeletedRecoveryEntry, 'id' | 'deletedAt'> & { toastMessage?: string }
  ) => string;
  restoreDeletedItem: (id: string) => Promise<void>;
  dismissDeletedItem: (id: string) => void;
  clearDeletedHistory: () => void;
  isRecoveryModalOpen: boolean;
  setRecoveryModalOpen: (open: boolean) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  deletedItems: [],
  registerDeletedItem: () => '',
  restoreDeletedItem: async () => {},
  dismissDeletedItem: () => {},
  clearDeletedHistory: () => {},
  isRecoveryModalOpen: false,
  setRecoveryModalOpen: () => {},
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [deletedItems, setDeletedItems] = useState<DeletedRecoveryEntry[]>([]);
  const deletedItemsRef = React.useRef<DeletedRecoveryEntry[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [isRecoveryModalOpen, setRecoveryModalOpen] = useState(false);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, typeOrOptions: ToastType | ShowToastOptions = 'success') => {
      const opts: ShowToastOptions =
        typeof typeOrOptions === 'string' ? { type: typeOrOptions } : typeOrOptions;
      const type: ToastType = opts.type || 'success';
      const durationMs = opts.durationMs ?? (opts.action ? 8500 : 3500);
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message, type, action: opts.action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  const restoreDeletedItem = useCallback(
    async (id: string) => {
      const target = deletedItemsRef.current.find((item) => item.id === id);
      if (!target) return;

      setRestoringId(id);
      try {
        await target.restore();
        const next = deletedItemsRef.current.filter((item) => item.id !== id);
        deletedItemsRef.current = next;
        setDeletedItems(next);
        showToast(`${target.category} "${target.label}" berhasil dipulihkan.`, 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : `Gagal memulihkan ${target.category}.`,
          'warning'
        );
      } finally {
        setRestoringId(null);
      }
    },
    [showToast]
  );

  const registerDeletedItem = useCallback(
    (
      entry: Omit<DeletedRecoveryEntry, 'id' | 'deletedAt'> & { toastMessage?: string }
    ): string => {
      const recoveryId = `del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const deletedAt = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const record: DeletedRecoveryEntry = {
        id: recoveryId,
        category: entry.category,
        label: entry.label,
        detail: entry.detail,
        deletedAt,
        restore: entry.restore,
      };
      const next = [record, ...deletedItemsRef.current].slice(0, 20);
      deletedItemsRef.current = next;
      setDeletedItems(next);

      showToast(entry.toastMessage || `${entry.category} "${entry.label}" dihapus.`, {
        type: 'info',
        durationMs: 9000,
        action: {
          label: 'Urungkan',
          onClick: async () => {
            await restoreDeletedItem(recoveryId);
          },
        },
      });
      return recoveryId;
    },
    [restoreDeletedItem, showToast]
  );

  const dismissDeletedItem = useCallback((id: string) => {
    const next = deletedItemsRef.current.filter((item) => item.id !== id);
    deletedItemsRef.current = next;
    setDeletedItems(next);
  }, []);

  const clearDeletedHistory = useCallback(() => {
    deletedItemsRef.current = [];
    setDeletedItems([]);
    setRecoveryModalOpen(false);
  }, []);

  useEffect(() => {
    if (deletedItems.length === 0 && isRecoveryModalOpen) {
      setRecoveryModalOpen(false);
    }
  }, [deletedItems.length, isRecoveryModalOpen]);

  return (
    <ToastContext.Provider
      value={{
        showToast,
        deletedItems,
        registerDeletedItem,
        restoreDeletedItem,
        dismissDeletedItem,
        clearDeletedHistory,
        isRecoveryModalOpen,
        setRecoveryModalOpen,
      }}
    >
      {children}

      {/* Compact Recovery Tray Trigger (visible only when session has recoverable deletions) */}
      {deletedItems.length > 0 && toasts.length === 0 && (
        <div className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] sm:bottom-5 right-3 sm:right-4 z-[90]">
          <button
            type="button"
            onClick={() => setRecoveryModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold shadow-lg border border-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
            <span className="whitespace-nowrap">Pulihkan Terhapus ({deletedItems.length})</span>
          </button>
        </div>
      )}

      {/* Accessible Non-Blocking Toast Stack */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] sm:bottom-4 right-3 sm:right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100%-1.5rem)] sm:w-auto pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all duration-200 ${
              toast.type === 'success'
                ? 'bg-white border-emerald-200 text-slate-800'
                : toast.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
            )}
            {toast.type === 'warning' && (
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            {toast.type === 'info' && <Info className="w-5 h-5 text-sky-600 shrink-0" />}

            <p className="flex-1 leading-snug text-[13px] min-w-0">{toast.message}</p>

            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const act = toast.action;
                  removeToast(toast.id);
                  void act?.onClick();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{toast.action.label}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Tutup pemberitahuan"
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Recovery History Modal */}
      {isRecoveryModalOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden">
            <header className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-[#047857] flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Pemulihan Data Terhapus
                  </h2>
                  <p className="text-xs text-slate-500">
                    Klik Pulihkan untuk mengembalikan data yang terhapus pada sesi ini.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(false)}
                aria-label="Tutup pemulihan"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-5">
              {deletedItems.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Trash2 className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Tidak ada data terhapus baru-baru ini.
                  </p>
                </div>
              ) : (
                deletedItems.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#047857]">
                        {entry.category} · {entry.deletedAt}
                      </p>
                      <p className="text-sm font-bold text-slate-900 truncate">{entry.label}</p>
                      {entry.detail && (
                        <p className="text-xs text-slate-500 truncate mt-0.5">{entry.detail}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={restoringId === entry.id}
                        onClick={() => void restoreDeletedItem(entry.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{restoringId === entry.id ? 'Memulihkan...' : 'Pulihkan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissDeletedItem(entry.id)}
                        aria-label={`Hapus permanen ${entry.label} dari daftar`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <footer className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={clearDeletedHistory}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Bersihkan Riwayat
              </button>
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </footer>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};
