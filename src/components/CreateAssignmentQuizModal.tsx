import React, { useState, useRef } from 'react';
import {
  X,
  FileText,
  HelpCircle,
  Plus,
  Trash2,
  Image as ImageIcon,
  CheckSquare,
  Layers,
  ArrowRightLeft,
  Move,
  ToggleLeft,
  Save,
  Send,
  Play,
  Upload,
  ChevronRight,
  ChevronLeft,
  Sliders,
  Check,
  HardDrive,
  Link2,
  AlertTriangle,
} from 'lucide-react';
import { useToast } from './ToastContext';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import type { DriveFileItem } from '../services/googleWorkspace';
import {
  compressImageFileToDataUrl,
  diagramTopologiJaringan,
  getImageFallbackCandidates,
} from '../assets/schoolAssets';

export type AKMQuestionType =
  | 'pilihan_ganda'
  | 'pilihan_ganda_kompleks'
  | 'menjodohkan'
  | 'drag_drop'
  | 'benar_salah';

export interface AKMQuestion {
  id: number;
  type: AKMQuestionType;
  text: string;
  questionImage?: string;
  points: number;
  explanation: string;
  options?: { id: string; text: string; image?: string }[];
  correctOptionId?: string;
  correctOptionIds?: string[];
  matchingPairs?: { left: string; right: string }[];
  dragItems?: { id: string; text: string; targetId: string }[];
  dragTargets?: { id: string; label: string }[];
  statements?: { id: string; statement: string; isTrue: boolean }[];
}

export interface QuizData {
  id: number;
  title: string;
  course: string;
  description: string;
  durationMinutes: number;
  passingGrade: number;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showScoreImmediately: boolean;
  showExplanations: boolean;
  questions: AKMQuestion[];
  status: 'Draf' | 'Terbit';
  type: 'quiz';
}

export interface AssignmentData {
  id: number;
  title: string;
  course: string;
  instructions: string;
  maxScore: number;
  dueDate: string;
  allowLate: boolean;
  status: 'Draf' | 'Terbit';
  type: 'assignment';
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentSize?: string;
}

interface CreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'assignment' | 'quiz';
  currentCourseName?: string;
  onSaveAssignment: (assignment: AssignmentData) => void;
  onSaveQuiz: (quiz: QuizData) => void;
  onTestRunQuiz?: (questions: AKMQuestion[], title: string) => void;
}

const QUESTION_TYPE_LABELS: { id: AKMQuestionType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'pilihan_ganda', label: 'Pilihan Ganda', icon: Layers },
  { id: 'pilihan_ganda_kompleks', label: 'Pilihan Ganda Kompleks', icon: CheckSquare },
  { id: 'menjodohkan', label: 'Menjodohkan', icon: ArrowRightLeft },
  { id: 'drag_drop', label: 'Drag & Drop', icon: Move },
  { id: 'benar_salah', label: 'Benar / Salah', icon: ToggleLeft },
];

