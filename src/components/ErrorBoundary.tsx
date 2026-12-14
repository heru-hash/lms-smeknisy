import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      detail: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Terjadi gangguan saat memproses data aplikasi.';
    let detail = error.message;

    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && parsed.operationType && parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          message = 'Akses database ditolak oleh aturan keamanan.';
          detail = `Operasi ${parsed.operationType} pada koleksi "${parsed.path || '-'}" membutuhkan akun Google terverifikasi dengan hak akses yang sesuai.`;
        } else if (parsed.error.toLowerCase().includes('quota')) {
          message = 'Kuota harian database sementara tercapai.';
          detail = 'Silakan coba beberapa saat lagi atau hubungi Admin IT sekolah.';
        } else {
          message = `Gangguan sinkronisasi database (${parsed.operationType}).`;
          detail = parsed.error;
        }
      }
    } catch {
      // Bukan JSON FirestoreErrorInfo
    }

    return {
      hasError: true,
      message,
      detail,
    };
  }

  componentDidCatch(error: Error) {
    console.error('LMS ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-extrabold text-slate-900">{this.state.message}</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{this.state.detail}</p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '', detail: '' })}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Muat Ulang</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
