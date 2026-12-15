import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  BookOpenCheck,
  MoreHorizontal,
  Plus,
  Check,
  Eye,
  Download,
  Pencil,
  Trash2,
  Printer,
  X,
  Upload,
  CheckCircle2,
  Triangle,
  Snowflake,
  Layers,
  Compass,
  Sparkles,
  HardDrive,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { useToast } from './ToastContext';
import { isValidHttpsUrl } from '../firebase';
import {
  CloudUserProfile,
  createCloudPklJournal,
  deleteCloudPklJournal,
  deleteCloudReflectionJournal,
  formatFirestoreErrorMessage,
  listCloudPklJournals,
  listCloudReflectionJournals,
  saveCloudReflectionJournal,
  updateCloudPklJournal,
} from '../services/firestoreLms';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

export type ReflectionMethodId =
  | 'segitiga'
  | 'kulkas'
  | '4f'
  | 'what_so_now'
  | 'deal';

interface ReflectionFieldSpec {
  key: string;
  label: string;
  hint: string;
  rows?: number;
}

interface ReflectionTemplateSpec {
  id: ReflectionMethodId;
  name: string;
  shortName: string;
  subtitle: string;
  badge: string;
  fields: ReflectionFieldSpec[];
}

const REFLECTION_TEMPLATES: ReflectionTemplateSpec[] = [
  {
    id: 'segitiga',
    name: 'Segitiga Refleksi (Model 3-2-1)',
    shortName: 'Segitiga Refleksi',
    subtitle: 'Menyusun 3 pemahaman baru, 2 keterampilan menarik, dan 1 pertanyaan/rencana tindak lanjut.',
    badge: '3 · 2 · 1',
    fields: [
      {
        key: 'poin3',
        label: '3 Hal Baru yang Saya Pelajari',
        hint: 'Tuliskan 3 konsep, langkah kerja, atau pengetahuan baru dari pembelajaran/PKL hari ini...',
        rows: 3,
      },
      {
        key: 'poin2',
        label: '2 Hal yang Menarik / Keterampilan yang Berkembang',
        hint: 'Tuliskan 2 praktik menarik atau keterampilan kejuruan yang berhasil Anda kuasai...',
        rows: 2,
      },
      {
        key: 'poin1',
        label: '1 Pertanyaan Kritis atau Rencana Perbaikan',
        hint: 'Tuliskan 1 hal yang masih ingin ditanyakan atau target perbaikan Anda pada pertemuan berikutnya...',
        rows: 2,
      },
    ],
  },
  {
    id: 'kulkas',
    name: 'Metode KULKAS',
    shortName: 'Metode KULKAS',
    subtitle: 'Kerangka refleksi terstruktur untuk menenangkan kendala dan menyimpan praktik baik kejuruan.',
    badge: 'K·U·L·K·A·S',
    fields: [
      {
        key: 'k_kondisi',
        label: 'K — Kondisi & Fakta Awal',
        hint: 'Deskripsikan situasi pembelajaran, proyek, atau kendala nyata yang dihadapi hari ini...',
        rows: 2,
      },
      {
        key: 'u_urutan',
        label: 'U — Urutan Proses & Pengalaman',
        hint: 'Ceritakan langkah kerja atau proses penyelesaian tugas yang sudah Anda lakukan...',
        rows: 2,
      },
      {
        key: 'l_luangkan',
        label: 'L — Luangkan Waktu Pendinginan Masalah',
        hint: 'Hal apa yang sempat membuat ragu/kesulitan dan perlu ditenangkan agar dapat dievaluasi jernih?',
        rows: 2,
      },
      {
        key: 'k_kebiasaan',
        label: 'K — Kebiasaan / Praktik Baik yang Disimpan',
        hint: 'Praktik baik, trik kerja, atau kebiasaan positif apa yang ingin Anda simpan untuk digunakan kembali?',
        rows: 2,
      },
      {
        key: 'a_analisis',
        label: 'A — Analisis Perbaikan',
        hint: 'Bagian mana yang masih perlu diperbaiki atau dilatih ulang agar hasilnya lebih optimal?',
        rows: 2,
      },
      {
        key: 's_simpulan',
        label: 'S — Simpulan & Langkah Berikutnya',
        hint: 'Tuliskan komitmen nyata yang akan diterapkan pada pembelajaran atau jadwal PKL berikutnya...',
        rows: 2,
      },
    ],
  },
  {
    id: '4f',
    name: 'Model 4F / 4P (Kurikulum Merdeka)',
    shortName: 'Model 4F / 4P',
    subtitle: 'Peristiwa (Facts), Perasaan (Feelings), Pembelajaran (Findings), dan Penerapan (Future).',
    badge: '4F / 4P',
    fields: [
      {
        key: 'facts',
        label: '1. Peristiwa (Facts)',
        hint: 'Apa kejadian nyata atau materi praktik yang Anda alami secara berurutan?',
        rows: 2,
      },
      {
        key: 'feelings',
        label: '2. Perasaan (Feelings)',
        hint: 'Bagaimana perasaan Anda selama mengikuti pembelajaran atau praktik hari ini?',
        rows: 2,
      },
      {
        key: 'findings',
        label: '3. Pembelajaran (Findings)',
        hint: 'Pelajaran berharga atau wawasan baru apa yang Anda temukan?',
        rows: 2,
      },
      {
        key: 'future',
        label: '4. Penerapan (Future)',
        hint: 'Apa rencana penerapan atau perbaikan nyata yang akan Anda lakukan ke depan?',
        rows: 2,
      },
    ],
  },
  {
    id: 'what_so_now',
    name: 'Model What? So What? Now What?',
    shortName: 'What · So What · Now What',
    subtitle: 'Refleksi ringkas berbasis fakta kejadian, makna pembelajaran, dan aksi lanjutan.',
    badge: '3 Tahap',
    fields: [
      {
        key: 'what',
        label: 'What? (Apa yang Terjadi?)',
        hint: 'Jelaskan secara objektif aktivitas belajar atau pekerjaan yang baru saja diselesaikan...',
        rows: 2,
      },
      {
        key: 'so_what',
        label: 'So What? (Mengapa Hal Ini Penting?)',
        hint: 'Apa makna, manfaat, atau dampak pengalaman tersebut terhadap kompetensi Anda?',
        rows: 2,
      },
      {
        key: 'now_what',
        label: 'Now What? (Apa Tindak Lanjutnya?)',
        hint: 'Langkah konkret apa yang akan Anda lakukan setelah memahami pengalaman ini?',
        rows: 2,
      },
    ],
  },
  {
    id: 'deal',
    name: 'Model DEAL (Describe, Examine, Articulate)',
    shortName: 'Model DEAL',
    subtitle: 'Mendeskripsikan pengalaman, menelaah teori kejuruan, dan merumuskan hasil belajar.',
    badge: 'DEAL',
    fields: [
      {
        key: 'describe',
        label: 'D — Describe (Mendeskripsikan Pengalaman)',
        hint: 'Uraikan pengalaman belajar atau praktik industri secara jelas (kapan, di mana, apa yang dilakukan)...',
        rows: 2,
      },
      {
        key: 'examine',
        label: 'E — Examine (Menelaah Keterkaitan Materi)',
        hint: 'Kaitkan pengalaman tersebut dengan teori kejuruan, K3, atau standar kerja industri...',
        rows: 2,
      },
      {
        key: 'articulate',
        label: 'AL — Articulate Learning (Merumuskan Hasil Belajar)',
        hint: 'Tuliskan kesimpulan pembelajaran utama serta bagaimana Anda akan memanfaatkannya nanti...',
        rows: 2,
      },
    ],
  },
];