export const CreateAssignmentQuizModal: React.FC<CreateModalProps> = ({
  isOpen,
  onClose,
  defaultMode = 'quiz',
  currentCourseName = 'X TKJ 1 - Pemrograman Web',
  onSaveAssignment,
  onSaveQuiz,
  onTestRunQuiz,
}) => {
  const { showToast, registerDeletedItem } = useToast();
  const [activeTab, setActiveTab] = useState<'assignment' | 'quiz'>(defaultMode);

  // Assignment State
  const [asgTitle, setAsgTitle] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('2026-10-24T23:59');
  const [asgMaxScore, setAsgMaxScore] = useState(100);
  const [asgAllowLate, setAsgAllowLate] = useState(true);
  const [asgAttachmentName, setAsgAttachmentName] = useState('');
  const [asgAttachmentUrl, setAsgAttachmentUrl] = useState<string | undefined>(undefined);
  const [asgAttachmentType, setAsgAttachmentType] = useState('');
  const [asgAttachmentSize, setAsgAttachmentSize] = useState('');

  // Quiz State
  const [quizTitle, setQuizTitle] = useState('Asesmen Kompetensi Kejuruan (AKM) CBT');
  const [quizDesc, setQuizDesc] = useState('Standar Evaluasi AKM SMK');
  const [quizDuration, setQuizDuration] = useState(45);
  const [quizPassingGrade, setQuizPassingGrade] = useState(75);
  const [quizMaxAttempts, setQuizMaxAttempts] = useState(1);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [showScoreImmediately, setShowScoreImmediately] = useState(true);
  const [showExplanations, setShowExplanations] = useState(true);

  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [showQuizSettings, setShowQuizSettings] = useState(false);
  const [showAddTypeMenu, setShowAddTypeMenu] = useState(false);

  const [questions, setQuestions] = useState<AKMQuestion[]>([
    {
      id: 1,
      type: 'pilihan_ganda',
      text: 'Perhatikan diagram topologi jaringan komputer di atas. Komponen berlabel [A] yang bertugas menghubungkan dua subnet jaringan yang berbeda adalah...',
      questionImage: diagramTopologiJaringan,
      points: 20,
      explanation: 'Router bekerja pada OSI Layer 3 (Network Layer) untuk merutekan paket data antar subnet berbeda.',
      options: [
        { id: 'A', text: 'Router Gateway L3' },
        { id: 'B', text: 'Hub Pasif 8-Port' },
        { id: 'C', text: 'Kabel UTP Cat 6' },
        { id: 'D', text: 'Access Point Standalone' },
        { id: 'E', text: 'Konektor Modular RJ45' },
      ],
      correctOptionId: 'A',
    },
    {
      id: 2,
      type: 'pilihan_ganda_kompleks',
      text: 'Tentukan semua pernyataan yang benar mengenai fungsi HTML5 dan CSS3 dalam pengembangan web:',
      points: 20,
      explanation: 'HTML5 mengatur struktur konten, sedangkan CSS3 mengatur tampilan visual dan responsivitas.',
      options: [
        { id: 'A', text: 'HTML5 mendefinisikan struktur dan semantik konten web.' },
        { id: 'B', text: 'CSS3 mengatur tata letak visual, warna, dan responsivitas layar.' },
        { id: 'C', text: 'HTML5 bertugas mengeksekusi query database PostgreSQL di server.' },
        { id: 'D', text: 'CSS3 Media Queries menyesuaikan tampilan web di ponsel.' },
      ],
      correctOptionIds: ['A', 'B', 'D'],
    },
    {
      id: 3,
      type: 'menjodohkan',
      text: 'Jodohkan protokol jaringan di kolom kiri dengan nomor port bawaan yang sesuai:',
      points: 20,
      explanation: 'HTTP port 80, HTTPS port 443, SSH port 22, DNS port 53.',
      matchingPairs: [
        { left: 'HTTP (Hypertext Transfer Protocol)', right: 'Port 80' },
        { left: 'HTTPS (HTTP Secure / SSL/TLS)', right: 'Port 443' },
        { left: 'SSH (Secure Shell Remote Login)', right: 'Port 22' },
        { left: 'DNS (Domain Name System)', right: 'Port 53' },
      ],
    },
    {
      id: 4,
      type: 'drag_drop',
      text: 'Tempatkan label komponen arsitektur web berikut ke kotak fungsi yang tepat:',
      points: 20,
      explanation: 'Client mengirim permintaan, Web Server memproses logika, Database menyimpan data.',
      dragTargets: [
        { id: 't1', label: '1. Mengirim permintaan HTTP dari peramban murid' },
        { id: 't2', label: '2. Memproses logika aplikasi dan routing' },
        { id: 't3', label: '3. Menyimpan data akun dan nilai secara permanen' },
      ],
      dragItems: [
        { id: 'item1', text: 'Web Browser (Client)', targetId: 't1' },
        { id: 'item2', text: 'Aplikasi Web Server', targetId: 't2' },
        { id: 'item3', text: 'Database SQL / Spreadsheet', targetId: 't3' },
      ],
    },
    {
      id: 5,
      type: 'benar_salah',
      text: 'Tentukan apakah pernyataan berikut Benar atau Salah terkait keamanan sistem web:',
      points: 20,
      explanation: 'Mode DEBUG harus nonaktif di produksi, kata sandi di-hash, dan CSRF melindungi formulir.',
      statements: [
        { id: 's1', statement: 'Kunci jawaban ujian aman jika dihitung langsung di browser murid.', isTrue: false },
        { id: 's2', statement: 'Kata sandi pengguna wajib disimpan dalam bentuk hash kriptografi.', isTrue: true },
        { id: 's3', statement: 'Mode DEBUG=True hanya digunakan saat pengujian lokal.', isTrue: true },
        { id: 's4', statement: 'Token CSRF melindungi formulir web dari permintaan palsu.', isTrue: true },
      ],
    },
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{ qId: number; optId?: string } | null>(null);
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);
  const [drivePickerContext, setDrivePickerContext] = useState<'assignment' | { qId: number; optId?: string }>('assignment');
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [previewFallbackIdx, setPreviewFallbackIdx] = useState(0);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultMode);
    }
  }, [isOpen, defaultMode]);

  React.useEffect(() => {
    setPreviewFallbackIdx(0);
    setShowImageUrlInput(false);
    setImageUrlDraft('');
  }, [activeQuestionIndex, isOpen]);

  if (!isOpen) return null;

  const createQuestionTemplate = (type: AKMQuestionType, newId: number): AKMQuestion => {
    const base: AKMQuestion = {
      id: newId,
      type,
      text: '',
      points: 20,
      explanation: '',
    };
    if (type === 'pilihan_ganda') {
      return {
        ...base,
        text: 'Tulis pertanyaan pilihan ganda di sini...',
        options: [
          { id: 'A', text: 'Pilihan A' },
          { id: 'B', text: 'Pilihan B' },
          { id: 'C', text: 'Pilihan C' },
          { id: 'D', text: 'Pilihan D' },
          { id: 'E', text: 'Pilihan E' },
        ],
        correctOptionId: 'A',
      };
    }
    if (type === 'pilihan_ganda_kompleks') {
      return {
        ...base,
        text: 'Pilih semua pernyataan yang benar di bawah ini:',
        options: [
          { id: 'A', text: 'Pernyataan 1' },
          { id: 'B', text: 'Pernyataan 2' },
          { id: 'C', text: 'Pernyataan 3' },
          { id: 'D', text: 'Pernyataan 4' },
        ],
        correctOptionIds: ['A'],
      };
    }
    if (type === 'menjodohkan') {
      return {
        ...base,
        text: 'Jodohkan pernyataan di kolom kiri dengan pasangan yang tepat di kolom kanan:',
        matchingPairs: [
          { left: 'Item Kiri 1', right: 'Pasangan Kanan 1' },
          { left: 'Item Kiri 2', right: 'Pasangan Kanan 2' },
        ],
      };
    }
    if (type === 'drag_drop') {
      return {
        ...base,
        text: 'Tempatkan label berikut ke kotak sasaran yang sesuai:',
        dragTargets: [
          { id: 't1', label: 'Kotak Sasaran 1' },
          { id: 't2', label: 'Kotak Sasaran 2' },
        ],
        dragItems: [
          { id: 'i1', text: 'Label 1', targetId: 't1' },
          { id: 'i2', text: 'Label 2', targetId: 't2' },
        ],
      };
    }
    return {
      ...base,
      text: 'Tentukan apakah setiap pernyataan berikut Benar atau Salah:',
      statements: [
        { id: 's1', statement: 'Pernyataan pertama', isTrue: true },
        { id: 's2', statement: 'Pernyataan kedua', isTrue: false },
      ],
    };
  };

  const handleAddQuestion = (type: AKMQuestionType) => {
    const newQ = createQuestionTemplate(type, Date.now());
    const nextList = [...questions, newQ];
    setQuestions(nextList);
    setActiveQuestionIndex(nextList.length - 1);
    setShowAddTypeMenu(false);
    showToast(`Soal nomor ${nextList.length} ditambahkan.`);
  };

  const handleChangeQuestionType = (qId: number, newType: AKMQuestionType) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const template = createQuestionTemplate(newType, q.id);
        return {
          ...template,
          text: q.text || template.text,
          points: q.points,
          explanation: q.explanation,
          questionImage: q.questionImage,
        };
      })
    );
  };

  const handleDeleteQuestion = (qId: number) => {
    if (questions.length <= 1) {
      showToast('Minimal harus ada 1 soal di dalam kuis.', 'warning');
      return;
    }
    const targetIdx = questions.findIndex((q) => q.id === qId);
    const snapshot = targetIdx !== -1 ? questions[targetIdx] : null;
    const filtered = questions.filter((q) => q.id !== qId);
    setQuestions(filtered);
    setActiveQuestionIndex((idx) => Math.max(0, Math.min(idx, filtered.length - 1)));
    if (snapshot) {
      registerDeletedItem({
        category: 'Soal AKM',
        label: snapshot.text.slice(0, 48) || `Soal #${targetIdx + 1}`,
        detail: `Bobot ${snapshot.points} poin`,
        restore: () => {
          setQuestions((prev) => {
            if (prev.some((q) => q.id === snapshot.id)) return prev;
            const next = [...prev];
            const insertAt = Math.min(Math.max(0, targetIdx), next.length);
            next.splice(insertAt, 0, snapshot);
            setActiveQuestionIndex(insertAt);
            return next;
          });
        },
      });
    } else {
      showToast('Soal dihapus.');
    }
  };

  const updateQuestion = (qId: number, patch: Partial<AKMQuestion>) => {
    setQuestions((prev) => prev.map((q) => (q.id === qId ? { ...q, ...patch } : q)));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadTarget) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (!uploadTarget.optId) {
        updateQuestion(uploadTarget.qId, { questionImage: dataUrl });
        setPreviewFallbackIdx(0);
        showToast('Gambar soal berhasil disisipkan.');
      } else {
        setQuestions((prev) =>
          prev.map((q) =>
            q.id === uploadTarget.qId
              ? {
                  ...q,
                  options: q.options?.map((o) =>
                    o.id === uploadTarget.optId ? { ...o, image: dataUrl } : o
                  ),
                }
              : q
          )
        );
        showToast(`Gambar pilihan ${uploadTarget.optId} berhasil disisipkan.`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat berkas gambar.', 'warning');
    } finally {
      setUploadTarget(null);
    }
  };

  const handleApplyQuestionImageUrl = () => {
    const trimmed = imageUrlDraft.trim();
    if (!trimmed) {
      showToast('Tempel tautan gambar atau link Google Drive terlebih dahulu.', 'warning');
      return;
    }
    const candidates = getImageFallbackCandidates(trimmed);
    if (candidates.length === 0) {
      showToast('Tautan gambar tidak valid. Gunakan link https:// atau Google Drive.', 'warning');
      return;
    }
    updateQuestion(currentQ.id, { questionImage: trimmed });
    setPreviewFallbackIdx(0);
    setShowImageUrlInput(false);
    setImageUrlDraft('');
    showToast('Tautan gambar soal berhasil ditambahkan.');
  };

  const handleSave = (status: 'Draf' | 'Terbit') => {
    if (activeTab === 'assignment') {
      if (!asgTitle.trim()) {
        showToast('Mohon isi judul tugas terlebih dahulu.', 'warning');
        return;
      }
      onSaveAssignment({
        id: Date.now(),
        title: asgTitle.trim(),
        course: currentCourseName,
        instructions: asgInstructions.trim() || 'Kerjakan sesuai petunjuk guru.',
        maxScore: Number(asgMaxScore) || 100,
        dueDate: asgDueDate,
        allowLate: asgAllowLate,
        status,
        type: 'assignment',
        attachmentName: asgAttachmentName || undefined,
        attachmentUrl: asgAttachmentUrl,
        attachmentType: asgAttachmentType || undefined,
        attachmentSize: asgAttachmentSize || undefined,
      });
      setAsgTitle('');
      setAsgInstructions('');
      setAsgAttachmentName('');
      setAsgAttachmentUrl(undefined);
      setAsgAttachmentType('');
      setAsgAttachmentSize('');
      onClose();
      return;
    }

    if (!quizTitle.trim()) {
      showToast('Mohon isi judul kuis terlebih dahulu.', 'warning');
      return;
    }
    onSaveQuiz({
      id: Date.now(),
      title: quizTitle.trim(),
      course: currentCourseName,
      description: quizDesc,
      durationMinutes: Number(quizDuration) || 45,
      passingGrade: Number(quizPassingGrade) || 75,
      maxAttempts: Number(quizMaxAttempts) || 1,
      shuffleQuestions,
      shuffleOptions,
      showScoreImmediately,
      showExplanations,
      questions,
      status,
      type: 'quiz',
    });
    onClose();
  };

  const currentQ = questions[activeQuestionIndex] || questions[0];
  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Clean Light Header */}
        <header className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-white">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('quiz')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'quiz' ? 'bg-white text-[#047857] shadow-2xs' : 'text-slate-600'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
                <span>Kuis CBT AKM</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('assignment')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'assignment' ? 'bg-white text-[#047857] shadow-2xs' : 'text-slate-600'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Tugas Praktik</span>
              </button>
            </div>
            <span className="hidden md:inline text-xs text-slate-500 truncate">{currentCourseName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {activeTab === 'quiz' && onTestRunQuiz && (
              <button
                type="button"
                onClick={() => onTestRunQuiz(questions, quizTitle)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#059669]" />
                <span>Uji Coba</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSave('Draf')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Draf</span>
            </button>
            <button
              type="button"
              onClick={() => handleSave('Terbit')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Terbitkan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#F8FAFC] space-y-5">
          {activeTab === 'assignment' ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-w-2xl mx-auto">
              <h2 className="text-base font-bold text-slate-900">Detail Tugas Praktik</h2>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Judul Tugas
                </label>
                <input
                  type="text"
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                  placeholder="Contoh: Praktik 2 · Konfigurasi Router Mikrotik"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Instruksi Pengerjaan
                </label>
                <textarea
                  rows={4}
                  value={asgInstructions}
                  onChange={(e) => setAsgInstructions(e.target.value)}
                  placeholder="Tuliskan langkah kerja atau format pengumpulan yang diharapkan..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Batas Pengumpulan
                  </label>
                  <input
                    type="datetime-local"
                    value={asgDueDate}
                    onChange={(e) => setAsgDueDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Nilai Maksimal
                  </label>
                  <input
                    type="number"
                    value={asgMaxScore}
                    onChange={(e) => setAsgMaxScore(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Lampiran Berkas Tugas / LKPD (Opsional)
                </label>
                <input
                  id="assignment-modal-file"
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const ext = f.name.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toUpperCase() || 'BERKAS';
                      const kb = f.size / 1024;
                      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
                      const objUrl = URL.createObjectURL(f);
                      setAsgAttachmentName(f.name);
                      setAsgAttachmentUrl(objUrl);
                      setAsgAttachmentType(ext);
                      setAsgAttachmentSize(sizeLabel);
                      if (f.size <= 2.5 * 1024 * 1024) {
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setAsgAttachmentUrl(reader.result);
                        };
                        reader.readAsDataURL(f);
                      }
                    }
                    e.target.value = '';
                  }}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    htmlFor="assignment-modal-file"
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                  >
                    <Upload className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>{asgAttachmentName ? 'Ganti file lokal' : 'Pilih dari perangkat'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setDrivePickerContext('assignment');
                      setIsDrivePickerOpen(true);
                    }}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer transition-colors"
                  >
                    <HardDrive className="w-4 h-4 shrink-0" />
                    <span>Pilih / Unggah Google Drive</span>
                  </button>
                </div>
                {asgAttachmentName && (
                  <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                    <span className="font-semibold text-[#047857] truncate">
                      {asgAttachmentName} ({asgAttachmentType} · {asgAttachmentSize})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAsgAttachmentName('');
                        setAsgAttachmentUrl(undefined);
                        setAsgAttachmentType('');
                        setAsgAttachmentSize('');
                      }}
                      className="text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={asgAllowLate}
                  onChange={(e) => setAsgAllowLate(e.target.checked)}
                  className="w-4 h-4 accent-[#059669]"
                />
                <span>Izinkan pengumpulan melewati batas waktu</span>
              </label>
            </div>
          ) : (
            <>
              {/* Quiz Info & Collapsible Settings */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Judul Kuis CBT
                    </label>
                    <input
                      type="text"
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>

                  <div className="flex items-center gap-3 shrink-0 sm:pt-5">
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      {questions.length} Soal · Total {totalPoints} Poin
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuizSettings((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Pengaturan</span>
                    </button>
                  </div>
                </div>

                {showQuizSettings && (
                  <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Durasi (Menit)</label>
                      <input
                        type="number"
                        value={quizDuration}
                        onChange={(e) => setQuizDuration(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">KKM Lulus</label>
                      <input
                        type="number"
                        value={quizPassingGrade}
                        onChange={(e) => setQuizPassingGrade(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Batas Percobaan</label>
                      <input
                        type="number"
                        value={quizMaxAttempts}
                        onChange={(e) => setQuizMaxAttempts(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl tabular-nums"
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shuffleQuestions}
                        onChange={(e) => setShuffleQuestions(e.target.checked)}
                        className="accent-[#059669]"
                      />
                      <span>Acak urutan soal</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showScoreImmediately}
                        onChange={(e) => setShowScoreImmediately(e.target.checked)}
                        className="accent-[#059669]"
                      />
                      <span>Tampilkan nilai langsung</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showExplanations}
                        onChange={(e) => setShowExplanations(e.target.checked)}
                        className="accent-[#059669]"
                      />
                      <span>Tampilkan pembahasan</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Clean Horizontal Question Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {questions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveQuestionIndex(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                        activeQuestionIndex === idx
                          ? 'bg-[#059669] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      Soal {idx + 1}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAddTypeMenu((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Soal</span>
                  </button>

                  {showAddTypeMenu && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-20">
                      {QUESTION_TYPE_LABELS.map((qt) => {
                        const Icon = qt.icon;
                        return (
                          <button
                            key={qt.id}
                            type="button"
                            onClick={() => handleAddQuestion(qt.id)}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#047857] flex items-center gap-2 cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-[#059669]" />
                            <span>{qt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Active Question Editor */}
              {currentQ && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        Soal {activeQuestionIndex + 1} dari {questions.length}
                      </span>
                      <select
                        value={currentQ.type}
                        onChange={(e) =>
                          handleChangeQuestionType(currentQ.id, e.target.value as AKMQuestionType)
                        }
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl text-slate-800"
                      >
                        {QUESTION_TYPE_LABELS.map((qt) => (
                          <option key={qt.id} value={qt.id}>
                            Model: {qt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                        <span>Poin:</span>
                        <input
                          type="number"
                          value={currentQ.points}
                          onChange={(e) =>
                            updateQuestion(currentQ.id, { points: Number(e.target.value) || 0 })
                          }
                          className="w-16 px-2 py-1 text-xs font-bold border border-slate-300 rounded-lg text-center tabular-nums"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(currentQ.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                        title="Hapus soal ini"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Question Text & Optional Stimulus Image */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-semibold text-slate-800">Teks Pertanyaan</label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTarget({ qId: currentQ.id });
                            fileInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{currentQ.questionImage ? 'Ganti Gambar' : 'Unggah Gambar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDrivePickerContext({ qId: currentQ.id });
                            setIsDrivePickerOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <HardDrive className="w-3.5 h-3.5 text-[#059669]" />
                          <span>Dari Drive</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowImageUrlInput((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5 text-[#059669]" />
                          <span>Tempel URL</span>
                        </button>
                      </div>
                    </div>

                    {showImageUrlInput && (
                      <div className="flex flex-col sm:flex-row gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <input
                          type="url"
                          value={imageUrlDraft}
                          onChange={(e) => setImageUrlDraft(e.target.value)}
                          placeholder="Tempel tautan gambar https://... atau link Google Drive"
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#059669]"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleApplyQuestionImageUrl}
                            className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                          >
                            Pakai Gambar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowImageUrlInput(false);
                              setImageUrlDraft('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {currentQ.questionImage && (() => {
                      const candidates = getImageFallbackCandidates(currentQ.questionImage);
                      const activeUrl = candidates[previewFallbackIdx];
                      return (
                        <div className="relative inline-block rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2 max-w-full">
                          {activeUrl ? (
                            <img
                              src={activeUrl}
                              alt="Stimulus soal"
                              referrerPolicy="no-referrer"
                              onError={() => setPreviewFallbackIdx((i) => i + 1)}
                              className="block max-h-56 w-auto max-w-full rounded-lg object-contain bg-white"
                            />
                          ) : (
                            <div className="px-4 py-3 text-xs text-amber-800 bg-amber-50 rounded-lg flex items-center gap-2 pr-8">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>
                                Gambar tidak dapat dimuat dari tautan ini. Silakan unggah ulang dari perangkat atau pastikan izin file Google Drive bersifat publik.
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              updateQuestion(currentQ.id, { questionImage: undefined });
                              setPreviewFallbackIdx(0);
                            }}
                            aria-label="Hapus gambar soal"
                            className="absolute top-3 right-3 p-1 bg-white rounded-full shadow border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })()}

                    <textarea
                      rows={3}
                      value={currentQ.text}
                      onChange={(e) => updateQuestion(currentQ.id, { text: e.target.value })}
                      className="w-full p-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      placeholder="Tuliskan pertanyaan atau wacana soal di sini..."
                    />
                  </div>

                  {/* Type-Specific Answer Editors */}
                  {currentQ.type === 'pilihan_ganda' && (
                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-800">
                        Pilihan Jawaban (Klik huruf untuk menandai kunci jawaban)
                      </p>
                      {(currentQ.options || []).map((opt) => {
                        const isCorrect = currentQ.correctOptionId === opt.id;
                        const optImgUrl = getImageFallbackCandidates(opt.image)[0];
                        return (
                          <div key={opt.id} className="space-y-1.5">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => updateQuestion(currentQ.id, { correctOptionId: opt.id })}
                                className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                                  isCorrect
                                    ? 'bg-[#059669] text-white border-[#059669]'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-emerald-400'
                                }`}
                              >
                                {opt.id}
                              </button>
                              <input
                                type="text"
                                value={opt.text}
                                onChange={(e) =>
                                  updateQuestion(currentQ.id, {
                                    options: currentQ.options?.map((o) =>
                                      o.id === opt.id ? { ...o, text: e.target.value } : o
                                    ),
                                  })
                                }
                                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setUploadTarget({ qId: currentQ.id, optId: opt.id });
                                  fileInputRef.current?.click();
                                }}
                                title={opt.image ? `Ganti gambar pilihan ${opt.id}` : `Sisipkan gambar pilihan ${opt.id}`}
                                className="p-2 rounded-xl border border-slate-200 hover:bg-emerald-50 text-slate-500 hover:text-[#047857] cursor-pointer shrink-0"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </button>
                            </div>
                            {optImgUrl && (
                              <div className="ml-11 relative inline-block rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                                <img
                                  src={optImgUrl}
                                  alt={`Gambar pilihan ${opt.id}`}
                                  referrerPolicy="no-referrer"
                                  className="max-h-28 w-auto rounded object-contain bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(currentQ.id, {
                                      options: currentQ.options?.map((o) =>
                                        o.id === opt.id ? { ...o, image: undefined } : o
                                      ),
                                    })
                                  }
                                  aria-label={`Hapus gambar pilihan ${opt.id}`}
                                  className="absolute top-1 right-1 p-0.5 bg-white rounded-full shadow border border-slate-200 text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentQ.type === 'pilihan_ganda_kompleks' && (
                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-800">
                        Pilihan Jawaban Kompleks (Centang semua jawaban yang benar)
                      </p>
                      {(currentQ.options || []).map((opt) => {
                        const checked = (currentQ.correctOptionIds || []).includes(opt.id);
                        const optImgUrl = getImageFallbackCandidates(opt.image)[0];
                        return (
                          <div key={opt.id} className="space-y-1.5">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const cur = currentQ.correctOptionIds || [];
                                  const next = checked
                                    ? cur.filter((id) => id !== opt.id)
                                    : [...cur, opt.id];
                                  updateQuestion(currentQ.id, { correctOptionIds: next });
                                }}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border cursor-pointer ${
                                  checked
                                    ? 'bg-[#059669] text-white border-[#059669]'
                                    : 'bg-slate-50 text-slate-400 border-slate-300'
                                }`}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <input
                                type="text"
                                value={opt.text}
                                onChange={(e) =>
                                  updateQuestion(currentQ.id, {
                                    options: currentQ.options?.map((o) =>
                                      o.id === opt.id ? { ...o, text: e.target.value } : o
                                    ),
                                  })
                                }
                                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setUploadTarget({ qId: currentQ.id, optId: opt.id });
                                  fileInputRef.current?.click();
                                }}
                                title={opt.image ? `Ganti gambar pilihan ${opt.id}` : `Sisipkan gambar pilihan ${opt.id}`}
                                className="p-2 rounded-xl border border-slate-200 hover:bg-emerald-50 text-slate-500 hover:text-[#047857] cursor-pointer shrink-0"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </button>
                            </div>
                            {optImgUrl && (
                              <div className="ml-11 relative inline-block rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                                <img
                                  src={optImgUrl}
                                  alt={`Gambar pilihan ${opt.id}`}
                                  referrerPolicy="no-referrer"
                                  className="max-h-28 w-auto rounded object-contain bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(currentQ.id, {
                                      options: currentQ.options?.map((o) =>
                                        o.id === opt.id ? { ...o, image: undefined } : o
                                      ),
                                    })
                                  }
                                  aria-label={`Hapus gambar pilihan ${opt.id}`}
                                  className="absolute top-1 right-1 p-0.5 bg-white rounded-full shadow border border-slate-200 text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentQ.type === 'menjodohkan' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-slate-800">Pasangan Menjodohkan</p>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(currentQ.id, {
                              matchingPairs: [
                                ...(currentQ.matchingPairs || []),
                                { left: 'Item baru', right: 'Pasangan baru' },
                              ],
                            })
                          }
                          className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                        >
                          + Tambah Pasangan
                        </button>
                      </div>
                      {(currentQ.matchingPairs || []).map((pair, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={pair.left}
                            onChange={(e) =>
                              updateQuestion(currentQ.id, {
                                matchingPairs: currentQ.matchingPairs?.map((p, i) =>
                                  i === idx ? { ...p, left: e.target.value } : p
                                ),
                              })
                            }
                            placeholder="Kolom Kiri"
                            className="px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                          />
                          <input
                            type="text"
                            value={pair.right}
                            onChange={(e) =>
                              updateQuestion(currentQ.id, {
                                matchingPairs: currentQ.matchingPairs?.map((p, i) =>
                                  i === idx ? { ...p, right: e.target.value } : p
                                ),
                              })
                            }
                            placeholder="Pasangan Kanan"
                            className="px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {currentQ.type === 'drag_drop' && (
                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-800">
                        Pasangan Kotak Sasaran &amp; Label Geser
                      </p>
                      {(currentQ.dragTargets || []).map((tgt, idx) => {
                        const item = (currentQ.dragItems || []).find((it) => it.targetId === tgt.id);
                        return (
                          <div key={tgt.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={tgt.label}
                              onChange={(e) =>
                                updateQuestion(currentQ.id, {
                                  dragTargets: currentQ.dragTargets?.map((t, i) =>
                                    i === idx ? { ...t, label: e.target.value } : t
                                  ),
                                })
                              }
                              placeholder="Kotak Sasaran"
                              className="px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                            />
                            <input
                              type="text"
                              value={item?.text || ''}
                              onChange={(e) =>
                                updateQuestion(currentQ.id, {
                                  dragItems: currentQ.dragItems?.map((it) =>
                                    it.targetId === tgt.id ? { ...it, text: e.target.value } : it
                                  ),
                                })
                              }
                              placeholder="Label Jawaban"
                              className="px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentQ.type === 'benar_salah' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-slate-800">Daftar Pernyataan</p>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(currentQ.id, {
                              statements: [
                                ...(currentQ.statements || []),
                                { id: `s-${Date.now()}`, statement: 'Pernyataan baru', isTrue: true },
                              ],
                            })
                          }
                          className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                        >
                          + Tambah Pernyataan
                        </button>
                      </div>
                      {(currentQ.statements || []).map((st) => (
                        <div key={st.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            value={st.statement}
                            onChange={(e) =>
                              updateQuestion(currentQ.id, {
                                statements: currentQ.statements?.map((s) =>
                                  s.id === st.id ? { ...s, statement: e.target.value } : s
                                ),
                              })
                            }
                            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                          />
                          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(currentQ.id, {
                                  statements: currentQ.statements?.map((s) =>
                                    s.id === st.id ? { ...s, isTrue: true } : s
                                  ),
                                })
                              }
                              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                                st.isTrue ? 'bg-[#059669] text-white' : 'text-slate-600'
                              }`}
                            >
                              Benar
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(currentQ.id, {
                                  statements: currentQ.statements?.map((s) =>
                                    s.id === st.id ? { ...s, isTrue: false } : s
                                  ),
                                })
                              }
                              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                                !st.isTrue ? 'bg-rose-600 text-white' : 'text-slate-600'
                              }`}
                            >
                              Salah
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Explanation */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Pembahasan Singkat (Opsional)
                    </label>
                    <input
                      type="text"
                      value={currentQ.explanation}
                      onChange={(e) => updateQuestion(currentQ.id, { explanation: e.target.value })}
                      placeholder="Penjelasan kunci jawaban untuk ditampilkan setelah ujian selesai..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>

                  {/* Prev / Next Navigation */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={activeQuestionIndex === 0}
                      onClick={() => setActiveQuestionIndex((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Sebelumnya</span>
                    </button>
                    <button
                      type="button"
                      disabled={activeQuestionIndex >= questions.length - 1}
                      onClick={() =>
                        setActiveQuestionIndex((i) => Math.min(questions.length - 1, i + 1))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <span>Berikutnya</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <GoogleDrivePickerModal
        isOpen={isDrivePickerOpen}
        onClose={() => setIsDrivePickerOpen(false)}
        title={
          drivePickerContext === 'assignment'
            ? 'Pilih atau Unggah Berkas Tugas ke Google Drive'
            : 'Pilih atau Unggah Gambar Soal dari Google Drive'
        }
        initialFilter={drivePickerContext === 'assignment' ? 'all' : 'media'}
        onSelectFile={(file: DriveFileItem) => {
          if (drivePickerContext === 'assignment') {
            setAsgAttachmentName(file.name);
            setAsgAttachmentUrl(file.webViewLink || file.previewUrl);
            setAsgAttachmentType(file.fileType || 'DRIVE');
            setAsgAttachmentSize(file.sizeLabel || 'Google Drive');
            showToast(`Berkas "${file.name}" ditautkan dari Google Drive.`);
          } else {
            const driveImageRef = file.previewUrl || file.webViewLink;
            if (!drivePickerContext.optId) {
              updateQuestion(drivePickerContext.qId, { questionImage: driveImageRef });
              setPreviewFallbackIdx(0);
              showToast(`Gambar "${file.name}" disisipkan ke soal.`);
            } else {
              setQuestions((prev) =>
                prev.map((q) =>
                  q.id === drivePickerContext.qId
                    ? {
                        ...q,
                        options: q.options?.map((o) =>
                          o.id === drivePickerContext.optId ? { ...o, image: driveImageRef } : o
                        ),
                      }
                    : q
                )
              );
              showToast(`Gambar "${file.name}" disisipkan ke pilihan ${drivePickerContext.optId}.`);
            }
          }
          setIsDrivePickerOpen(false);
        }}
      />
    </div>
  );
};
