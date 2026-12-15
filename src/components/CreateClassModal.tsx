import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  KeyRound,
  CheckCircle2,
  Copy,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Save,
} from 'lucide-react';
import { UserRole } from './Navbar';
import { postClassToSheets } from '../services/appsScriptSync';

export interface ClassChannel {
  id: string;
  name: string;
  unread: boolean;
}

export interface ClassItem {
  id: string;
  name: string;
  teacher: string;
  members: number;
  color: string;
  initials: string;
  code?: string;
  grade?: string;
  department?: string;
  subject?: string;
  channels: ClassChannel[];
}

export interface EditableClassData {
  id: string;
  title: string;
  teacher: string;
  class: string;
  major: string;
  code: string;
  students: number;
  desc: string;
}

interface CreateClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRole: UserRole;
  onAddClass: (newClass: ClassItem) => void;
  existingClasses: ClassItem[];
  editingClass?: EditableClassData | null;
  onUpdateClass?: (updated: {
    id: string;
    name: string;
    subject: string;
    teacher: string;
    department: string;
    code: string;
    members: number;
    desc: string;
  }) => void;
}

const COLOR_OPTIONS = [
  { id: 'bg-[#059669]', name: 'Emerald', preview: 'bg-[#059669]' },
  { id: 'bg-[#0EA5E9]', name: 'Biru Laut', preview: 'bg-[#0EA5E9]' },
  { id: 'bg-[#F59E0B]', name: 'Amber', preview: 'bg-[#F59E0B]' },
  { id: 'bg-[#4F46E5]', name: 'Indigo', preview: 'bg-[#4F46E5]' },
];

export interface MajorDefinition {
  code: string;
  name: string;
  fullName: string;
  defaultColor: string;
  subjects: string[];
}

export const STANDARD_SMK_SUBJECTS: string[] = [
  'Pendidikan Agama dan Budi Pekerti',
  'Pendidikan Pancasila',
  'Bahasa Indonesia',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan',
  'Sejarah',
  'Seni Budaya',
  'Bahasa Jawa',
  'Matematika',
  'Bahasa Inggris',
  'Informatika',
  'Projek Ilmu Pengetahuan Alam dan Sosial',
  'Dasar-dasar Program Keahlian',
  'Mata Pelajaran Konsentrasi Keahlian',
  'Kreativitas, Inovasi, dan Kewirausahaan',
  'Mata Pelajaran Pilihan',
  'Bimbingan Konseling',
  'Koding dan Kecerdasan Artifisial',
];

export const SMKN1_SIDAYU_MAJORS: MajorDefinition[] = [
  {
    code: 'TKR',
    name: 'TKR (Teknik Kendaraan Ringan)',
    fullName: 'Teknik Kendaraan Ringan',
    defaultColor: 'bg-[#F59E0B]',
    subjects: STANDARD_SMK_SUBJECTS,
  },
  {
    code: 'TITL',
    name: 'TITL (Teknik Instalasi Tenaga Listrik)',
    fullName: 'Teknik Instalasi Tenaga Listrik',
    defaultColor: 'bg-[#0EA5E9]',
    subjects: STANDARD_SMK_SUBJECTS,
  },
  {
    code: 'APHPi',
    name: 'APHPi (Agribisnis Pengolahan Hasil Perikanan)',
    fullName: 'Agribisnis Pengolahan Hasil Perikanan',
    defaultColor: 'bg-[#10B981]',
    subjects: STANDARD_SMK_SUBJECTS,
  },
  {
    code: 'TKJ',
    name: 'TKJ (Teknik Komputer dan Jaringan)',
    fullName: 'Teknik Komputer dan Jaringan',
    defaultColor: 'bg-[#4F46E5]',
    subjects: STANDARD_SMK_SUBJECTS,
  },
  {
    code: 'UMUM',
    name: 'UMUM (Umum / Lintas Jurusan)',
    fullName: 'Umum / Lintas Jurusan',
    defaultColor: 'bg-[#059669]',
    subjects: STANDARD_SMK_SUBJECTS,
  },
];