interface PklProfile {
  studentName: string;
  nisn: string;
  className: string;
  major: string;
  companyName: string;
  companyAddress: string;
  industryMentor: string;
  schoolAdvisor: string;
  period: string;
}

interface PklEntry {
  id: number | string;
  date: string;
  dayNumber: string;
  timeIn: string;
  timeOut: string;
  division: string;
  attendance: 'Hadir' | 'Izin' | 'Sakit';
  activities: string;
  tools: string;
  competency: string;
  notes: string;
  photoName?: string;
  photoUrl?: string;
  status: 'Tercatat' | 'Terverifikasi Pembimbing';
}

interface ReflectionEntry {
  id: number | string;
  date: string;
  subject: string;
  contextType: 'Pembelajaran Kelas' | 'Kegiatan PKL';
  methodId: ReflectionMethodId;
  answers: Record<string, string>;
  studentName: string;
  className: string;
}

interface StudentJournalViewProps {
  studentName: string;
  idLabel: string;
  classLabel?: string;
  cloudUser?: CloudUserProfile | null;
}

const PKL_PROFILE_KEY = 'smkn1_sidayu_pkl_profile_v1';
const PKL_ENTRIES_KEY = 'smkn1_sidayu_pkl_entries_v1';
const REFLECTION_ENTRIES_KEY = 'smkn1_sidayu_reflection_entries_v1';

const DEFAULT_PKL_ENTRIES: PklEntry[] = [
  {
    id: 101,
    date: '2026-10-16',
    dayNumber: 'Hari ke-12',
    timeIn: '08:00',
    timeOut: '16:00',
    division: 'Maintenance Jaringan Fiber Optik (FTTH)',
    attendance: 'Hadir',
    activities:
      'Melakukan terminasi kabel dropcore, pengecekan redaman sinyal menggunakan Optical Power Meter (OPM), serta membantu konfigurasi ONT pelanggan bersama teknisi lapangan.',
    tools: 'Fusion Splicer, Optical Power Meter (OPM), Cleaver, Laptop Konfigurasi',
    competency: 'Memahami standar redaman optik ideal (-15 dBm s.d. -24 dBm) dan K3 lapangan.',
    notes: 'Berjalan lancar sesuai SOP keselamatan kerja perusahaan.',
    status: 'Terverifikasi Pembimbing',
  },
];

const DEFAULT_REFLECTIONS: ReflectionEntry[] = [
  {
    id: 201,
    date: '2026-10-17',
    subject: 'Pemrograman Web & Mobile (Layout Responsif)',
    contextType: 'Pembelajaran Kelas',
    methodId: 'segitiga',
    studentName: 'Ahmad Fauzi',
    className: 'X TKJ 1',
    answers: {
      poin3:
        '1. Penggunaan CSS Grid 12-kolom untuk tata letak responsif.\n2. Perbedaan breakpoint mobile (sm) dan desktop (lg) pada Tailwind CSS.\n3. Penerapan tombol navigasi sentuh minimal tinggi 44px.',
      poin2:
        '1. Merancang bilah navigasi transparan di bagian bawah layar.\n2. Menyusun kartu materi kelas agar tetap rapi di layar ponsel.',
      poin1:
        'Bagaimana cara menguji performa tampilan web secara otomatis pada berbagai ukuran layar perangkat?',
    },
  },
];

