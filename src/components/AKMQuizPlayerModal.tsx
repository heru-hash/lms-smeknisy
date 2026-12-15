import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Award,
  RotateCcw,
  Check,
  Eye,
  FileSpreadsheet,
  Eraser,
  Maximize2,
  Flag,
  GripVertical,
  HelpCircle,
  Send,
  XCircle,
  LayoutGrid,
  ImageOff,
} from 'lucide-react';
import { AKMQuestion } from './CreateAssignmentQuizModal';
import {
  getImageFallbackCandidates,
  resolveSchoolImageUrl,
} from '../assets/schoolAssets';
import {
  CloudUserProfile,
  gradeAkmViaApi,
  saveCloudGrade,
} from '../services/firestoreLms';
import {
  LMS_SHEET_DEFINITIONS,
  appendSheetRows,
  getSavedSpreadsheetMeta,
} from '../services/googleWorkspace';
import { WorkspaceConfirmModal, WorkspaceConfirmRequest } from './WorkspaceConfirmModal';

interface AKMQuizPlayerProps {
  isOpen: boolean;
  onClose: () => void;
  quizTitle: string;
  courseName: string;
  durationMinutes: number;
  questions: AKMQuestion[];
  cloudUser?: CloudUserProfile | null;
  onGradeRecorded?: (grade: {
    nisn: string;
    name: string;
    course: string;
    tugas: number;
    kuis: number;
    praktik: number;
    avg: number;
  }) => void;
}

type FontScale = 'sm' | 'md' | 'lg';

interface QuestionEvaluation {
  status: 'correct' | 'partial' | 'wrong' | 'unanswered';
  earned: number;
  possible: number;
  userSummary: string;
  correctSummary: string;
}

const QuestionStimulusImage: React.FC<{
  src: string;
  alt?: string;
  onZoom: (resolvedUrl: string) => void;
  compact?: boolean;
}> = ({ src, alt = 'Ilustrasi stimulus soal', onZoom, compact = false }) => {
  const candidates = React.useMemo(() => getImageFallbackCandidates(src), [src]);
  const [fallbackIdx, setFallbackIdx] = useState(0);

  useEffect(() => {
    setFallbackIdx(0);
  }, [src]);

  const activeUrl = candidates[fallbackIdx];

  if (!activeUrl) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center gap-2">
        <ImageOff className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          Gambar soal tidak dapat dimuat. Pastikan tautan gambar valid atau berkas Google Drive sudah dibagikan ke siapa saja yang memiliki tautan.
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col items-center gap-2">
      <div className="relative group w-full flex justify-center">
        <img
          src={activeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFallbackIdx((i) => i + 1)}
          onClick={() => onZoom(activeUrl)}
          className={`block w-auto max-w-full rounded-lg object-contain bg-white cursor-zoom-in ${
            compact ? 'max-h-44' : 'max-h-72'
          }`}
        />
        <button
          type="button"
          onClick={() => onZoom(activeUrl)}
          className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Perbesar Gambar</span>
        </button>
      </div>
    </div>
  );
};