const MANUAL_SUBJECT_VALUE = '__MANUAL__';

export const CreateClassModal: React.FC<CreateClassModalProps> = ({
  isOpen,
  onClose,
  activeRole,
  onAddClass,
  existingClasses,
  editingClass = null,
  onUpdateClass,
}) => {
  const isEditMode = Boolean(editingClass);
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(
    activeRole === 'Siswa' ? 'join' : 'create'
  );

  // Create / Edit form state
  const [majorCode, setMajorCode] = useState('TKJ');
  const [subject, setSubject] = useState(STANDARD_SMK_SUBJECTS[0]);
  const [isManualSubject, setIsManualSubject] = useState(false);
  const [manualSubject, setManualSubject] = useState('');
  const [className, setClassName] = useState('X TKJ 3');
  const [teacherName, setTeacherName] = useState(
    activeRole === 'Guru' ? 'Wahyu Wibowo, S.Pd.' : 'Guru Pengampu SMKN 1 Sidayu'
  );
  const [membersCount, setMembersCount] = useState(36);
  const [selectedColor, setSelectedColor] = useState('bg-[#059669]');
  const [classCode, setClassCode] = useState(
    () => 'SMK-TKJ-' + Math.floor(1000 + Math.random() * 9000)
  );
  const [classDesc, setClassDesc] = useState('');
  const [showExtra, setShowExtra] = useState(false);

  // Join form state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState('');
  const [createdSuccessClass, setCreatedSuccessClass] = useState<ClassItem | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCreatedSuccessClass(null);
    setJoinCodeInput('');
    setJoinError('');

    if (editingClass) {
      setActiveTab('create');
      const matchedMajor =
        SMKN1_SIDAYU_MAJORS.find((m) => m.code.toUpperCase() === editingClass.major.toUpperCase())
          ?.code || 'TKJ';
      setMajorCode(matchedMajor);
      setClassName(editingClass.class);
      setTeacherName(editingClass.teacher);
      setMembersCount(editingClass.students);
      setClassCode(editingClass.code);
      setClassDesc(editingClass.desc);
      if (STANDARD_SMK_SUBJECTS.includes(editingClass.title)) {
        setIsManualSubject(false);
        setSubject(editingClass.title);
        setManualSubject('');
      } else {
        setIsManualSubject(true);
        setManualSubject(editingClass.title);
      }
      setShowExtra(true);
    } else {
      setActiveTab(activeRole === 'Siswa' ? 'join' : 'create');
      setMajorCode('TKJ');
      setSubject(STANDARD_SMK_SUBJECTS[0]);
      setIsManualSubject(false);
      setManualSubject('');
      setClassName('X TKJ 3');
      setTeacherName(activeRole === 'Guru' ? 'Wahyu Wibowo, S.Pd.' : 'Guru Pengampu SMKN 1 Sidayu');
      setMembersCount(36);
      setClassCode('SMK-TKJ-' + Math.floor(1000 + Math.random() * 9000));
      setClassDesc('');
      setShowExtra(false);
    }
  }, [isOpen, editingClass, activeRole]);

  if (!isOpen) return null;

  const selectedMajor =
    SMKN1_SIDAYU_MAJORS.find((m) => m.code === majorCode) || SMKN1_SIDAYU_MAJORS[3];

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  const handleMajorChange = (code: string) => {
    setMajorCode(code);
    const maj = SMKN1_SIDAYU_MAJORS.find((m) => m.code === code);
    if (maj) {
      if (!isManualSubject && !maj.subjects.includes(subject)) {
        setSubject(maj.subjects[0]);
      }
      setClassName(maj.code === 'UMUM' ? 'X Semua Jurusan' : `X ${maj.code} 1`);
      setClassCode(`SMK-${maj.code}-${Math.floor(1000 + Math.random() * 9000)}`);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSubject = isManualSubject ? manualSubject.trim() : subject.trim();
    if (!className.trim() || !resolvedSubject) return;

    if (editingClass && onUpdateClass) {
      onUpdateClass({
        id: editingClass.id,
        name: className.trim(),
        subject: resolvedSubject,
        teacher: teacherName.trim() || 'Guru Pengampu',
        department: majorCode,
        code: classCode.trim() || editingClass.code,
        members: Number(membersCount) || 36,
        desc:
          classDesc.trim() ||
          `Ruang belajar ${className.trim()} dengan pengampu ${teacherName.trim() || 'Guru Pengampu'}.`,
      });
      handleCloseReset();
      return;
    }

    const newClass: ClassItem = {
      id: `class-${Date.now()}`,
      name: className.trim(),
      teacher: teacherName.trim() || 'Guru Pengampu',
      members: Number(membersCount) || 36,
      color: selectedColor,
      initials: getInitials(className),
      code: classCode,
      department: majorCode,
      subject: resolvedSubject,
      channels: [
        { id: 'general', name: 'Diskusi', unread: false },
        { id: 'materi', name: 'Materi', unread: false },
        { id: 'tugas', name: 'Tugas & Kuis', unread: false },
      ],
    };

    onAddClass(newClass);
    setCreatedSuccessClass(newClass);

    postClassToSheets({
      id: newClass.id,
      name: `${newClass.name} - ${newClass.subject}`,
      major: selectedMajor.name,
      teacher: newClass.teacher,
      members: newClass.members,
      code: newClass.code,
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setJoinError('Masukkan kode kelas dari guru Anda.');
      return;
    }

    const found = existingClasses.find(
      (c) => c.code?.toUpperCase() === cleanCode || c.id.toUpperCase() === cleanCode
    );

    if (found) {
      onAddClass(found);
      setCreatedSuccessClass(found);
      setJoinError('');
    } else {
      const joinedClass: ClassItem = {
        id: `class-joined-${Date.now()}`,
        name: `Kelas ${cleanCode}`,
        subject: 'Mata Pelajaran Kejuruan',
        teacher: 'Guru Pengampu SMKN 1 Sidayu',
        members: 36,
        color: 'bg-[#059669]',
        initials: 'KB',
        code: cleanCode,
        department: 'TKJ',
        channels: [
          { id: 'general', name: 'Diskusi', unread: false },
          { id: 'materi', name: 'Materi', unread: true },
          { id: 'tugas', name: 'Tugas & Kuis', unread: false },
        ],
      };
      onAddClass(joinedClass);
      setCreatedSuccessClass(joinedClass);
      setJoinError('');
    }
  };

  const handleCloseReset = () => {
    setCreatedSuccessClass(null);
    setJoinCodeInput('');
    setJoinError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {createdSuccessClass
                ? 'Kelas Siap Digunakan'
                : isEditMode
                ? 'Edit Data Kelas'
                : activeTab === 'create'
                ? 'Buat Kelas Baru'
                : 'Gabung ke Kelas'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">LMS SMKN 1 Sidayu Gresik</p>
          </div>
          <button
            type="button"
            onClick={handleCloseReset}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success View */}
        {createdSuccessClass ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-[#059669] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{createdSuccessClass.name}</h3>
              <p className="text-xs text-slate-500 mt-1">
                Pengampu: {createdSuccessClass.teacher}
              </p>
            </div>

            {createdSuccessClass.code && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div className="text-left">
                  <span className="text-xs text-slate-500 block">Kode Gabung Kelas</span>
                  <span className="text-base font-mono font-bold text-[#047857]">
                    {createdSuccessClass.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(createdSuccessClass.code || '');
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#059669]" />
                  <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCloseReset}
              className="w-full py-2.5 px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold cursor-pointer"
            >
              Selesai
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
            {/* Segmented Switch (Create/Join only) */}
            {!isEditMode && (
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('create')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'create'
                      ? 'bg-white text-[#047857] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Buat Kelas Baru
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('join')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'join'
                      ? 'bg-white text-[#047857] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Gabung dengan Kode
                </button>
              </div>
            )}

            {activeTab === 'join' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Masukkan Kode Kelas
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => {
                        setJoinCodeInput(e.target.value);
                        setJoinError('');
                      }}
                      placeholder="Contoh: SMK-TKJ-101"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>
                  {joinError && <p className="text-xs text-rose-600 mt-1.5">{joinError}</p>}
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    Atau pilih cepat contoh kode kelas:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { code: 'SMK-TKJ-101', label: 'X TKJ 1 · Pemrograman Web' },
                      { code: 'SMK-TKR-102', label: 'X TKR 1 · Mesin Otomotif' },
                      { code: 'SMK-TITL-201', label: 'XI TITL 1 · Motor Listrik' },
                      { code: 'SMK-APHP-105', label: 'X APHPi 1 · Hasil Ikan' },
                    ].map((s) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => setJoinCodeInput(s.code)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 text-left cursor-pointer"
                      >
                        <span className="text-xs font-mono font-bold text-[#047857] block">
                          {s.code}
                        </span>
                        <span className="text-xs text-slate-600 block truncate">{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold cursor-pointer"
                >
                  Gabung Kelas Sekarang
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jurusan
                    </label>
                    <select
                      value={majorCode}
                      onChange={(e) => handleMajorChange(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      {SMKN1_SIDAYU_MAJORS.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.code} · {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Rombel / Kelas
                    </label>
                    <input
                      type="text"
                      required
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="Contoh: X TKJ 3"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Mata Pelajaran
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualSubject((prev) => !prev);
                        if (!isManualSubject && !manualSubject.trim()) {
                          setManualSubject('');
                        }
                      }}
                      className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                    >
                      {isManualSubject ? 'Pilih dari Daftar Mapel' : '+ Buat Manual'}
                    </button>
                  </div>

                  {isManualSubject ? (
                    <input
                      type="text"
                      required
                      value={manualSubject}
                      onChange={(e) => setManualSubject(e.target.value)}
                      placeholder="Ketik nama mata pelajaran secara manual..."
                      className="w-full px-3 py-2.5 text-sm border border-emerald-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  ) : (
                    <select
                      value={subject}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === MANUAL_SUBJECT_VALUE) {
                          setIsManualSubject(true);
                          setManualSubject('');
                        } else {
                          setSubject(val);
                        }
                      }}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    >
                      {selectedMajor.subjects.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                      <option value={MANUAL_SUBJECT_VALUE}>
                        + Buat Manual (Ketik Nama Mapel Sendiri)...
                      </option>
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Guru Pengampu
                    </label>
                    <input
                      type="text"
                      value={teacherName}
                      onChange={(e) => setTeacherName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kode Gabung Kelas
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={classCode}
                        onChange={(e) => setClassCode(e.target.value)}
                        className="flex-1 px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setClassCode(
                            `SMK-${majorCode}-${Math.floor(1000 + Math.random() * 9000)}`
                          )
                        }
                        className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                        title="Buat kode acak"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Collapsible Optional Settings */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowExtra((p) => !p)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <span>Pengaturan Tambahan (Jumlah Murid &amp; Warna)</span>
                    {showExtra ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showExtra && (
                    <div className="p-3.5 space-y-3 text-xs border-t border-slate-200">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Jumlah Murid
                          </label>
                          <input
                            type="number"
                            value={membersCount}
                            onChange={(e) => setMembersCount(Number(e.target.value))}
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Warna Kartu</label>
                          <div className="flex items-center gap-2 pt-1">
                            {COLOR_OPTIONS.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedColor(c.id)}
                                aria-label={c.name}
                                className={`w-7 h-7 rounded-full ${c.preview} cursor-pointer ${
                                  selectedColor === c.id ? 'ring-2 ring-offset-2 ring-slate-800' : ''
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      {isEditMode && (
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Deskripsi Singkat Kelas
                          </label>
                          <textarea
                            rows={2}
                            value={classDesc}
                            onChange={(e) => setClassDesc(e.target.value)}
                            placeholder="Ringkasan kompetensi atau materi kelas..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl resize-none"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isEditMode ? (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Perubahan</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Buat Kelas Sekarang</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
