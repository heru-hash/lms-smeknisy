import React, { useState } from 'react';
import {
  ShieldCheck,
  TrendingUp,
  Users,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  MessageSquare,
  Search,
  Printer,
  ChevronRight,
  X,
} from 'lucide-react';
import { SchoolLogo } from './SchoolLogo';
import { useToast } from './ToastContext';

interface PrincipalMonitoringViewProps {
  onInspectClass?: (className: string) => void;
  onOpenSheetsModal?: () => void;
}

export const PrincipalMonitoringView: React.FC<PrincipalMonitoringViewProps> = ({
  onInspectClass,
  onOpenSheetsModal,
}) => {
  const { showToast } = useToast();
  const [selectedMajorFilter, setSelectedMajorFilter] = useState<'ALL' | 'TKR' | 'TITL' | 'APHPi' | 'TKJ'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeacherModal, setSelectedTeacherModal] = useState<any | null>(null);
  const [supervisionNotes, setSupervisionNotes] = useState<{ [key: string]: string }>({
    'Wahyu Wibowo, S.Pd.': 'Pembelajaran daring aktif, modul web lengkap.',
    'Hadi Prayitno, S.T.': 'Praktik otomotif tertib, dokumentasi baik.',
  });
  const [noteInput, setNoteInput] = useState('');

  const departmentStats = [
    {
      code: 'TKR',
      name: 'Teknik Kendaraan Ringan',
      kaprogli: 'Hadi Prayitno, S.T.',
      classes: 4,
      students: 140,
      kbmProgress: 98,
      akmPassingRate: 89.5,
      avgScore: 83.2,
      attendanceRate: 95.8,
      status: 'Sangat Tertib',
    },
    {
      code: 'TITL',
      name: 'Teknik Instalasi Tenaga Listrik',
      kaprogli: 'Agus Santoso, S.T.',
      classes: 4,
      students: 138,
      kbmProgress: 96,
      akmPassingRate: 92.0,
      avgScore: 84.5,
      attendanceRate: 94.2,
      status: 'Sangat Tertib',
    },
    {
      code: 'APHPi',
      name: 'Agribisnis Pengolahan Hasil Perikanan',
      kaprogli: 'Nurul Hidayati, S.Pi.',
      classes: 4,
      students: 144,
      kbmProgress: 97,
      akmPassingRate: 93.8,
      avgScore: 86.8,
      attendanceRate: 96.5,
      status: 'Unggul',
    },
    {
      code: 'TKJ',
      name: 'Teknik Komputer dan Jaringan',
      kaprogli: 'Wahyu Wibowo, S.Pd.',
      classes: 4,
      students: 144,
      kbmProgress: 99,
      akmPassingRate: 91.2,
      avgScore: 85.0,
      attendanceRate: 95.0,
      status: 'Sangat Tertib',
    },
  ];

  const teacherSupervisionList = [
    {
      nip: '198506142010011012',
      name: 'Wahyu Wibowo, S.Pd.',
      major: 'TKJ',
      subject: 'Pemrograman Web & Mobile',
      classes: ['X TKJ 1', 'XII TKJ 1'],
      studentsCount: 68,
      kbmDone: 18,
      kbmTotal: 18,
      modulesUploaded: 12,
      avgQuizScore: 85.4,
      passPercentage: 94,
      lastActivity: '15 menit lalu',
      statusKBM: 'Tepat Waktu',
    },
    {
      nip: '198203152009021008',
      name: 'Hadi Prayitno, S.T.',
      major: 'TKR',
      subject: 'Pemeliharaan Mesin Otomotif',
      classes: ['X TKR 1', 'XI TKR 2'],
      studentsCount: 70,
      kbmDone: 17,
      kbmTotal: 18,
      modulesUploaded: 10,
      avgQuizScore: 83.2,
      passPercentage: 90,
      lastActivity: '1 jam lalu',
      statusKBM: 'Tepat Waktu',
    },
    {
      nip: '198407222011011009',
      name: 'Agus Santoso, S.T.',
      major: 'TITL',
      subject: 'Instalasi Motor Listrik & Otomasi',
      classes: ['XI TITL 1', 'XII TITL 1'],
      studentsCount: 68,
      kbmDone: 16,
      kbmTotal: 18,
      modulesUploaded: 11,
      avgQuizScore: 84.1,
      passPercentage: 92,
      lastActivity: '3 jam lalu',
      statusKBM: 'Tepat Waktu',
    },
    {
      nip: '198811052014022003',
      name: 'Nurul Hidayati, S.Pi.',
      major: 'APHPi',
      subject: 'Pengolahan & Mutu Hasil Perikanan',
      classes: ['X APHPi 1', 'XI APHPi 1'],
      studentsCount: 72,
      kbmDone: 18,
      kbmTotal: 18,
      modulesUploaded: 14,
      avgQuizScore: 86.8,
      passPercentage: 95,
      lastActivity: '30 menit lalu',
      statusKBM: 'Tepat Waktu',
    },
    {
      nip: '197904122005011004',
      name: 'Budi Santoso, M.T.',
      major: 'TKJ',
      subject: 'Administrasi Infrastruktur Jaringan',
      classes: ['XI TKJ 2'],
      studentsCount: 34,
      kbmDone: 17,
      kbmTotal: 18,
      modulesUploaded: 16,
      avgQuizScore: 84.0,
      passPercentage: 91,
      lastActivity: '2 jam lalu',
      statusKBM: 'Tepat Waktu',
    },
  ];

  const filteredTeachers = teacherSupervisionList.filter((t) => {
    const matchMajor = selectedMajorFilter === 'ALL' || t.major === selectedMajorFilter;
    const matchSearch =
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.nip.includes(searchQuery);
    return matchMajor && matchSearch;
  });

  const handleSaveSupervisionNote = (teacherName: string) => {
    if (!noteInput.trim()) return;
    setSupervisionNotes((prev) => ({
      ...prev,
      [teacherName]: noteInput.trim(),
    }));
    setSelectedTeacherModal(null);
    setNoteInput('');
    showToast(`Catatan supervisi untuk ${teacherName} berhasil disimpan.`);
  };

  return (
    <div className="space-y-6">
      {/* Clean Executive Header */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex p-2.5 bg-slate-50 rounded-xl border border-slate-200 shrink-0">
            <SchoolLogo size="md" className="h-12 w-auto max-h-[48px]" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#047857] mb-1">
              Supervisi Kepala Sekolah · T.P. 2026/2027 · Akreditasi A
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Monitoring KBM &amp; Mutu Sekolah
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Pantau keterlaksanaan KBM, ketuntasan ujian AKM, kehadiran murid, dan catatan supervisi untuk 4 jurusan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-[#059669] hover:bg-[#047857] text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Laporan</span>
          </button>

          {onOpenSheetsModal && (
            <button
              type="button"
              onClick={onOpenSheetsModal}
              className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
              <span>Database Sheets</span>
            </button>
          )}
        </div>
      </section>

      {/* 4 Clean KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Keterlaksanaan KBM</span>
            <Calendar className="w-4 h-4 text-[#059669]" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">97.8%</p>
          <p className="text-xs text-[#047857] font-medium mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>68 dari 70 jam terlaksana</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Ketuntasan Ujian AKM</span>
            <Award className="w-4 h-4 text-[#059669]" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">91.4%</p>
          <p className="text-xs text-slate-600 font-medium mt-1 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-[#059669]" />
            <span>Rata-rata: 84.7 (KKM 75)</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Presensi Murid</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">95.2%</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">1.428 murid terpantau</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Modul Ajar Tersedia</span>
            <BookOpen className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">156</p>
          <p className="text-xs text-[#047857] font-medium mt-1">100% guru telah mengunggah</p>
        </div>
      </section>

      {/* 4 Program Keahlian */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#059669]" />
              <span>Rekapitulasi 4 Program Keahlian</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan keterlaksanaan KBM dan ketuntasan asesmen per jurusan
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto">
            {(['ALL', 'TKR', 'TITL', 'APHPi', 'TKJ'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMajorFilter(m)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                  selectedMajorFilter === m
                    ? 'bg-white text-[#047857] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'ALL' ? 'Semua' : m}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {departmentStats
            .filter((d) => selectedMajorFilter === 'ALL' || d.code === selectedMajorFilter)
            .map((dept) => (
              <div
                key={dept.code}
                className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold text-slate-900">{dept.code}</span>
                    <span className="font-semibold text-[#047857]">{dept.status}</span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">{dept.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">Kaprogli: {dept.kaprogli}</p>

                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs font-medium mb-1">
                        <span className="text-slate-600">KBM Terlaksana</span>
                        <span className="text-[#047857] font-bold tabular-nums">{dept.kbmProgress}%</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-[#059669] h-full rounded-full"
                          style={{ width: `${dept.kbmProgress}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-xs">
                      <div>
                        <span className="text-slate-500 block">Tuntas AKM</span>
                        <span className="font-bold text-slate-900 tabular-nums">{dept.akmPassingRate}%</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Rata-rata</span>
                        <span className="font-bold text-slate-900 tabular-nums">{dept.avgScore}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Presensi</span>
                        <span className="font-bold text-slate-900 tabular-nums">{dept.attendanceRate}%</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Rombel / Murid</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {dept.classes} / {dept.students}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-200 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => onInspectClass && onInspectClass(dept.code)}
                    className="text-xs font-semibold text-[#047857] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Tinjau Kelas</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Tabel Supervisi Guru */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#059669]" />
              <span>Supervisi Guru &amp; Keterlaksanaan KBM</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan catatan supervisi atau tinjau ruang kelas guru secara langsung
            </p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru, NIP, atau mapel..."
              className="pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] w-full sm:w-72"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-50 text-slate-700 text-xs font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Guru &amp; Mata Pelajaran</th>
                <th className="py-3 px-3">Kelas</th>
                <th className="py-3 px-3 text-center">KBM</th>
                <th className="py-3 px-3 text-center">Ketuntasan</th>
                <th className="py-3 px-4">Catatan Supervisi</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeachers.map((t) => (
                <tr key={t.nip} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{t.name}</div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {t.major} · {t.subject}
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                      NIP: {t.nip}
                    </div>
                  </td>

                  <td className="py-3 px-3 text-xs text-slate-700">
                    <div className="font-medium">{t.classes.join(', ')}</div>
                    <span className="text-slate-400 tabular-nums">{t.studentsCount} Murid</span>
                  </td>

                  <td className="py-3 px-3 text-center tabular-nums">
                    <div className="font-bold text-slate-900">
                      {t.kbmDone}/{t.kbmTotal} TM
                    </div>
                    <span className="text-xs text-[#047857]">{t.statusKBM}</span>
                  </td>

                  <td className="py-3 px-3 text-center tabular-nums">
                    <div className="font-bold text-[#047857]">{t.passPercentage}%</div>
                    <span className="text-xs text-slate-500">Rata-rata {t.avgQuizScore}</span>
                  </td>

                  <td className="py-3 px-4 max-w-xs text-xs">
                    {supervisionNotes[t.name] ? (
                      <p className="text-slate-700 italic">&ldquo;{supervisionNotes[t.name]}&rdquo;</p>
                    ) : (
                      <span className="text-slate-400">Belum ada catatan</span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTeacherModal(t);
                          setNoteInput(supervisionNotes[t.name] || '');
                        }}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                        title="Beri catatan supervisi"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectClass && onInspectClass(t.classes[0])}
                        className="px-3 py-2 bg-[#059669] hover:bg-[#047857] text-white rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Tinjau</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Catatan Supervisi */}
      {selectedTeacherModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Catatan Supervisi Guru</h3>
                <p className="text-xs text-slate-500">
                  {selectedTeacherModal.name} · {selectedTeacherModal.subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeacherModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Evaluasi atau Apresiasi KBM
              </label>
              <textarea
                rows={4}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Tulis catatan supervisi untuk guru pengampu..."
                className="w-full text-sm p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedTeacherModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleSaveSupervisionNote(selectedTeacherModal.name)}
                className="px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