export const StudentJournalView: React.FC<StudentJournalViewProps> = ({
  studentName,
  idLabel,
  classLabel = 'X TKJ 1',
  cloudUser,
}) => {
  const { showToast, registerDeletedItem, deletedItems, setRecoveryModalOpen } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'pkl' | 'refleksi'>('pkl');

  // =========================================================================
  // 1. STATE JURNAL PKL
  // =========================================================================
  const [pklProfile, setPklProfile] = useState<PklProfile>(() => {
    try {
      const saved = localStorage.getItem(PKL_PROFILE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Abaikan
    }
    return {
      studentName: studentName || 'Ahmad Fauzi',
      nisn: idLabel.replace(/^NISN:\s*/i, '') || '0074128931',
      className: classLabel,
      major: 'Teknik Komputer & Jaringan (TKJ)',
      companyName: 'PT Telkom Akses Gresik',
      companyAddress: 'Jl. Dr. Wahidin Sudirohusodo No. 112, Gresik',
      industryMentor: 'Ir. Hendra Wijaya',
      schoolAdvisor: 'Wahyu Wibowo, S.Pd.',
      period: 'Oktober – Desember 2026',
    };
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [pklEntries, setPklEntries] = useState<PklEntry[]>(() => {
    try {
      const saved = localStorage.getItem(PKL_ENTRIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Abaikan
    }
    return DEFAULT_PKL_ENTRIES;
  });

  const [pklDate, setPklDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pklDayNumber, setPklDayNumber] = useState(`Hari ke-${DEFAULT_PKL_ENTRIES.length + 12}`);
  const [pklTimeIn, setPklTimeIn] = useState('08:00');
  const [pklTimeOut, setPklTimeOut] = useState('16:00');
  const [pklDivision, setPklDivision] = useState('');
  const [pklAttendance, setPklAttendance] = useState<'Hadir' | 'Izin' | 'Sakit'>('Hadir');
  const [pklActivities, setPklActivities] = useState('');
  const [pklTools, setPklTools] = useState('');
  const [pklCompetency, setPklCompetency] = useState('');
  const [pklNotes, setPklNotes] = useState('');
  const [pklPhotoName, setPklPhotoName] = useState('');
  const [pklPhotoUrl, setPklPhotoUrl] = useState<string | undefined>(undefined);
  const [editingPklId, setEditingPklId] = useState<number | string | null>(null);
  const [openPklMenuId, setOpenPklMenuId] = useState<number | string | null>(null);
  const [confirmDeletePklId, setConfirmDeletePklId] = useState<number | string | null>(null);
  const [previewPklEntry, setPreviewPklEntry] = useState<PklEntry | null>(null);
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);

  // =========================================================================
  // 2. STATE JURNAL REFLEKSI (DENGAN TOMBOl TITIK 3 PEMILIH METODE)
  // =========================================================================
  const [selectedMethodId, setSelectedMethodId] = useState<ReflectionMethodId>('segitiga');
  const [isMethodMenuOpen, setIsMethodMenuOpen] = useState(false);
  const [reflectionDate, setReflectionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reflectionSubject, setReflectionSubject] = useState('');
  const [reflectionContextType, setReflectionContextType] = useState<
    'Pembelajaran Kelas' | 'Kegiatan PKL'
  >('Pembelajaran Kelas');
  const [reflectionAnswers, setReflectionAnswers] = useState<Record<string, string>>({});
  const [editingReflectionId, setEditingReflectionId] = useState<number | string | null>(null);
  const [openReflectionMenuId, setOpenReflectionMenuId] = useState<number | string | null>(null);
  const [confirmDeleteReflectionId, setConfirmDeleteReflectionId] = useState<number | string | null>(null);
  const [previewReflectionEntry, setPreviewReflectionEntry] = useState<ReflectionEntry | null>(null);

  const [reflectionEntries, setReflectionEntries] = useState<ReflectionEntry[]>(() => {
    try {
      const saved = localStorage.getItem(REFLECTION_ENTRIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Abaikan
    }
    return DEFAULT_REFLECTIONS;
  });

  useEffect(() => {
    if (!cloudUser) return;
    const isStaff =
      cloudUser.role === 'Guru' ||
      cloudUser.role === 'Wali Kelas' ||
      cloudUser.role === 'Kepala Sekolah' ||
      cloudUser.role === 'Admin';
    let cancelled = false;
    void (async () => {
      const [cloudPkl, cloudRef] = await Promise.all([
        listCloudPklJournals(isStaff),
        listCloudReflectionJournals(isStaff),
      ]);
      if (cancelled) return;
      if (cloudPkl.length > 0) {
        setPklEntries(
          cloudPkl.map((e) => ({
            id: e.id,
            date: e.date,
            dayNumber: e.dayNumber,
            timeIn: e.timeIn,
            timeOut: e.timeOut,
            division: e.division,
            attendance: e.attendance,
            activities: e.activities,
            tools: e.tools || '-',
            competency: e.competency || '-',
            notes: e.notes || '-',
            photoUrl: e.driveUrl,
            status: e.status,
          }))
        );
      }
      if (cloudRef.length > 0) {
        setReflectionEntries(
          cloudRef.map((r) => ({
            id: r.id,
            date: r.date,
            subject: r.subject,
            contextType: r.contextType,
            methodId: r.methodId,
            answers: r.answers,
            studentName: r.studentName,
            className: r.className,
          }))
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cloudUser?.uid, cloudUser?.role]);

  useEffect(() => {
    try {
      localStorage.setItem(PKL_PROFILE_KEY, JSON.stringify(pklProfile));
    } catch {
      // Abaikan
    }
  }, [pklProfile]);

  useEffect(() => {
    try {
      const persistable = pklEntries.map((item) =>
        item.photoUrl && item.photoUrl.startsWith('blob:')
          ? { ...item, photoUrl: undefined }
          : item
      );
      localStorage.setItem(PKL_ENTRIES_KEY, JSON.stringify(persistable));
    } catch {
      // Abaikan
    }
  }, [pklEntries]);

  useEffect(() => {
    try {
      localStorage.setItem(REFLECTION_ENTRIES_KEY, JSON.stringify(reflectionEntries));
    } catch {
      // Abaikan
    }
  }, [reflectionEntries]);

  // Tutup dropdown saat klik di luar area menu titik 3
  useEffect(() => {
    if (!isMethodMenuOpen && openPklMenuId === null && openReflectionMenuId === null) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('[data-method-menu]')) setIsMethodMenuOpen(false);
      if (!target.closest('[data-pkl-menu]')) setOpenPklMenuId(null);
      if (!target.closest('[data-reflection-menu]')) setOpenReflectionMenuId(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMethodMenuOpen, openPklMenuId, openReflectionMenuId]);

  const activeTemplate =
    REFLECTION_TEMPLATES.find((t) => t.id === selectedMethodId) || REFLECTION_TEMPLATES[0];

  const getMethodIcon = (id: ReflectionMethodId) => {
    switch (id) {
      case 'segitiga':
        return Triangle;
      case 'kulkas':
        return Snowflake;
      case '4f':
        return Layers;
      case 'what_so_now':
        return Compass;
      default:
        return Sparkles;
    }
  };

  // =========================================================================
  // HANDLERS JURNAL PKL
  // =========================================================================
  const resetPklForm = () => {
    setEditingPklId(null);
    setPklDate(new Date().toISOString().slice(0, 10));
    setPklDayNumber(`Hari ke-${pklEntries.length + 13}`);
    setPklTimeIn('08:00');
    setPklTimeOut('16:00');
    setPklDivision('');
    setPklAttendance('Hadir');
    setPklActivities('');
    setPklTools('');
    setPklCompetency('');
    setPklNotes('');
    setPklPhotoName('');
    setPklPhotoUrl(undefined);
  };

  const handleSavePklEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pklActivities.trim()) {
      showToast('Mohon isi uraian kegiatan PKL terlebih dahulu.', 'warning');
      return;
    }

    const cleanDay = pklDayNumber.trim() || `Hari ke-${pklEntries.length + 1}`;
    const cleanDivision = pklDivision.trim() || 'Unit Operasional DU/DI';
    const cleanTools = pklTools.trim() || '-';
    const cleanCompetency = pklCompetency.trim() || '-';
    const cleanNotes = pklNotes.trim() || '-';

    if (editingPklId !== null) {
      const editId = editingPklId;
      setPklEntries((prev) =>
        prev.map((item) =>
          item.id === editId
            ? {
                ...item,
                date: pklDate,
                dayNumber: cleanDay,
                timeIn: pklTimeIn,
                timeOut: pklTimeOut,
                division: cleanDivision,
                attendance: pklAttendance,
                activities: pklActivities.trim(),
                tools: cleanTools,
                competency: cleanCompetency,
                notes: cleanNotes,
                photoName: pklPhotoName || item.photoName,
                photoUrl: pklPhotoUrl ?? item.photoUrl,
              }
            : item
        )
      );
      if (cloudUser && typeof editId === 'string') {
        try {
          await updateCloudPklJournal(editId, {
            companyName: pklProfile.companyName,
            date: pklDate,
            dayNumber: cleanDay,
            timeIn: pklTimeIn,
            timeOut: pklTimeOut,
            division: cleanDivision,
            attendance: pklAttendance,
            activities: pklActivities.trim(),
            tools: cleanTools,
            competency: cleanCompetency,
            notes: cleanNotes,
            driveUrl: isValidHttpsUrl(pklPhotoUrl) ? pklPhotoUrl : undefined,
          });
        } catch (err) {
          showToast(formatFirestoreErrorMessage(err), 'warning');
        }
      }
      resetPklForm();
      showToast('Entri Jurnal PKL berhasil diperbarui.');
      return;
    }

    const newId: number | string = cloudUser ? `pkl_${Date.now()}` : Date.now();
    const newItem: PklEntry = {
      id: newId,
      date: pklDate,
      dayNumber: cleanDay,
      timeIn: pklTimeIn,
      timeOut: pklTimeOut,
      division: cleanDivision,
      attendance: pklAttendance,
      activities: pklActivities.trim(),
      tools: cleanTools,
      competency: cleanCompetency,
      notes: cleanNotes,
      photoName: pklPhotoName || undefined,
      photoUrl: pklPhotoUrl,
      status: 'Tercatat',
    };
    setPklEntries((prev) => [newItem, ...prev]);
    if (cloudUser && typeof newId === 'string') {
      try {
        await createCloudPklJournal({
          id: newId,
          studentName: pklProfile.studentName,
          nisn: pklProfile.nisn,
          className: pklProfile.className,
          companyName: pklProfile.companyName,
          date: pklDate,
          dayNumber: cleanDay,
          timeIn: pklTimeIn,
          timeOut: pklTimeOut,
          division: cleanDivision,
          attendance: pklAttendance,
          activities: pklActivities.trim(),
          tools: cleanTools,
          competency: cleanCompetency,
          notes: cleanNotes,
          driveUrl: isValidHttpsUrl(pklPhotoUrl) ? pklPhotoUrl : undefined,
        });
      } catch (err) {
        showToast(formatFirestoreErrorMessage(err), 'warning');
      }
    }
    resetPklForm();
    showToast('Jurnal PKL harian berhasil disimpan.');
  };

  const handleStartEditPkl = (entry: PklEntry) => {
    setEditingPklId(entry.id);
    setPklDate(entry.date);
    setPklDayNumber(entry.dayNumber);
    setPklTimeIn(entry.timeIn);
    setPklTimeOut(entry.timeOut);
    setPklDivision(entry.division);
    setPklAttendance(entry.attendance);
    setPklActivities(entry.activities);
    setPklTools(entry.tools);
    setPklCompetency(entry.competency);
    setPklNotes(entry.notes);
    setPklPhotoName(entry.photoName || '');
    setPklPhotoUrl(entry.photoUrl);
    setConfirmDeletePklId(null);
  };

  const handleDeletePkl = async (id: number | string) => {
    const targetIdx = pklEntries.findIndex((item) => item.id === id);
    const snapshot = targetIdx !== -1 ? pklEntries[targetIdx] : null;

    setPklEntries((prev) => prev.filter((item) => item.id !== id));
    setConfirmDeletePklId(null);
    if (editingPklId === id) resetPklForm();
    if (previewPklEntry?.id === id) setPreviewPklEntry(null);
    if (cloudUser && typeof id === 'string') {
      try {
        await deleteCloudPklJournal(id);
      } catch (err) {
        showToast(formatFirestoreErrorMessage(err), 'warning');
      }
    }
    if (snapshot) {
      registerDeletedItem({
        category: 'Jurnal PKL',
        label: `${snapshot.dayNumber} (${snapshot.date})`,
        detail: snapshot.division,
        restore: async () => {
          setPklEntries((prev) => {
            if (prev.some((e) => e.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && typeof snapshot.id === 'string') {
            await createCloudPklJournal({
              id: snapshot.id,
              studentName: pklProfile.studentName,
              nisn: pklProfile.nisn,
              className: pklProfile.className,
              companyName: pklProfile.companyName,
              date: snapshot.date,
              dayNumber: snapshot.dayNumber,
              timeIn: snapshot.timeIn,
              timeOut: snapshot.timeOut,
              division: snapshot.division,
              attendance: snapshot.attendance,
              activities: snapshot.activities,
              tools: snapshot.tools,
              competency: snapshot.competency,
              notes: snapshot.notes,
              driveUrl: isValidHttpsUrl(snapshot.photoUrl) ? snapshot.photoUrl : undefined,
            });
          }
        },
      });
    } else {
      showToast('Catatan Jurnal PKL dihapus.', 'info');
    }
  };

  const downloadFormalPklDocument = (entry: PklEntry) => {
    const content = [
      'PEMERINTAH PROVINSI JAWA TIMUR',
      'SMK NEGERI 1 SIDAYU GRESIK',
      'JURNAL KEGIATAN PRAKTIK KERJA LAPANGAN (PKL)',
      '====================================================================',
      `Nama Murid              : ${pklProfile.studentName}`,
      `NISN                    : ${pklProfile.nisn}`,
      `Kelas / Konsentrasi     : ${pklProfile.className} · ${pklProfile.major}`,
      `Nama DU/DI / Industri   : ${pklProfile.companyName}`,
      `Alamat DU/DI            : ${pklProfile.companyAddress}`,
      `Pembimbing Lapangan     : ${pklProfile.industryMentor}`,
      `Guru Pembimbing Sekolah : ${pklProfile.schoolAdvisor}`,
      '--------------------------------------------------------------------',
      `Hari / Tanggal          : ${entry.dayNumber} · ${entry.date}`,
      `Jam Kerja               : ${entry.timeIn} - ${entry.timeOut} WIB (${entry.attendance})`,
      `Divisi / Unit Kerja     : ${entry.division}`,
      '',
      '1. Uraian Kegiatan / Pekerjaan:',
      entry.activities,
      '',
      '2. Alat, Bahan, & Perangkat:',
      entry.tools,
      '',
      '3. Kompetensi / Keterampilan yang Diperoleh:',
      entry.competency,
      '',
      '4. Kendala & Catatan Lapangan:',
      entry.notes,
      '====================================================================',
      `Pembimbing Lapangan (DU/DI)              Murid Peserta PKL`,
      '',
      '',
      `(${pklProfile.industryMentor})                    (${pklProfile.studentName})`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Jurnal_PKL_${pklProfile.studentName.replace(/\s+/g, '_')}_${entry.date}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Lembar formal Jurnal PKL berhasil diunduh.');
  };

  // =========================================================================
  // HANDLERS JURNAL REFLEKSI
  // =========================================================================
  const handleSelectReflectionMethod = (methodId: ReflectionMethodId) => {
    setSelectedMethodId(methodId);
    setIsMethodMenuOpen(false);
    setReflectionAnswers({});
  };

  const resetReflectionForm = () => {
    setEditingReflectionId(null);
    setReflectionDate(new Date().toISOString().slice(0, 10));
    setReflectionSubject('');
    setReflectionContextType('Pembelajaran Kelas');
    setReflectionAnswers({});
  };

  const handleSaveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasAnyAnswer = activeTemplate.fields.some(
      (f) => (reflectionAnswers[f.key] || '').trim().length > 0
    );
    if (!hasAnyAnswer) {
      showToast('Mohon isi minimal satu bagian refleksi sebelum menyimpan.', 'warning');
      return;
    }

    const cleanSubject =
      reflectionSubject.trim() ||
      (reflectionContextType === 'Kegiatan PKL'
        ? `Refleksi PKL · ${pklProfile.companyName}`
        : 'Pembelajaran Kejuruan');

    if (editingReflectionId !== null) {
      const editId = editingReflectionId;
      setReflectionEntries((prev) =>
        prev.map((item) =>
          item.id === editId
            ? {
                ...item,
                date: reflectionDate,
                subject: cleanSubject,
                contextType: reflectionContextType,
                methodId: selectedMethodId,
                answers: { ...reflectionAnswers },
              }
            : item
        )
      );
      if (cloudUser && typeof editId === 'string') {
        try {
          await saveCloudReflectionJournal(
            {
              id: editId,
              studentName: pklProfile.studentName,
              className: pklProfile.className,
              date: reflectionDate,
              subject: cleanSubject,
              contextType: reflectionContextType,
              methodId: selectedMethodId,
              answers: { ...reflectionAnswers },
            },
            true
          );
        } catch (err) {
          showToast(formatFirestoreErrorMessage(err), 'warning');
        }
      }
      resetReflectionForm();
      showToast('Jurnal Refleksi berhasil diperbarui.');
      return;
    }

    const newId: number | string = cloudUser ? `ref_${Date.now()}` : Date.now();
    const newItem: ReflectionEntry = {
      id: newId,
      date: reflectionDate,
      subject: cleanSubject,
      contextType: reflectionContextType,
      methodId: selectedMethodId,
      answers: { ...reflectionAnswers },
      studentName: pklProfile.studentName,
      className: pklProfile.className,
    };
    setReflectionEntries((prev) => [newItem, ...prev]);
    if (cloudUser && typeof newId === 'string') {
      try {
        await saveCloudReflectionJournal(
          {
            id: newId,
            studentName: pklProfile.studentName,
            className: pklProfile.className,
            date: reflectionDate,
            subject: cleanSubject,
            contextType: reflectionContextType,
            methodId: selectedMethodId,
            answers: { ...reflectionAnswers },
          },
          false
        );
      } catch (err) {
        showToast(formatFirestoreErrorMessage(err), 'warning');
      }
    }
    resetReflectionForm();
    showToast(`Jurnal Refleksi (${activeTemplate.shortName}) berhasil disimpan.`);
  };

  const handleStartEditReflection = (entry: ReflectionEntry) => {
    setEditingReflectionId(entry.id);
    setSelectedMethodId(entry.methodId);
    setReflectionDate(entry.date);
    setReflectionSubject(entry.subject);
    setReflectionContextType(entry.contextType);
    setReflectionAnswers({ ...entry.answers });
    setConfirmDeleteReflectionId(null);
  };

  const handleDeleteReflection = async (id: number | string) => {
    const targetIdx = reflectionEntries.findIndex((item) => item.id === id);
    const snapshot = targetIdx !== -1 ? reflectionEntries[targetIdx] : null;

    setReflectionEntries((prev) => prev.filter((item) => item.id !== id));
    setConfirmDeleteReflectionId(null);
    if (editingReflectionId === id) resetReflectionForm();
    if (previewReflectionEntry?.id === id) setPreviewReflectionEntry(null);
    if (cloudUser && typeof id === 'string') {
      try {
        await deleteCloudReflectionJournal(id);
      } catch (err) {
        showToast(formatFirestoreErrorMessage(err), 'warning');
      }
    }
    if (snapshot) {
      registerDeletedItem({
        category: 'Jurnal Refleksi',
        label: snapshot.subject,
        detail: `${snapshot.contextType} · ${snapshot.date}`,
        restore: async () => {
          setReflectionEntries((prev) => {
            if (prev.some((e) => e.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && typeof snapshot.id === 'string') {
            await saveCloudReflectionJournal(
              {
                id: snapshot.id,
                studentName: snapshot.studentName,
                className: snapshot.className,
                date: snapshot.date,
                subject: snapshot.subject,
                contextType: snapshot.contextType,
                methodId: snapshot.methodId,
                answers: { ...snapshot.answers },
              },
              false
            );
          }
        },
      });
    } else {
      showToast('Jurnal Refleksi dihapus.', 'info');
    }
  };

  const downloadFormalReflectionDocument = (entry: ReflectionEntry) => {
    const spec =
      REFLECTION_TEMPLATES.find((t) => t.id === entry.methodId) || REFLECTION_TEMPLATES[0];
    const lines = [
      'PEMERINTAH PROVINSI JAWA TIMUR',
      'SMK NEGERI 1 SIDAYU GRESIK',
      `LEMBAR JURNAL REFLEKSI MURID (${spec.name.toUpperCase()})`,
      '====================================================================',
      `Nama Murid       : ${entry.studentName}`,
      `Kelas / Jurusan  : ${entry.className} · ${pklProfile.major}`,
      `Konteks          : ${entry.contextType}`,
      `Topik / Mapel    : ${entry.subject}`,
      `Tanggal          : ${entry.date}`,
      `Metode Refleksi  : ${spec.name}`,
      '--------------------------------------------------------------------',
      ...spec.fields.flatMap((field) => [
        `\n${field.label}:`,
        (entry.answers[field.key] || '-').trim(),
      ]),
      '\n====================================================================',
      `Guru Pengampu / Pembimbing                Murid`,
      '',
      '',
      `(${pklProfile.schoolAdvisor})                 (${entry.studentName})`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Jurnal_Refleksi_${spec.id}_${entry.date}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Lembar formal Jurnal Refleksi berhasil diunduh.');
  };

  const ActiveMethodIcon = getMethodIcon(activeTemplate.id);

  return (
    <div className="space-y-6">
      {/* Header Utama Jurnal Murid */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#047857]">
              Administrasi Pembelajaran &amp; Praktik Industri · SMKN 1 Sidayu
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
              Jurnal PKL &amp; Jurnal Refleksi Murid
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Template resmi siap isi untuk mencatat kegiatan harian PKL di DU/DI maupun refleksi belajar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {deletedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Pulihkan ({deletedItems.length})</span>
              </button>
            )}

            {/* Sub-tab Switcher */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl w-fit shrink-0">
              <button
                type="button"
                onClick={() => setActiveSubTab('pkl')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'pkl'
                    ? 'bg-white text-[#047857] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>Jurnal PKL</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('refleksi')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'refleksi'
                    ? 'bg-white text-[#047857] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>Jurnal Refleksi</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SUB-TAB 1: JURNAL PKL (TEMPLATE FORMAL SIAP ISI) */}
      {/* ================================================================= */}
      {activeSubTab === 'pkl' && (
        <div className="space-y-6">
          {/* Identitas Peserta & Lokasi DU/DI (Formal Header) */}
          <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Identitas Peserta &amp; Tempat PKL (DU/DI)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Data ini otomatis tercantum pada kop lembar formal Jurnal PKL Anda
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingProfile((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer self-start"
              >
                <Pencil className="w-3.5 h-3.5 text-[#059669]" />
                <span>{isEditingProfile ? 'Selesai Ubah' : 'Ubah Identitas DU/DI'}</span>
              </button>
            </div>

            {isEditingProfile ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Murid</label>
                  <input
                    type="text"
                    value={pklProfile.studentName}
                    onChange={(e) => setPklProfile({ ...pklProfile, studentName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NISN</label>
                  <input
                    type="text"
                    value={pklProfile.nisn}
                    onChange={(e) => setPklProfile({ ...pklProfile, nisn: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kelas</label>
                  <input
                    type="text"
                    value={pklProfile.className}
                    onChange={(e) => setPklProfile({ ...pklProfile, className: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Perusahaan / DU/DI</label>
                  <input
                    type="text"
                    value={pklProfile.companyName}
                    onChange={(e) => setPklProfile({ ...pklProfile, companyName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pembimbing Lapangan (DU/DI)</label>
                  <input
                    type="text"
                    value={pklProfile.industryMentor}
                    onChange={(e) => setPklProfile({ ...pklProfile, industryMentor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Guru Pembimbing Sekolah</label>
                  <input
                    type="text"
                    value={pklProfile.schoolAdvisor}
                    onChange={(e) => setPklProfile({ ...pklProfile, schoolAdvisor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">Alamat Lengkap DU/DI</label>
                  <input
                    type="text"
                    value={pklProfile.companyAddress}
                    onChange={(e) => setPklProfile({ ...pklProfile, companyAddress: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Murid Peserta PKL</span>
                  <p className="font-bold text-slate-900 mt-0.5">{pklProfile.studentName}</p>
                  <p className="text-slate-500 tabular-nums mt-0.5">
                    {pklProfile.className} · NISN {pklProfile.nisn}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Lokasi DU/DI</span>
                  <p className="font-bold text-slate-900 mt-0.5">{pklProfile.companyName}</p>
                  <p className="text-slate-500 mt-0.5 line-clamp-1">{pklProfile.companyAddress}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Pembimbing Lapangan</span>
                  <p className="font-bold text-slate-900 mt-0.5">{pklProfile.industryMentor}</p>
                  <p className="text-slate-500 mt-0.5">Periode {pklProfile.period}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Guru Pembimbing</span>
                  <p className="font-bold text-slate-900 mt-0.5">{pklProfile.schoolAdvisor}</p>
                  <p className="text-[#047857] font-semibold mt-0.5">SMKN 1 Sidayu</p>
                </div>
              </div>
            )}
          </section>

          {/* Form Isian Formal Jurnal Harian PKL */}
          <form
            onSubmit={handleSavePklEntry}
            className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingPklId !== null
                    ? 'Edit Catatan Harian Jurnal PKL'
                    : 'Formulir Isian Harian Jurnal PKL'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi kolom formal di bawah ini setelah menyelesaikan kegiatan praktik di industri
                </p>
              </div>
              {editingPklId !== null && (
                <button
                  type="button"
                  onClick={resetPklForm}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Kegiatan</label>
                <input
                  type="date"
                  value={pklDate}
                  onChange={(e) => setPklDate(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pertemuan / Hari ke-</label>
                <input
                  type="text"
                  value={pklDayNumber}
                  onChange={(e) => setPklDayNumber(e.target.value)}
                  placeholder="Contoh: Hari ke-13"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jam Masuk</label>
                <input
                  type="time"
                  value={pklTimeIn}
                  onChange={(e) => setPklTimeIn(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jam Pulang</label>
                <input
                  type="time"
                  value={pklTimeOut}
                  onChange={(e) => setPklTimeOut(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Kehadiran</label>
                <select
                  value={pklAttendance}
                  onChange={(e) => setPklAttendance(e.target.value as 'Hadir' | 'Izin' | 'Sakit')}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#059669]"
                >
                  <option value="Hadir">Hadir</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Divisi / Unit Kerja
                </label>
                <input
                  type="text"
                  value={pklDivision}
                  onChange={(e) => setPklDivision(e.target.value)}
                  placeholder="Contoh: Teknisi Jaringan FTTH / Bengkel Servis / Lab Mutu"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Alat, Bahan, &amp; Perangkat yang Digunakan
                </label>
                <input
                  type="text"
                  value={pklTools}
                  onChange={(e) => setPklTools(e.target.value)}
                  placeholder="Contoh: Fusion Splicer, OPM, Tang Crimping, Laptop"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Uraian Kegiatan / Pekerjaan yang Dilaksanakan *
              </label>
              <textarea
                rows={3}
                value={pklActivities}
                onChange={(e) => setPklActivities(e.target.value)}
                placeholder="Tuliskan langkah pekerjaan yang Anda laksanakan secara runtut dan formal..."
                className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kompetensi / Keterampilan yang Diperoleh
                </label>
                <textarea
                  rows={2}
                  value={pklCompetency}
                  onChange={(e) => setPklCompetency(e.target.value)}
                  placeholder="Kompetensi atau pengalaman kerja baru yang dikuasai..."
                  className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kendala Lapangan &amp; Catatan Tambahan
                </label>
                <textarea
                  rows={2}
                  value={pklNotes}
                  onChange={(e) => setPklNotes(e.target.value)}
                  placeholder="Tuliskan kendala yang ditemui beserta solusi dari pembimbing (jika ada)..."
                  className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="pkl-photo-upload"
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPklPhotoName(f.name);
                      setPklPhotoUrl(URL.createObjectURL(f));
                      if (f.size <= 2 * 1024 * 1024) {
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setPklPhotoUrl(reader.result);
                        };
                        reader.readAsDataURL(f);
                      }
                    }
                    e.target.value = '';
                  }}
                />
                <label
                  htmlFor="pkl-photo-upload"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#059669]" />
                  <span>{pklPhotoName ? 'Ganti Bukti Foto/PDF' : 'Lampirkan Foto Kegiatan'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsDrivePickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>Google Drive</span>
                </button>
                {pklPhotoName && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[160px]">{pklPhotoName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPklPhotoName('');
                        setPklPhotoUrl(undefined);
                      }}
                      className="text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{editingPklId !== null ? 'Simpan Perubahan' : 'Simpan Jurnal PKL'}</span>
              </button>
            </div>
          </form>

          {/* Riwayat Catatan Jurnal PKL */}
          <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Riwayat Catatan Harian PKL ({pklEntries.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik menu titik tiga (...) untuk melihat lembar resmi, mengunduh, mengedit, atau menghapus
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {pklEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Belum ada catatan harian PKL. Isi formulir di atas untuk menambahkan laporan pertama.
                </p>
              ) : (
                pklEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#047857]">{entry.dayNumber}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-700 tabular-nums">{entry.date}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500 tabular-nums">
                          {entry.timeIn}–{entry.timeOut} WIB ({entry.attendance})
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600 font-medium">{entry.status}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{entry.division}</h3>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {entry.activities}
                      </p>
                      <p className="text-xs text-slate-500">
                        <strong>Alat/Bahan:</strong> {entry.tools} · <strong>Kompetensi:</strong>{' '}
                        {entry.competency}
                      </p>
                    </div>

                    {/* Menu Titik 3 Aksi PKL */}
                    <div className="relative self-end sm:self-start shrink-0" data-pkl-menu>
                      {confirmDeletePklId === entry.id ? (
                        <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 text-xs">
                          <span className="font-semibold text-rose-700 mr-1">Hapus?</span>
                          <button
                            type="button"
                            onClick={() => handleDeletePkl(entry.id)}
                            className="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePklId(null)}
                            className="px-2 py-0.5 rounded-lg text-slate-600 hover:bg-white font-semibold cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenPklMenuId((prev) => (prev === entry.id ? null : entry.id))
                            }
                            aria-label="Menu aksi jurnal PKL"
                            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                              openPklMenuId === entry.id
                                ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {openPklMenuId === entry.id && (
                            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 max-w-[calc(100vw-2.5rem)] bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPklMenuId(null);
                                  setPreviewPklEntry(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-[#047857] hover:bg-emerald-50 cursor-pointer"
                              >
                                <Eye className="w-4 h-4 shrink-0" />
                                <span>Lihat Format Resmi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPklMenuId(null);
                                  downloadFormalPklDocument(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Download className="w-4 h-4 shrink-0 text-slate-500" />
                                <span>Unduh Dokumen</span>
                              </button>
                              <div className="my-1 border-t border-slate-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPklMenuId(null);
                                  handleStartEditPkl(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4 shrink-0 text-slate-500" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPklMenuId(null);
                                  setConfirmDeletePklId(entry.id);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4 shrink-0" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: JURNAL REFLEKSI (SEGITIGA REFLEKSI, KULKAS, DLL + TITIK 3) */}
      {/* ================================================================= */}
      {activeSubTab === 'refleksi' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveReflection}
            className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            {/* Header Formulir + Tombol Titik 3 Pemilihan Metode */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
                  <ActiveMethodIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {editingReflectionId !== null
                        ? `Edit Refleksi · ${activeTemplate.name}`
                        : `Template Formal: ${activeTemplate.name}`}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{activeTemplate.subtitle}</p>
                </div>
              </div>

              {/* Tombol Titik 3 (...) agar Murid dapat memilih Metode Refleksi */}
              <div className="relative self-end sm:self-center shrink-0" data-method-menu>
                <button
                  type="button"
                  onClick={() => setIsMethodMenuOpen((prev) => !prev)}
                  aria-label="Pilih metode jurnal refleksi"
                  aria-expanded={isMethodMenuOpen}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isMethodMenuOpen
                      ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Ganti Metode</span>
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {isMethodMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 z-30 w-72 max-w-[calc(100vw-2.5rem)] bg-white rounded-2xl border border-slate-200 shadow-2xl py-2">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900">Pilih Template Refleksi Formal</p>
                      <p className="text-[11px] text-slate-500">
                        Sesuaikan model refleksi dengan instruksi guru
                      </p>
                    </div>
                    <div className="py-1">
                      {REFLECTION_TEMPLATES.map((tpl) => {
                        const Icon = getMethodIcon(tpl.id);
                        const isSelected = tpl.id === selectedMethodId;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleSelectReflectionMethod(tpl.id)}
                            className={`w-full px-4 py-2.5 text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                              isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                isSelected ? 'text-[#059669]' : 'text-slate-500'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <p
                                className={`text-xs font-bold ${
                                  isSelected ? 'text-[#047857]' : 'text-slate-900'
                                }`}
                              >
                                {tpl.name}
                              </p>
                              <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                                {tpl.subtitle}
                              </p>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Identitas Formal Lembar Refleksi */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Refleksi</label>
                <input
                  type="date"
                  value={reflectionDate}
                  onChange={(e) => setReflectionDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Konteks Kegiatan</label>
                <select
                  value={reflectionContextType}
                  onChange={(e) =>
                    setReflectionContextType(
                      e.target.value as 'Pembelajaran Kelas' | 'Kegiatan PKL'
                    )
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#059669]"
                >
                  <option value="Pembelajaran Kelas">Pembelajaran Kelas</option>
                  <option value="Kegiatan PKL">Kegiatan PKL (DU/DI)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mata Pelajaran / Topik Kegiatan
                </label>
                <input
                  type="text"
                  value={reflectionSubject}
                  onChange={(e) => setReflectionSubject(e.target.value)}
                  placeholder="Contoh: Pemrograman Web / PKL Minggu 2"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>
            </div>

            {/* Blok Isian Formal Berdasarkan Metode Terpilih */}
            <div className="space-y-4">
              {activeTemplate.fields.map((field, index) => (
                <div
                  key={field.key}
                  className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`ref-field-${field.key}`}
                      className="text-xs sm:text-sm font-bold text-slate-900"
                    >
                      {field.label}
                    </label>
                    {selectedMethodId === 'segitiga' && (
                      <span className="text-[11px] font-semibold text-[#047857] tabular-nums">
                        Tingkat {3 - index}
                      </span>
                    )}
                  </div>
                  <textarea
                    id={`ref-field-${field.key}`}
                    rows={field.rows || 2}
                    value={reflectionAnswers[field.key] || ''}
                    onChange={(e) =>
                      setReflectionAnswers((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.hint}
                    className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Pengisi: <strong className="text-slate-800">{pklProfile.studentName}</strong> (
                {pklProfile.className})
              </p>
              <div className="flex items-center gap-2">
                {editingReflectionId !== null && (
                  <button
                    type="button"
                    onClick={resetReflectionForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingReflectionId !== null ? 'Simpan Perubahan' : 'Simpan Jurnal Refleksi'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Riwayat Jurnal Refleksi Murid */}
          <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3.5">
              <h2 className="text-base font-bold text-slate-900">
                Arsip Jurnal Refleksi Saya ({reflectionEntries.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gunakan menu titik tiga (...) untuk membuka lembar formal, mencetak, mengunduh, mengedit, atau menghapus
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {reflectionEntries.map((entry) => {
                const spec =
                  REFLECTION_TEMPLATES.find((t) => t.id === entry.methodId) ||
                  REFLECTION_TEMPLATES[0];
                const firstField = spec.fields[0];
                const firstAnswer = entry.answers[firstField.key] || '';

                return (
                  <div
                    key={entry.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#047857]">{spec.shortName}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-700 tabular-nums">{entry.date}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">{entry.contextType}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{entry.subject}</h3>
                      {firstAnswer && (
                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          <strong>{firstField.label}:</strong> {firstAnswer}
                        </p>
                      )}
                    </div>

                    {/* Menu Titik 3 Aksi Entri Refleksi */}
                    <div className="relative self-end sm:self-start shrink-0" data-reflection-menu>
                      {confirmDeleteReflectionId === entry.id ? (
                        <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 text-xs">
                          <span className="font-semibold text-rose-700 mr-1">Hapus?</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteReflection(entry.id)}
                            className="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReflectionId(null)}
                            className="px-2 py-0.5 rounded-lg text-slate-600 hover:bg-white font-semibold cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenReflectionMenuId((prev) =>
                                prev === entry.id ? null : entry.id
                              )
                            }
                            aria-label="Menu aksi jurnal refleksi"
                            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                              openReflectionMenuId === entry.id
                                ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {openReflectionMenuId === entry.id && (
                            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 max-w-[calc(100vw-2.5rem)] bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenReflectionMenuId(null);
                                  setPreviewReflectionEntry(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-[#047857] hover:bg-emerald-50 cursor-pointer"
                              >
                                <Eye className="w-4 h-4 shrink-0" />
                                <span>Lihat Format Resmi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenReflectionMenuId(null);
                                  downloadFormalReflectionDocument(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Download className="w-4 h-4 shrink-0 text-slate-500" />
                                <span>Unduh Dokumen</span>
                              </button>
                              <div className="my-1 border-t border-slate-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenReflectionMenuId(null);
                                  handleStartEditReflection(entry);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4 shrink-0 text-slate-500" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenReflectionMenuId(null);
                                  setConfirmDeleteReflectionId(entry.id);
                                }}
                                className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4 shrink-0" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL PRATINJAU FORMAL JURNAL PKL */}
      {/* ================================================================= */}
      {previewPklEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Lembar Resmi Jurnal PKL · {previewPklEntry.date}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadFormalPklDocument(previewPklEntry)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPklEntry(null)}
                  className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-slate-100">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 text-xs sm:text-sm text-slate-800">
                <div className="text-center border-b-2 border-slate-900 pb-4 space-y-0.5">
                  <p className="text-xs font-bold tracking-wide text-slate-600">
                    PEMERINTAH PROVINSI JAWA TIMUR · DINAS PENDIDIKAN
                  </p>
                  <h4 className="text-base sm:text-lg font-extrabold text-slate-900">
                    SMK NEGERI 1 SIDAYU GRESIK
                  </h4>
                  <p className="text-xs font-semibold text-[#047857]">
                    JURNAL KEGIATAN HARIAN PRAKTIK KERJA LAPANGAN (PKL)
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <p><strong>Nama Murid:</strong> {pklProfile.studentName}</p>
                  <p><strong>NISN / Kelas:</strong> {pklProfile.nisn} / {pklProfile.className}</p>
                  <p><strong>DU/DI:</strong> {pklProfile.companyName}</p>
                  <p><strong>Hari / Tanggal:</strong> {previewPklEntry.dayNumber}, {previewPklEntry.date}</p>
                  <p><strong>Jam Kerja:</strong> {previewPklEntry.timeIn}–{previewPklEntry.timeOut} WIB ({previewPklEntry.attendance})</p>
                  <p><strong>Divisi:</strong> {previewPklEntry.division}</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="font-bold text-slate-900 mb-1">1. Uraian Kegiatan / Pekerjaan</p>
                    <p className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 whitespace-pre-line leading-relaxed">
                      {previewPklEntry.activities}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 mb-1">2. Alat, Bahan, &amp; Perangkat</p>
                    <p className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                      {previewPklEntry.tools}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 mb-1">3. Kompetensi yang Diperoleh</p>
                    <p className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                      {previewPklEntry.competency}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 mb-1">4. Kendala &amp; Catatan Lapangan</p>
                    <p className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                      {previewPklEntry.notes}
                    </p>
                  </div>
                  {previewPklEntry.photoUrl && (
                    <div>
                      <p className="font-bold text-slate-900 mb-1">5. Dokumentasi Kegiatan</p>
                      {previewPklEntry.photoUrl.startsWith('data:image') ||
                      previewPklEntry.photoUrl.startsWith('blob:') ? (
                        <img
                          src={previewPklEntry.photoUrl}
                          alt={previewPklEntry.photoName || 'Dokumentasi PKL'}
                          className="max-h-56 rounded-xl border border-slate-200 object-contain"
                        />
                      ) : (
                        <a
                          href={previewPklEntry.photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                        >
                          <HardDrive className="w-4 h-4" />
                          <span>{previewPklEntry.photoName || 'Buka Lampiran di Google Drive'}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-center text-xs">
                  <div className="space-y-12">
                    <p className="font-semibold">Pembimbing Lapangan (DU/DI)</p>
                    <p className="font-bold underline">{pklProfile.industryMentor}</p>
                  </div>
                  <div className="space-y-12">
                    <p className="font-semibold">Murid Peserta PKL</p>
                    <p className="font-bold underline">{pklProfile.studentName}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL PRATINJAU FORMAL JURNAL REFLEKSI */}
      {/* ================================================================= */}
      {previewReflectionEntry && (() => {
        const spec =
          REFLECTION_TEMPLATES.find((t) => t.id === previewReflectionEntry.methodId) ||
          REFLECTION_TEMPLATES[0];
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Lembar Resmi Jurnal Refleksi · {spec.shortName}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFormalReflectionDocument(previewReflectionEntry)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewReflectionEntry(null)}
                    className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-slate-100">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 text-xs sm:text-sm text-slate-800">
                  <div className="text-center border-b-2 border-slate-900 pb-4 space-y-0.5">
                    <p className="text-xs font-bold tracking-wide text-slate-600">
                      PEMERINTAH PROVINSI JAWA TIMUR · SMK NEGERI 1 SIDAYU GRESIK
                    </p>
                    <h4 className="text-base sm:text-lg font-extrabold text-slate-900">
                      LEMBAR JURNAL REFLEKSI MURID
                    </h4>
                    <p className="text-xs font-semibold text-[#047857]">
                      {spec.name}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <p><strong>Nama Murid:</strong> {previewReflectionEntry.studentName}</p>
                    <p><strong>Kelas:</strong> {previewReflectionEntry.className}</p>
                    <p><strong>Konteks:</strong> {previewReflectionEntry.contextType}</p>
                    <p><strong>Tanggal:</strong> {previewReflectionEntry.date}</p>
                    <p className="sm:col-span-2">
                      <strong>Topik / Mata Pelajaran:</strong> {previewReflectionEntry.subject}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {spec.fields.map((f) => (
                      <div key={f.key}>
                        <p className="font-bold text-slate-900 mb-1">{f.label}</p>
                        <p className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 whitespace-pre-line leading-relaxed">
                          {(previewReflectionEntry.answers[f.key] || '-').trim()}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-center text-xs">
                    <div className="space-y-12">
                      <p className="font-semibold">Guru Pengampu / Pembimbing</p>
                      <p className="font-bold underline">{pklProfile.schoolAdvisor}</p>
                    </div>
                    <div className="space-y-12">
                      <p className="font-semibold">Murid</p>
                      <p className="font-bold underline">{previewReflectionEntry.studentName}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <GoogleDrivePickerModal
        isOpen={isDrivePickerOpen}
        onClose={() => setIsDrivePickerOpen(false)}
        title="Pilih / Unggah Bukti Kegiatan PKL ke Google Drive"
        initialFilter="all"
        onSelectFile={(file) => {
          setPklPhotoName(file.name);
          setPklPhotoUrl(file.webViewLink || file.previewUrl);
          showToast(`Bukti "${file.name}" ditautkan dari Google Drive.`);
        }}
      />
    </div>
  );
};