export const AKMQuizPlayerModal: React.FC<AKMQuizPlayerProps> = ({
  isOpen,
  onClose,
  quizTitle,
  courseName,
  durationMinutes = 45,
  questions,
  cloudUser,
  onGradeRecorded,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(durationMinutes * 60);
  const [isFinished, setIsFinished] = useState(false);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);
  const [scoreResult, setScoreResult] = useState<number | null>(null);
  const [pointsSummary, setPointsSummary] = useState<{ earned: number; total: number }>({
    earned: 0,
    total: 0,
  });
  const [showReview, setShowReview] = useState(false);

  const [answers, setAnswers] = useState<{ [key: number]: any }>({});
  const [doubtfulList, setDoubtfulList] = useState<number[]>([]);
  const [activeSelectedChip, setActiveSelectedChip] = useState<string | null>(null);
  const [draggingChip, setDraggingChip] = useState<string | null>(null);
  const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);

  const [fontScale, setFontScale] = useState<FontScale>('md');
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isNavDrawerOpen, setIsNavDrawerOpen] = useState(false);
  const [navFilter, setNavFilter] = useState<'all' | 'unanswered' | 'doubtful'>('all');

  const [sheetConfirmReq, setSheetConfirmReq] = useState<WorkspaceConfirmRequest | null>(null);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [sheetExportNotice, setSheetExportNotice] = useState<string | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const questionScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentIdx(0);
      setTimeLeft(durationMinutes * 60);
      setIsFinished(false);
      setIsSubmittingExam(false);
      setScoreResult(null);
      setPointsSummary({ earned: 0, total: 0 });
      setShowReview(false);
      setActiveSelectedChip(null);
      setDraggingChip(null);
      setDragOverTargetId(null);
      setZoomedImageUrl(null);
      setShowSubmitConfirm(false);
      setShowExitConfirm(false);
      setIsNavDrawerOpen(false);
      setNavFilter('all');
      setSheetExportNotice(null);
    }
  }, [isOpen, durationMinutes]);

  useEffect(() => {
    if (!isOpen || isFinished) return;
    questionScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx, isOpen, isFinished]);

  const isQuestionAnswered = useCallback(
    (q: AKMQuestion, map = answers) => {
      const ans = map[q.id];
      if (ans === undefined || ans === null) return false;
      if (Array.isArray(ans)) return ans.length > 0;
      if (typeof ans === 'object') {
        return Object.values(ans).some((v) => v !== undefined && v !== null && v !== '');
      }
      return String(ans).trim().length > 0;
    },
    [answers]
  );

  const evaluateQuestion = useCallback((q: AKMQuestion, userAns: any): QuestionEvaluation => {
    const qPts = Number(q.points) || 20;
    const hasAnswer =
      userAns !== undefined &&
      userAns !== null &&
      (Array.isArray(userAns)
        ? userAns.length > 0
        : typeof userAns === 'object'
        ? Object.values(userAns).some((v) => v !== undefined && v !== null && v !== '')
        : String(userAns).trim().length > 0);

    if (q.type === 'pilihan_ganda') {
      const correctOpt = (q.options || []).find((o) => o.id === q.correctOptionId);
      const userOpt = (q.options || []).find((o) => o.id === userAns);
      const correctSummary = correctOpt ? `${correctOpt.id}. ${correctOpt.text}` : q.correctOptionId || '-';
      if (!hasAnswer) {
        return {
          status: 'unanswered',
          earned: 0,
          possible: qPts,
          userSummary: 'Belum dijawab',
          correctSummary,
        };
      }
      const ok = userAns === q.correctOptionId;
      return {
        status: ok ? 'correct' : 'wrong',
        earned: ok ? qPts : 0,
        possible: qPts,
        userSummary: userOpt ? `${userOpt.id}. ${userOpt.text}` : String(userAns),
        correctSummary,
      };
    }

    if (q.type === 'pilihan_ganda_kompleks') {
      const correctSet = q.correctOptionIds || [];
      const userSet = Array.isArray(userAns) ? (userAns as string[]) : [];
      const correctSummary = correctSet.join(', ') || '-';
      if (!hasAnswer) {
        return {
          status: 'unanswered',
          earned: 0,
          possible: qPts,
          userSummary: 'Belum dijawab',
          correctSummary,
        };
      }
      const isExact =
        correctSet.length === userSet.length &&
        correctSet.every((val) => userSet.includes(val));
      const matchedCount = userSet.filter((v) => correctSet.includes(v)).length;
      return {
        status: isExact ? 'correct' : matchedCount > 0 ? 'partial' : 'wrong',
        earned: isExact ? qPts : 0,
        possible: qPts,
        userSummary: userSet.join(', '),
        correctSummary,
      };
    }

    if (q.type === 'menjodohkan') {
      const pairs = q.matchingPairs || [];
      const correctSummary = pairs.map((p) => `${p.left} → ${p.right}`).join(' · ');
      if (!hasAnswer) {
        return {
          status: 'unanswered',
          earned: 0,
          possible: qPts,
          userSummary: 'Belum dijawab',
          correctSummary,
        };
      }
      let correctMatches = 0;
      const userParts: string[] = [];
      pairs.forEach((pair, idx) => {
        const picked = userAns?.[idx];
        if (picked === pair.right) correctMatches++;
        if (picked) userParts.push(`${pair.left} → ${picked}`);
      });
      const earned = pairs.length > 0 ? (correctMatches / pairs.length) * qPts : 0;
      return {
        status:
          correctMatches === pairs.length && pairs.length > 0
            ? 'correct'
            : correctMatches > 0
            ? 'partial'
            : 'wrong',
        earned,
        possible: qPts,
        userSummary: userParts.join(' · ') || 'Belum dijawab',
        correctSummary,
      };
    }

    if (q.type === 'drag_drop') {
      const items = q.dragItems || [];
      const targets = q.dragTargets || [];
      const correctSummary = targets
        .map((t) => {
          const match = items.find((i) => i.targetId === t.id);
          return `${t.label} = ${match?.text || '-'}`;
        })
        .join(' · ');
      if (!hasAnswer) {
        return {
          status: 'unanswered',
          earned: 0,
          possible: qPts,
          userSummary: 'Belum dijawab',
          correctSummary,
        };
      }
      let correctTargets = 0;
      const userParts: string[] = [];
      targets.forEach((t) => {
        const expected = items.find((i) => i.targetId === t.id);
        const placed = userAns?.[t.id];
        if (expected && placed === expected.text) correctTargets++;
        if (placed) userParts.push(`${t.label} = ${placed}`);
      });
      const earned = items.length > 0 ? (correctTargets / items.length) * qPts : 0;
      return {
        status:
          correctTargets === items.length && items.length > 0
            ? 'correct'
            : correctTargets > 0
            ? 'partial'
            : 'wrong',
        earned,
        possible: qPts,
        userSummary: userParts.join(' · ') || 'Belum dijawab',
        correctSummary,
      };
    }

    // benar_salah
    const stmts = q.statements || [];
    const correctSummary = stmts
      .map((s) => `${s.statement} (${s.isTrue ? 'Benar' : 'Salah'})`)
      .join(' · ');
    if (!hasAnswer) {
      return {
        status: 'unanswered',
        earned: 0,
        possible: qPts,
        userSummary: 'Belum dijawab',
        correctSummary,
      };
    }
    let correctStmts = 0;
    const userParts: string[] = [];
    stmts.forEach((s) => {
      const picked = userAns?.[s.id];
      if (picked === s.isTrue) correctStmts++;
      if (picked === true || picked === false) {
        userParts.push(`${s.statement} (${picked ? 'Benar' : 'Salah'})`);
      }
    });
    const earned = stmts.length > 0 ? (correctStmts / stmts.length) * qPts : 0;
    return {
      status:
        correctStmts === stmts.length && stmts.length > 0
          ? 'correct'
          : correctStmts > 0
          ? 'partial'
          : 'wrong',
      earned,
      possible: qPts,
      userSummary: userParts.join(' · ') || 'Belum dijawab',
      correctSummary,
    };
  }, []);

  const handleFinishExam = useCallback(async () => {
    if (isSubmittingExam || isFinished) return;
    setIsSubmittingExam(true);
    setShowSubmitConfirm(false);
    setShowExitConfirm(false);

    const currentAnswers = answersRef.current;
    let earnedPoints = 0;
    let totalPossible = 0;

    questions.forEach((q) => {
      const ev = evaluateQuestion(q, currentAnswers[q.id]);
      earnedPoints += ev.earned;
      totalPossible += ev.possible;
    });

    let finalScore = Math.round((earnedPoints / (totalPossible || 1)) * 100);
    let scoreEarned = Math.round(earnedPoints);

    try {
      const apiResult = await gradeAkmViaApi({
        quizTitle,
        courseName,
        questions,
        answers: currentAnswers,
      });
      if (apiResult) {
        finalScore = apiResult.finalScore;
        scoreEarned = apiResult.scoreEarned;
        totalPossible = apiResult.totalPossible;
      }
    } catch {
      // Fallback to local calculation if API unreachable
    }

    setScoreResult(finalScore);
    setPointsSummary({ earned: scoreEarned, total: totalPossible });
    setIsFinished(true);
    setIsSubmittingExam(false);

    const statusLulus: 'TUNTAS' | 'REMIDI' = finalScore >= 75 ? 'TUNTAS' : 'REMIDI';
    const studentName = cloudUser?.displayName || 'Ahmad Fauzi';
    const studentNisn = cloudUser ? `UID-${cloudUser.uid.slice(0, 6)}` : '0074128931';

    if (onGradeRecorded) {
      onGradeRecorded({
        nisn: studentNisn,
        name: studentName,
        course: courseName,
        tugas: finalScore,
        kuis: finalScore,
        praktik: finalScore,
        avg: finalScore,
      });
    }

    if (cloudUser) {
      await saveCloudGrade({
        id: `grd_${Date.now()}`,
        studentUid: cloudUser.uid,
        studentName,
        nisn: studentNisn,
        courseName,
        quizTitle,
        tugasScore: finalScore,
        kuisScore: finalScore,
        praktikScore: finalScore,
        avgScore: finalScore,
        statusLulus,
      });
    }
  }, [
    cloudUser,
    courseName,
    evaluateQuestion,
    isFinished,
    isSubmittingExam,
    onGradeRecorded,
    questions,
    quizTitle,
  ]);

  useEffect(() => {
    if (!isOpen || isFinished) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void handleFinishExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, isFinished, handleFinishExam]);

  // Keyboard shortcuts for smooth CBT navigation
  useEffect(() => {
    if (!isOpen || isFinished) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomedImageUrl) {
          setZoomedImageUrl(null);
          return;
        }
        if (isNavDrawerOpen) {
          setIsNavDrawerOpen(false);
          return;
        }
        if (showSubmitConfirm) {
          setShowSubmitConfirm(false);
          return;
        }
      }
      if (showSubmitConfirm || showExitConfirm || zoomedImageUrl || isNavDrawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    isFinished,
    showSubmitConfirm,
    showExitConfirm,
    zoomedImageUrl,
    isNavDrawerOpen,
    questions.length,
  ]);

  if (!isOpen) return null;

  const currentQ = questions[currentIdx] || questions[0];

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleToggleDoubtful = (qId: number) => {
    setDoubtfulList((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]
    );
  };

  const handleClearCurrentAnswer = (qId: number) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
    setActiveSelectedChip(null);
  };

  const handleAttemptClose = () => {
    if (isFinished || answeredCount === 0) {
      onClose();
      return;
    }
    setShowExitConfirm(true);
  };

  const handleRequestExportQuizToSheet = () => {
    const meta = getSavedSpreadsheetMeta();
    if (!meta?.spreadsheetId) {
      setSheetExportNotice(
        'Belum ada Google Spreadsheet terhubung. Minta Admin/Guru menghubungkan Spreadsheet di menu Drive & Sheets.'
      );
      return;
    }
    setSheetExportNotice(null);
    setSheetConfirmReq({
      title: 'Kirim Nilai AKM ke Google Sheets?',
      description: `Skor akhir Anda (${scoreResult ?? 0}) akan ditambahkan sebagai baris baru ke tab "Nilai_Kuis_AKM".`,
      targetLabel: meta.spreadsheetTitle || meta.spreadsheetId,
      confirmLabel: 'Kirim Nilai',
    });
  };

  const handleConfirmExportQuizToSheet = async () => {
    const meta = getSavedSpreadsheetMeta();
    if (!meta?.spreadsheetId) {
      setSheetConfirmReq(null);
      return;
    }
    setIsExportingSheet(true);
    try {
      const score = scoreResult ?? 0;
      const studentName = cloudUser?.displayName || 'Ahmad Fauzi';
      const studentNisn = cloudUser ? `UID-${cloudUser.uid.slice(0, 6)}` : '0074128931';
      const statusLulus = score >= 75 ? 'TUNTAS' : 'REMIDI';
      const headers = Array.from(LMS_SHEET_DEFINITIONS[1].headers);
      await appendSheetRows(meta.spreadsheetId, 'Nilai_Kuis_AKM', headers, [
        [
          new Date().toLocaleString('id-ID'),
          studentNisn,
          studentName,
          courseName,
          score,
          score,
          score,
          score,
          statusLulus,
        ],
      ]);
      setSheetExportNotice('Nilai AKM berhasil disimpan ke Google Spreadsheet.');
    } catch (err) {
      setSheetExportNotice(
        err instanceof Error ? err.message : 'Gagal mengirim nilai ke Google Spreadsheet.'
      );
    } finally {
      setIsExportingSheet(false);
      setSheetConfirmReq(null);
    }
  };

  const answeredCount = questions.filter((q) => isQuestionAnswered(q)).length;
  const doubtfulCount = doubtfulList.filter((id) => questions.some((q) => q.id === id)).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);
  const progressPercent = Math.round((answeredCount / Math.max(1, questions.length)) * 100);
  const isTimeCritical = timeLeft <= 300; // <= 5 menit

  const getTypeLabel = (type: AKMQuestion['type']) => {
    switch (type) {
      case 'pilihan_ganda':
        return 'Pilihan Ganda';
      case 'pilihan_ganda_kompleks':
        return 'Pilihan Ganda Kompleks';
      case 'menjodohkan':
        return 'Menjodohkan';
      case 'drag_drop':
        return 'Seret & Lepas';
      case 'benar_salah':
        return 'Benar / Salah';
    }
  };

  const questionTextClass =
    fontScale === 'lg'
      ? 'text-base sm:text-lg leading-relaxed'
      : fontScale === 'sm'
      ? 'text-sm leading-relaxed'
      : 'text-[15px] sm:text-base leading-relaxed';

  const firstUnansweredIndex = questions.findIndex((q) => !isQuestionAnswered(q));
  const firstDoubtfulIndex = questions.findIndex((q) => doubtfulList.includes(q.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-xs select-none font-sans">
      <div className="bg-[#F8FAFC] w-full max-w-6xl h-full sm:h-[94vh] sm:rounded-2xl shadow-2xl border-0 sm:border sm:border-slate-200 flex flex-col overflow-hidden relative">
        {/* Clean Header + Slim Progress Bar */}
        <header className="bg-white text-slate-900 border-b border-slate-200 shrink-0">
          <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#047857] truncate">{courseName}</span>
                <span aria-hidden="true">·</span>
                <span className="hidden sm:inline tabular-nums">
                  {answeredCount}/{questions.length} terjawab
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">
                {quizTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {!isFinished && (
                <>
                  {/* Font Scale Accessibility Switcher */}
                  <div
                    className="hidden md:flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200"
                    role="group"
                    aria-label="Ukuran Teks Soal"
                  >
                    {(
                      [
                        { id: 'sm', label: 'A-' },
                        { id: 'md', label: 'A' },
                        { id: 'lg', label: 'A+' },
                      ] as { id: FontScale; label: string }[]
                    ).map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setFontScale(sz.id)}
                        className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          fontScale === sz.id
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>

                  {/* Countdown Timer */}
                  <div
                    className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      isTimeCritical
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <Clock
                      className={`w-4 h-4 shrink-0 ${
                        isTimeCritical ? 'text-amber-600' : 'text-[#059669]'
                      }`}
                    />
                    <span>{formatTime(timeLeft)}</span>
                  </div>

                  {/* Modern On-Demand Peta Soal Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsNavDrawerOpen(true)}
                    aria-expanded={isNavDrawerOpen}
                    aria-label="Buka Peta Navigasi Soal"
                    className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#059669]"
                  >
                    <LayoutGrid className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="hidden sm:inline">Peta Soal</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {currentIdx + 1}/{questions.length}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleAttemptClose}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
                aria-label="Keluar dari Ujian"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!isFinished && (
            <div className="h-1 w-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#059669] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
        </header>

        {/* Exit Confirmation Inline Overlay */}
        {showExitConfirm && !isFinished && (
          <div className="px-4 sm:px-6 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-950 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Anda sudah menjawab {answeredCount} soal. Keluar sekarang akan membatalkan sesi ujian ini.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Lanjutkan Ujian
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Tetap Keluar
              </button>
            </div>
          </div>
        )}

        {isFinished ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-8 bg-[#F8FAFC]">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Diagnostic Score Hero */}
              <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center">
                <div
                  className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-4 ${
                    (scoreResult || 0) >= 75
                      ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                      : 'bg-amber-50 text-amber-600 border border-amber-200'
                  }`}
                >
                  <Award className="w-7 h-7" />
                </div>

                <p className="text-xs font-semibold text-slate-500">
                  Ujian Selesai · {courseName}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1 text-balance">
                  Hasil Asesmen AKM CBT
                </h2>
                <p className="text-sm text-slate-600 mt-1">{quizTitle}</p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-xs text-slate-500 block">Skor Akhir</span>
                    <span
                      className={`text-4xl font-extrabold tabular-nums mt-1 block ${
                        (scoreResult || 0) >= 75 ? 'text-[#059669]' : 'text-amber-600'
                      }`}
                    >
                      {scoreResult}
                    </span>
                    <span className="text-xs font-semibold text-slate-700 mt-1 inline-flex items-center gap-1">
                      {(scoreResult || 0) >= 75 ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                          <span>Tuntas (KKM 75)</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Perlu Remidi (&lt; 75)</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-xs text-slate-500 block">Perolehan Poin</span>
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2 block">
                      {pointsSummary.earned} / {pointsSummary.total}
                    </span>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Bobot total {questions.length} soal AKM
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-xs text-slate-500 block">Soal Terjawab</span>
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2 block">
                      {answeredCount} / {questions.length}
                    </span>
                    <span className="text-xs text-slate-500 mt-1 block">
                      Otomatis tercatat di Buku Nilai
                    </span>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowReview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-[#059669]" />
                    <span>{showReview ? 'Sembunyikan Pembahasan' : 'Lihat Pembahasan Lengkap'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestExportQuizToSheet}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Simpan ke Google Sheets</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setDoubtfulList([]);
                      setIsFinished(false);
                      setShowReview(false);
                      setCurrentIdx(0);
                      setTimeLeft(durationMinutes * 60);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Ulangi Ujian</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                  >
                    Selesai &amp; Tutup
                  </button>
                </div>

                {sheetExportNotice && (
                  <p className="mt-4 text-xs font-semibold text-[#047857] bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 max-w-md mx-auto">
                    {sheetExportNotice}
                  </p>
                )}
              </section>

              {/* Detailed Per-Question Diagnostic Review */}
              {showReview && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-base font-bold text-slate-900">
                      Pembahasan &amp; Koreksi Jawaban
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {questions.length} butir soal
                    </span>
                  </div>

                  {questions.map((q, idx) => {
                    const ev = evaluateQuestion(q, answers[q.id]);
                    return (
                      <article
                        key={q.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            <span className="font-bold text-slate-900 tabular-nums">
                              Soal {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getTypeLabel(q.type)}</span>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                              ev.status === 'correct'
                                ? 'text-[#047857]'
                                : ev.status === 'partial'
                                ? 'text-amber-700'
                                : ev.status === 'unanswered'
                                ? 'text-slate-500'
                                : 'text-rose-600'
                            }`}
                          >
                            {ev.status === 'correct' && <CheckCircle2 className="w-4 h-4" />}
                            {ev.status === 'partial' && <AlertTriangle className="w-4 h-4" />}
                            {ev.status === 'wrong' && <XCircle className="w-4 h-4" />}
                            {ev.status === 'unanswered' && <HelpCircle className="w-4 h-4" />}
                            <span>
                              {ev.status === 'correct'
                                ? 'Benar'
                                : ev.status === 'partial'
                                ? 'Sebagian Benar'
                                : ev.status === 'unanswered'
                                ? 'Tidak Dijawab'
                                : 'Kurang Tepat'}
                              {' · '}
                              {Math.round(ev.earned)}/{ev.possible} poin
                            </span>
                          </span>
                        </div>

                        {q.questionImage && (
                          <QuestionStimulusImage
                            src={q.questionImage}
                            alt={`Ilustrasi soal ${idx + 1}`}
                            onZoom={(resolvedUrl) => setZoomedImageUrl(resolvedUrl)}
                            compact
                          />
                        )}

                        <p className="text-sm font-medium text-slate-900 leading-relaxed">
                          {q.text}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <span className="font-semibold text-slate-500 block mb-1">
                              Jawaban Anda
                            </span>
                            <span className="text-slate-800 font-medium">{ev.userSummary}</span>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                            <span className="font-semibold text-[#047857] block mb-1">
                              Kunci Jawaban
                            </span>
                            <span className="text-slate-900 font-medium">{ev.correctSummary}</span>
                          </div>
                        </div>

                        {q.explanation && (
                          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                            <span className="font-bold text-slate-900">Pembahasan: </span>
                            {q.explanation}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </section>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden relative">
            {/* Full-Width Unobstructed Interactive Question Canvas */}
            <div ref={questionScrollRef} className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 sm:py-7">
              <div className="max-w-4xl mx-auto space-y-4">
                {/* Sleek Non-Intrusive Horizontal Stepper Strip */}
                <nav
                  aria-label="Navigasi cepat nomor soal"
                  className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {questions.map((q, idx) => {
                      const answered = isQuestionAnswered(q);
                      const doubtful = doubtfulList.includes(q.id);
                      const isActive = idx === currentIdx;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setCurrentIdx(idx)}
                          aria-current={isActive ? 'step' : undefined}
                          aria-label={`Soal ${idx + 1}${
                            doubtful
                              ? ' (Ragu-ragu)'
                              : answered
                              ? ' (Sudah dijawab)'
                              : ' (Belum dijawab)'
                          }`}
                          className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums inline-flex items-center justify-center gap-1 shrink-0 focus-visible:outline-2 focus-visible:outline-[#059669] ${
                            isActive
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : doubtful
                              ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                              : answered
                              ? 'bg-emerald-50 border-emerald-300 text-[#047857] hover:bg-emerald-100'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span>{String(idx + 1).padStart(2, '0')}</span>
                          {doubtful ? (
                            <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
                          ) : answered && !isActive ? (
                            <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500 shrink-0 pl-2 border-l border-slate-200 tabular-nums whitespace-nowrap">
                    <span>{answeredCount} terjawab</span>
                    {doubtfulCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-semibold">{doubtfulCount} ragu</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsNavDrawerOpen(true)}
                      className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Lihat Peta
                    </button>
                  </div>
                </nav>

                {/* Primary Question Card */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-6">
                  {/* Clean Editorial Question Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                        Soal {String(currentIdx + 1).padStart(2, '0')} /{' '}
                        {String(questions.length).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-semibold text-[#047857]">
                        {getTypeLabel(currentQ.type)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        Bobot {currentQ.points} poin
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isQuestionAnswered(currentQ) && (
                        <button
                          type="button"
                          onClick={() => handleClearCurrentAnswer(currentQ.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Eraser className="w-3.5 h-3.5" />
                          <span>Reset Jawaban</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleDoubtful(currentQ.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          doubtfulList.includes(currentQ.id)
                            ? 'bg-amber-50 border-amber-300 text-amber-800'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5 text-amber-600" />
                        <span>
                          {doubtfulList.includes(currentQ.id) ? 'Ragu-ragu' : 'Tandai Ragu'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Stimulus Diagram with Click-to-Zoom & Auto-Fallback */}
                  {currentQ.questionImage && (
                    <QuestionStimulusImage
                      src={currentQ.questionImage}
                      alt="Ilustrasi stimulus soal"
                      onZoom={(resolvedUrl) => setZoomedImageUrl(resolvedUrl)}
                    />
                  )}

                  {/* Question Stem */}
                  <p className={`font-medium text-slate-900 ${questionTextClass}`}>
                    {currentQ.text}
                  </p>

                  {/* 1. PILIHAN GANDA */}
                  {currentQ.type === 'pilihan_ganda' && (
                    <div className="space-y-2.5" role="radiogroup" aria-label="Pilihan jawaban">
                      {(currentQ.options || []).map((opt) => {
                        const selected = answers[currentQ.id] === opt.id;
                        const optImgUrl = getImageFallbackCandidates(opt.image)[0];
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [currentQ.id]: opt.id }))
                            }
                            className={`w-full min-h-[54px] p-3.5 sm:p-4 rounded-xl border text-left transition-colors flex items-center gap-3.5 cursor-pointer ${
                              selected
                                ? 'bg-emerald-50/75 border-[#059669] text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 text-slate-700'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 border transition-colors ${
                                selected
                                  ? 'bg-[#059669] text-white border-[#059669]'
                                  : 'bg-slate-50 text-slate-700 border-slate-300'
                              }`}
                            >
                              {opt.id}
                            </span>
                            <div className="flex-1 min-w-0 space-y-2">
                              {opt.text && (
                                <span className="block text-sm sm:text-[15px] font-medium">
                                  {opt.text}
                                </span>
                              )}
                              {optImgUrl && (
                                <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5">
                                  <img
                                    src={optImgUrl}
                                    alt={`Ilustrasi pilihan ${opt.id}`}
                                    referrerPolicy="no-referrer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setZoomedImageUrl(optImgUrl);
                                    }}
                                    className="max-h-32 w-auto rounded object-contain cursor-zoom-in"
                                  />
                                </div>
                              )}
                            </div>
                            {selected && (
                              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. PILIHAN GANDA KOMPLEKS */}
                  {currentQ.type === 'pilihan_ganda_kompleks' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Pilih lebih dari satu pernyataan yang benar.</span>
                        <span className="font-semibold text-[#047857] tabular-nums">
                          {((answers[currentQ.id] as string[]) || []).length} dipilih
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {(currentQ.options || []).map((opt) => {
                          const cur: string[] = answers[currentQ.id] || [];
                          const checked = cur.includes(opt.id);
                          const optImgUrl = getImageFallbackCandidates(opt.image)[0];
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              onClick={() => {
                                const next = checked
                                  ? cur.filter((x) => x !== opt.id)
                                  : [...cur, opt.id];
                                setAnswers((prev) => ({ ...prev, [currentQ.id]: next }));
                              }}
                              className={`w-full min-h-[54px] p-3.5 sm:p-4 rounded-xl border text-left transition-colors flex items-center gap-3.5 cursor-pointer ${
                                checked
                                  ? 'bg-emerald-50/75 border-[#059669] text-slate-900'
                                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 text-slate-700'
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                                  checked
                                    ? 'bg-[#059669] text-white border-[#059669]'
                                    : 'bg-white border-slate-300 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                              <div className="flex-1 min-w-0 space-y-2">
                                {opt.text && (
                                  <span className="block text-sm sm:text-[15px] font-medium">
                                    {opt.text}
                                  </span>
                                )}
                                {optImgUrl && (
                                  <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5">
                                    <img
                                      src={optImgUrl}
                                      alt={`Ilustrasi pilihan ${opt.id}`}
                                      referrerPolicy="no-referrer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setZoomedImageUrl(optImgUrl);
                                      }}
                                      className="max-h-32 w-auto rounded object-contain cursor-zoom-in"
                                    />
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. MENJODOHKAN */}
                  {currentQ.type === 'menjodohkan' && (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-500">
                        Pasangkan setiap item di sisi kiri dengan pilihan yang tepat di sisi kanan.
                      </p>
                      {(currentQ.matchingPairs || []).map((pair, idx) => {
                        const curObj = answers[currentQ.id] || {};
                        const selectedVal = curObj[idx] || '';
                        const allRights = (currentQ.matchingPairs || []).map((p) => p.right);
                        return (
                          <div
                            key={idx}
                            className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              selectedVal
                                ? 'border-emerald-300 bg-emerald-50/40'
                                : 'border-slate-200 bg-slate-50/70'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <span className="text-sm font-semibold text-slate-900">
                                {pair.left}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <ArrowRight className="hidden sm:block w-4 h-4 text-slate-400" />
                              <select
                                value={selectedVal}
                                aria-label={`Pasangan untuk ${pair.left}`}
                                onChange={(e) =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [currentQ.id]: { ...curObj, [idx]: e.target.value },
                                  }))
                                }
                                className="px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-xl min-w-[210px] font-medium text-slate-800 focus:border-[#059669]"
                              >
                                <option value="">-- Pilih pasangan --</option>
                                {allRights.map((r, rIdx) => (
                                  <option key={rIdx} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 4. SERET & LEPAS (REAL DRAG & DROP + TAP-TO-PLACE) */}
                  {currentQ.type === 'drag_drop' && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-500">
                        Seret label ke kotak sasaran di bawah, atau klik label lalu klik kotak tujuan.
                      </p>

                      <div className="flex flex-wrap gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        {(currentQ.dragItems || []).map((item) => {
                          const curObj = answers[currentQ.id] || {};
                          const isPicked = activeSelectedChip === item.text;
                          const isUsed = Object.values(curObj).includes(item.text);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              draggable
                              onDragStart={(e) => {
                                setDraggingChip(item.text);
                                setActiveSelectedChip(item.text);
                                e.dataTransfer.setData('text/plain', item.text);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggingChip(null);
                                setDragOverTargetId(null);
                              }}
                              onClick={() =>
                                setActiveSelectedChip(isPicked ? null : item.text)
                              }
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-grab active:cursor-grabbing transition-colors ${
                                isPicked
                                  ? 'bg-[#059669] text-white border-[#059669]'
                                  : isUsed
                                  ? 'bg-emerald-50 text-[#047857] border-emerald-200'
                                  : 'bg-white text-slate-800 border-slate-300 hover:border-emerald-400'
                              }`}
                            >
                              <GripVertical className="w-3.5 h-3.5 opacity-60 shrink-0" />
                              <span>{item.text}</span>
                              {isUsed && !isPicked && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-2.5">
                        {(currentQ.dragTargets || []).map((tgt) => {
                          const curObj = answers[currentQ.id] || {};
                          const placedText = curObj[tgt.id];
                          const isHoveredDrop = dragOverTargetId === tgt.id;
                          return (
                            <div
                              key={tgt.id}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragOverTargetId(tgt.id);
                              }}
                              onDragLeave={() => setDragOverTargetId(null)}
                              onDrop={(e) => {
                                e.preventDefault();
                                const dropped =
                                  e.dataTransfer.getData('text/plain') || draggingChip;
                                if (dropped) {
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [currentQ.id]: { ...curObj, [tgt.id]: dropped },
                                  }));
                                }
                                setDraggingChip(null);
                                setDragOverTargetId(null);
                                setActiveSelectedChip(null);
                              }}
                              onClick={() => {
                                if (activeSelectedChip) {
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [currentQ.id]: { ...curObj, [tgt.id]: activeSelectedChip },
                                  }));
                                  setActiveSelectedChip(null);
                                }
                              }}
                              className={`w-full p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                isHoveredDrop
                                  ? 'border-[#059669] bg-emerald-50/70'
                                  : placedText
                                  ? 'border-emerald-200 bg-emerald-50/30'
                                  : activeSelectedChip
                                  ? 'border-dashed border-[#059669] bg-emerald-50/20 cursor-pointer'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <span className="text-sm font-medium text-slate-800">
                                {tgt.label}
                              </span>

                              {placedText ? (
                                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-[#047857] shrink-0 self-start sm:self-auto">
                                  <span>{placedText}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const next = { ...curObj };
                                      delete next[tgt.id];
                                      setAnswers((prev) => ({ ...prev, [currentQ.id]: next }));
                                    }}
                                    aria-label={`Lepas ${placedText} dari ${tgt.label}`}
                                    className="p-0.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="px-3 py-1.5 rounded-lg bg-slate-100 border border-dashed border-slate-300 text-xs font-medium text-slate-500 shrink-0 self-start sm:self-auto">
                                  {activeSelectedChip
                                    ? `Klik untuk taruh "${activeSelectedChip}"`
                                    : 'Taruh / lepas label di sini'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 5. BENAR / SALAH */}
                  {currentQ.type === 'benar_salah' && (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                      {(currentQ.statements || []).map((st, sIdx) => {
                        const curObj = answers[currentQ.id] || {};
                        const val = curObj[st.id];
                        return (
                          <div
                            key={st.id}
                            className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="text-xs font-bold text-slate-400 tabular-nums mt-0.5">
                                {sIdx + 1}.
                              </span>
                              <span className="text-sm text-slate-800 font-medium">
                                {st.statement}
                              </span>
                            </div>

                            <div className="flex bg-slate-100 p-1 rounded-xl shrink-0 self-start sm:self-auto">
                              <button
                                type="button"
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [currentQ.id]: { ...curObj, [st.id]: true },
                                  }))
                                }
                                className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                  val === true
                                    ? 'bg-[#059669] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Benar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [currentQ.id]: { ...curObj, [st.id]: false },
                                  }))
                                }
                                className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                  val === false
                                    ? 'bg-rose-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Salah</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Anchored Bottom Navigation Bar (Compact & Unobtrusive) */}
            <div className="px-4 sm:px-8 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                onClick={() => setIsNavDrawerOpen(true)}
                className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="w-4 h-4 text-[#059669] shrink-0" />
                <span className="tabular-nums">
                  Soal {currentIdx + 1}/{questions.length}
                </span>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {currentIdx < questions.length - 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSubmitConfirm(true)}
                      className="hidden md:inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                      <span>Kumpulkan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Berikutnya</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitConfirm(true)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Periksa &amp; Kumpulkan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Modern On-Demand Slide-Over Peta Navigasi Soal Drawer */}
            {isNavDrawerOpen && (
              <div
                className="absolute inset-0 z-20 flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
                onClick={() => setIsNavDrawerOpen(false)}
              >
                <aside
                  role="dialog"
                  aria-modal="true"
                  aria-label="Peta Navigasi Soal"
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col justify-between overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Peta Navigasi Soal</h2>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {answeredCount} terjawab · {doubtfulCount} ragu · {unansweredCount} kosong
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNavDrawerOpen(false)}
                      aria-label="Tutup Peta Navigasi Soal"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {/* Interactive Filter Tabs */}
                    <div
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
                      role="tablist"
                      aria-label="Filter status soal"
                    >
                      {(
                        [
                          { id: 'all', label: `Semua (${questions.length})` },
                          { id: 'unanswered', label: `Kosong (${unansweredCount})` },
                          { id: 'doubtful', label: `Ragu (${doubtfulCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={navFilter === tab.id}
                          onClick={() => setNavFilter(tab.id)}
                          className={`px-2 py-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap truncate tabular-nums ${
                            navFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Responsive Number Grid (Dual-Coded Statuses) */}
                    {(() => {
                      const filteredIndices = questions
                        .map((q, idx) => ({ q, idx }))
                        .filter(({ q }) => {
                          if (navFilter === 'unanswered') return !isQuestionAnswered(q);
                          if (navFilter === 'doubtful') return doubtfulList.includes(q.id);
                          return true;
                        });

                      if (filteredIndices.length === 0) {
                        return (
                          <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
                            {navFilter === 'unanswered'
                              ? 'Semua soal sudah terjawab.'
                              : 'Tidak ada soal yang ditandai ragu-ragu.'}
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-5 gap-2.5">
                          {filteredIndices.map(({ q, idx }) => {
                            const answered = isQuestionAnswered(q);
                            const doubtful = doubtfulList.includes(q.id);
                            const isActive = idx === currentIdx;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => {
                                  setCurrentIdx(idx);
                                  setIsNavDrawerOpen(false);
                                }}
                                aria-label={`Buka Soal ${idx + 1}${
                                  doubtful
                                    ? ' (Ragu-ragu)'
                                    : answered
                                    ? ' (Sudah dijawab)'
                                    : ' (Belum dijawab)'
                                }`}
                                className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums flex flex-col items-center justify-center gap-0.5 ${
                                  isActive
                                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                                    : doubtful
                                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                    : answered
                                    ? 'bg-emerald-50 border-emerald-300 text-[#047857] hover:bg-emerald-100'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span>{String(idx + 1).padStart(2, '0')}</span>
                                {doubtful ? (
                                  <Flag className="w-3 h-3" aria-hidden="true" />
                                ) : answered ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <span className="text-[10px] font-medium opacity-60">–</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Clean Dual-Coded Legend */}
                    <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-y-2.5 gap-x-3 text-[11px] text-slate-600">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          01
                        </span>
                        <span>Sedang Dibuka</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-emerald-50 border border-emerald-300 text-[#047857] flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                        <span>Terjawab</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-amber-50 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                          <Flag className="w-3 h-3" />
                        </span>
                        <span>Ragu-ragu</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-white border border-slate-200 text-slate-500 text-[10px] font-bold flex items-center justify-center shrink-0">
                          –
                        </span>
                        <span>Belum Dijawab</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNavDrawerOpen(false);
                        setShowSubmitConfirm(true);
                      }}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Selesai &amp; Kumpulkan Ujian</span>
                    </button>
                  </div>
                </aside>
              </div>
            )}
          </div>
        )}

        {/* Submit Confirmation Overlay */}
        {showSubmitConfirm && !isFinished && (
          <div className="absolute inset-0 z-20 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Konfirmasi Pengumpulan Ujian
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Periksa ringkasan status soal sebelum jawaban dinilai secara resmi.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-xl font-extrabold text-[#047857] tabular-nums block">
                    {answeredCount}
                  </span>
                  <span className="text-slate-700 font-medium">Terjawab</span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="text-xl font-extrabold text-amber-700 tabular-nums block">
                    {doubtfulCount}
                  </span>
                  <span className="text-slate-700 font-medium">Ragu-ragu</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xl font-extrabold text-slate-700 tabular-nums block">
                    {unansweredCount}
                  </span>
                  <span className="text-slate-600 font-medium">Kosong</span>
                </div>
              </div>

              {(unansweredCount > 0 || doubtfulCount > 0) && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                  <p className="font-medium">
                    Masih terdapat {unansweredCount} soal kosong dan {doubtfulCount} soal ragu-ragu.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {firstUnansweredIndex !== -1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIdx(firstUnansweredIndex);
                          setShowSubmitConfirm(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        Lihat Soal Kosong (#{firstUnansweredIndex + 1})
                      </button>
                    )}
                    {firstDoubtfulIndex !== -1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIdx(firstDoubtfulIndex);
                          setShowSubmitConfirm(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        Lihat Soal Ragu (#{firstDoubtfulIndex + 1})
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Kembali Periksa
                </button>
                <button
                  type="button"
                  disabled={isSubmittingExam}
                  onClick={() => void handleFinishExam()}
                  className="px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {isSubmittingExam ? 'Menilai Jawaban...' : 'Ya, Kumpulkan Jawaban'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stimulus Image Lightbox Zoom */}
        {zoomedImageUrl && (
          <div
            className="absolute inset-0 z-30 bg-slate-950/85 flex items-center justify-center p-4"
            onClick={() => setZoomedImageUrl(null)}
          >
            <div
              className="relative max-w-4xl w-full bg-white rounded-2xl p-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomedImageUrl(null)}
                aria-label="Tutup gambar"
                className="absolute top-3 right-3 p-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={resolveSchoolImageUrl(zoomedImageUrl) || zoomedImageUrl}
                alt="Perbesaran ilustrasi soal"
                referrerPolicy="no-referrer"
                className="w-full max-h-[80vh] object-contain rounded-xl bg-white"
              />
            </div>
          </div>
        )}
      </div>

      <WorkspaceConfirmModal
        request={sheetConfirmReq}
        isLoading={isExportingSheet}
        onConfirm={() => void handleConfirmExportQuizToSheet()}
        onCancel={() => setSheetConfirmReq(null)}
      />
    </div>
  );
};
