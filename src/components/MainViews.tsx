import React, { useState, useEffect, useRef } from 'react';
import { UserRole, getUserInfoByRole } from './Navbar';
import { useToast } from './ToastContext';
import {
  BookOpen,
  Clock,
  GraduationCap,
  Search,
  ArrowRight,
  ArrowLeft,
  Award,
  Plus,
  RefreshCw,
  X,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  MessageSquare,
  FolderOpen,
  ClipboardList,
  Video,
  Copy,
  Send,
  Paperclip,
  ThumbsUp,
  Upload,
  Printer,
  Mic,
  MicOff,
  VideoOff,
  PhoneOff,
  KeyRound,
  HelpCircle,
  Play,
  Check,
  Smile,
  SmilePlus,
  Bell,
  BellOff,
  Hash,
  Megaphone,
  NotebookPen,
  MessageCircle,
  Eye,
  FileText,
  Pencil,
  Trash2,
  MoreHorizontal,
  MoreVertical,
  HardDrive,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { AKMQuizPlayerModal } from './AKMQuizPlayerModal';
import {
  CreateAssignmentQuizModal,
  AKMQuestion,
  AssignmentData,
  QuizData,
} from './CreateAssignmentQuizModal';
import {
  coverAphpi,
  coverTitl,
  coverTkj,
  coverTkr,
  diagramTopologiJaringan,
  resolveSchoolImageUrl,
} from '../assets/schoolAssets';
import { CreateClassModal, ClassItem, EditableClassData } from './CreateClassModal';
import { PrincipalMonitoringView } from './PrincipalMonitoringView';
import { TeamsChatView } from './TeamsChatView';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import { StudentJournalView } from './StudentJournalView';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { WorkspaceConfirmModal, WorkspaceConfirmRequest } from './WorkspaceConfirmModal';
import { fetchClassesFromSheets, fetchGradesFromSheets } from '../services/appsScriptSync';
import {
  clearLmsCache,
  CloudUserProfile,
  createCloudClass,
  createCloudPost,
  createCloudTask,
  deleteCloudClass,
  deleteCloudMaterial,
  deleteCloudPost,
  deleteCloudTask,
  formatFirestoreErrorMessage,
  listCloudClasses,
  listCloudGrades,
  listCloudTasks,
  listMaterialsForCourse,
  listPostsForCourse,
  saveCloudMaterial,
  toggleCloudPostLike,
  updateCloudClass,
  updateCloudMaterial,
  updateCloudPostContent,
  validateDriveLinkViaApi,
} from '../services/firestoreLms';
import {
  DriveFileItem,
  hasWorkspaceSessionToken,
  LMS_SHEET_DEFINITIONS,
  loadActiveSpreadsheetMeta,
  readSheetRecords,
  syncSheetTabRows,
} from '../services/googleWorkspace';
import { isValidHttpsUrl } from '../firebase';
import type { ManagedSessionProfile } from '../services/managedAuth';

export interface CourseItem {
  id: string;
  title: string;
  teacher: string;
  class: string;
  major: string;
  code: string;
  modules: number;
  students: number;
  progress: number;
  desc: string;
}

interface PostReply {
  id: number;
  author: string;
  time: string;
  text: string;
}

interface PostReaction {
  emoji: string;
  count: number;
  reacted?: boolean;
}

interface PostItem {
  id: number | string;
  courseId: string;
  channel: string;
  postKind?: 'discussion' | 'announcement';
  announcementTitle?: string;
  author: string;
  role: string;
  time: string;
  content: string;
  attachment: string | null;
  attachmentUrl?: string;
  likes: number;
  likedByMe?: boolean;
  reactions?: PostReaction[];
  replies: PostReply[];
}

interface ClassNoteItem {
  id: number;
  courseId: string;
  section: string;
  title: string;
  author: string;
  updatedAt: string;
  content: string;
}

const DEFAULT_CHANNELS = ['Umum', 'Materi & Modul', 'Diskusi Praktikum', 'Persiapan Ujian'];

const DISCUSSION_EMOJIS = ['👍', '❤️', '👏', '🎉', '💡', '🔥', '✅', '😊', '🙏', '💻', '📚', '❓'];

interface MaterialItem {
  id: number | string;
  courseId: string;
  name: string;
  type: string;
  size: string;
  uploadedBy: string;
  date: string;
  completed?: boolean;
  fileUrl?: string;
  fileMime?: string;
}

const MATERIALS_STORAGE_KEY = 'smkn1_sidayu_lms_materials_v1';

const INITIAL_MATERIALS: MaterialItem[] = [
  {
    id: 1,
    courseId: 'cls-1',
    name: 'Modul 1 · Pengantar & Keselamatan Kerja Bengkel/Lab.pdf',
    type: 'PDF',
    size: '1.8 MB',
    uploadedBy: 'Wahyu Wibowo, S.Pd.',
    date: '12 Okt 2026',
    completed: true,
  },
  {
    id: 2,
    courseId: 'cls-1',
    name: 'Modul 4 · Layout Web Responsif & Tailwind CSS.pdf',
    type: 'PDF',
    size: '2.4 MB',
    uploadedBy: 'Wahyu Wibowo, S.Pd.',
    date: '15 Okt 2026',
    completed: true,
  },
  {
    id: 3,
    courseId: 'cls-1',
    name: 'Lembar Kerja Praktikum Murid (LKPD).docx',
    type: 'DOCX',
    size: '640 KB',
    uploadedBy: 'Wahyu Wibowo, S.Pd.',
    date: '16 Okt 2026',
    completed: false,
  },
];

const detectMaterialType = (fileName: string, mime?: string): string => {
  const extMatch = fileName.trim().match(/\.([a-zA-Z0-9]+)$/);
  if (extMatch) {
    return extMatch[1].toUpperCase();
  }
  if (mime) {
    if (mime.includes('pdf')) return 'PDF';
    if (mime.includes('word') || mime.includes('document')) return 'DOCX';
    if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PPTX';
    if (mime.includes('sheet') || mime.includes('excel')) return 'XLSX';
    if (mime.startsWith('image/')) return mime.split('/')[1].toUpperCase();
    if (mime.startsWith('video/')) return mime.split('/')[1].toUpperCase();
    if (mime.startsWith('audio/')) return mime.split('/')[1].toUpperCase();
  }
  return 'BERKAS';
};

const formatFileSizeLabel = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
};

interface TaskItem {
  id: number | string;
  title: string;
  course: string;
  due: string;
  points: string;
  status: string;
  type: 'quiz' | 'assignment';
  questions?: AKMQuestion[];
  instructions?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentSize?: string;
  submissionText?: string;
  submissionFileName?: string;
  submissionFileUrl?: string;
  submissionFileType?: string;
  submissionFileSize?: string;
}

function getCourseCover(major: string): string {
  const m = major.toUpperCase();
  if (m.includes('TKR')) return coverTkr;
  if (m.includes('TITL')) return coverTitl;
  if (m.includes('APHP')) return coverAphpi;
  return coverTkj;
}

const CourseCoverImage: React.FC<{ major: string; title: string; className?: string }> = ({
  major,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-800 flex items-center justify-center p-4">
        <BookOpen className="w-8 h-8 text-emerald-400/60" />
      </div>
    );
  }
  return (
    <img
      src={getCourseCover(major)}
      alt={`Sampul mata pelajaran ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

const TASKS_STORAGE_KEY = 'smkn1sidayu_tasks_v1';

const normalizeTaskQuestions = (questions?: AKMQuestion[]): AKMQuestion[] | undefined => {
  if (!Array.isArray(questions)) return undefined;
  return questions.map((q) => ({
    ...q,
    questionImage: resolveSchoolImageUrl(q.questionImage) ?? q.questionImage,
    options: Array.isArray(q.options)
      ? q.options.map((opt) => ({
          ...opt,
          image: resolveSchoolImageUrl(opt.image) ?? opt.image,
        }))
      : q.options,
  }));
};

const akmSampleQuestions: AKMQuestion[] = [
  {
    id: 1,
    type: 'pilihan_ganda',
    text: 'Perhatikan diagram topologi jaringan komputer di atas. Komponen berlabel [A] yang bertugas menghubungkan dua subnet jaringan yang berbeda dan meneruskan paket data IP adalah...',
    questionImage: diagramTopologiJaringan,
    points: 20,
    explanation:
      'Router bekerja pada OSI Layer 3 (Network Layer) untuk merutekan paket data antar subnet jaringan yang berbeda.',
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
    text: 'Berdasarkan wacana arsitektur frontend web modern, tentukan semua pernyataan yang benar mengenai fungsi HTML5 dan CSS3.',
    points: 20,
    explanation:
      'HTML5 mendefinisikan struktur konten, sedangkan CSS3 mengatur tampilan visual dan responsivitas layar.',
    options: [
      { id: 'A', text: 'HTML5 mendefinisikan struktur dan semantik konten web.' },
      { id: 'B', text: 'CSS3 mengatur tata letak visual, warna, dan responsivitas.' },
      { id: 'C', text: 'HTML5 bertugas langsung mengeksekusi query database PostgreSQL di server.' },
      { id: 'D', text: 'CSS3 Media Queries memungkinkan tampilan web menyesuaikan layar ponsel.' },
    ],
    correctOptionIds: ['A', 'B', 'D'],
  },
  {
    id: 3,
    type: 'menjodohkan',
    text: 'Jodohkan protokol jaringan standar di kolom kiri dengan nomor port bawaan yang sesuai di kolom kanan:',
    points: 20,
    explanation: 'HTTP berjalan pada port 80, HTTPS port 443, SSH port 22, dan DNS port 53.',
    matchingPairs: [
      { left: 'HTTP (Hypertext Transfer Protocol)', right: 'Port 80' },
      { left: 'HTTPS (HTTP Secure / SSL/TLS)', right: 'Port 443' },
      { left: 'SSH (Secure Shell Remote Login)', right: 'Port 22' },
      { left: 'DNS (Domain Name System Resolver)', right: 'Port 53' },
    ],
  },
  {
    id: 4,
    type: 'drag_drop',
    text: 'Tempatkan komponen arsitektur web berikut ke kotak fungsi yang tepat:',
    points: 20,
    explanation:
      'Client mengirim permintaan, Web Server memproses logika, dan Database menyimpan data permanen.',
    dragTargets: [
      { id: 't1', label: '1. Mengirim permintaan HTTP dari peramban murid' },
      { id: 't2', label: '2. Memproses logika aplikasi dan routing backend' },
      { id: 't3', label: '3. Menyimpan data akun, nilai, dan modul secara permanen' },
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
    text: 'Tentukan apakah setiap pernyataan berikut Benar atau Salah terkait keamanan aplikasi web:',
    points: 20,
    explanation:
      'Mode DEBUG=False wajib diterapkan di produksi, kata sandi di-hash, dan token CSRF melindungi formulir.',
    statements: [
      {
        id: 's1',
        statement: 'Kunci jawaban ujian aman jika dihitung langsung di browser murid.',
        isTrue: false,
      },
      {
        id: 's2',
        statement: 'Kata sandi pengguna wajib disimpan dalam bentuk hash kriptografi.',
        isTrue: true,
      },
      {
        id: 's3',
        statement: 'Mode DEBUG=True hanya digunakan saat pengujian lokal.',
        isTrue: true,
      },
      {
        id: 's4',
        statement: 'Token CSRF melindungi formulir web dari permintaan palsu lintas situs.',
        isTrue: true,
      },
    ],
  },
];

const INITIAL_COURSES: CourseItem[] = [
  {
    id: 'cls-1',
    title: 'Pemrograman Web & Mobile',
    teacher: 'Wahyu Wibowo, S.Pd.',
    class: 'X TKJ 1',
    major: 'TKJ',
    code: 'SMK-TKJ-101',
    modules: 12,
    students: 36,
    progress: 72,
    desc: 'Konsep dasar HTML5, CSS3, JavaScript, dan pembuatan tampilan web responsif.',
  },
  {
    id: 'cls-2',
    title: 'Administrasi Infrastruktur Jaringan',
    teacher: 'Budi Santoso, M.T.',
    class: 'XI TKJ 2',
    major: 'TKJ',
    code: 'SMK-TKJ-204',
    modules: 16,
    students: 34,
    progress: 82,
    desc: 'Konfigurasi routing statik & dinamik, VLAN, firewall Mikrotik, dan manajemen bandwidth.',
  },
  {
    id: 'cls-3',
    title: 'Pemeliharaan Mesin Kendaraan Ringan',
    teacher: 'Hadi Prayitno, S.T.',
    class: 'X TKR 1',
    major: 'TKR',
    code: 'SMK-TKR-102',
    modules: 10,
    students: 35,
    progress: 58,
    desc: 'Perawatan berkala sistem bahan bakar, mekanisme katup, dan tune-up mesin 4 tak.',
  },
  {
    id: 'cls-4',
    title: 'Instalasi Motor Listrik & Otomasi Panel',
    teacher: 'Agus Santoso, S.T.',
    class: 'XI TITL 1',
    major: 'TITL',
    code: 'SMK-TITL-201',
    modules: 12,
    students: 34,
    progress: 65,
    desc: 'Rangkaian pengendali elektromagnetik, kontaktor magnet, timer relai, dan motor 3 fasa.',
  },
  {
    id: 'cls-5',
    title: 'Pengolahan & Pengendalian Mutu Hasil Ikan',
    teacher: 'Nurul Hidayati, S.Pi.',
    class: 'X APHPi 1',
    major: 'APHPi',
    code: 'SMK-APHP-105',
    modules: 14,
    students: 36,
    progress: 90,
    desc: 'Teknik pengeringan, fermentasi, diversifikasi produk olahan laut, dan standar higienis HACCP.',
  },
  {
    id: 'cls-6',
    title: 'Sistem Keamanan Jaringan Komputer',
    teacher: 'Wahyu Wibowo, S.Pd.',
    class: 'XII TKJ 1',
    major: 'TKJ',
    code: 'SMK-TKJ-301',
    modules: 15,
    students: 32,
    progress: 84,
    desc: 'Implementasi firewall Mikrotik, enkripsi data VPN, sertifikat SSL/TLS, dan audit jaringan.',
  },
];

interface MainViewsProps {
  currentTab: string;
  activeRole: UserRole;
  cloudUser?: CloudUserProfile | null;
  displayProfile?: ManagedSessionProfile | CloudUserProfile | null;
  onSelectTab: (tab: string) => void;
  onOpenSheetsModal?: () => void;
  onOpenAdminUsersModal?: () => void;
}

export const MainViews: React.FC<MainViewsProps> = ({
  currentTab,
  activeRole,
  cloudUser,
  displayProfile,
  onSelectTab,
  onOpenSheetsModal,
  onOpenAdminUsersModal,
}) => {
  const { showToast, registerDeletedItem, deletedItems, setRecoveryModalOpen } = useToast();
  const effectiveProfile = cloudUser || displayProfile;
  const fallbackUserInfo = getUserInfoByRole(activeRole);
  const userInfo = effectiveProfile
    ? {
        name: effectiveProfile.displayName,
        initials:
          effectiveProfile.displayName
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0].toUpperCase())
            .join('') || fallbackUserInfo.initials,
        idLabel:
          'nisnOrNip' in effectiveProfile && effectiveProfile.nisnOrNip
            ? `NISN / NIP: ${effectiveProfile.nisnOrNip}`
            : activeRole === 'Siswa'
            ? `NISN / ID: ${effectiveProfile.uid.slice(0, 10)}`
            : `ID Cloud: ${effectiveProfile.uid.slice(0, 10)}`,
        email: effectiveProfile.email || fallbackUserInfo.email,
        subtitle: `${effectiveProfile.className} · Jurusan ${effectiveProfile.major}`,
      }
    : fallbackUserInfo;
  const canManageClass =
    activeRole === 'Guru' ||
    activeRole === 'Admin' ||
    activeRole === 'Superadmin' ||
    activeRole === 'Wali Kelas';

  const [courseList, setCourseList] = useState<CourseItem[]>(INITIAL_COURSES);
  const [courseSearch, setCourseSearch] = useState('');
  const [courseMajorFilter, setCourseMajorFilter] = useState<'ALL' | 'TKJ' | 'TKR' | 'TITL' | 'APHPi'>('ALL');
  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);
  const [classroomTab, setClassroomTab] = useState<'diskusi' | 'materi' | 'tugas' | 'nilai' | 'catatan'>('diskusi');
  const [activeChannel, setActiveChannel] = useState<string>('Umum');
  const [customChannelsByCourse, setCustomChannelsByCourse] = useState<{ [courseId: string]: string[] }>({});
  const [isAddingChannel, setIsAddingChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');

  const [isSyncing, setIsSyncing] = useState(false);
  const [isAddClassOpen, setIsAddClassOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<EditableClassData | null>(null);
  const [openCourseMenuId, setOpenCourseMenuId] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [cloudClassIds, setCloudClassIds] = useState<Set<string>>(() => new Set());

  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [playerTitle, setPlayerTitle] = useState('Asesmen Kompetensi Kejuruan (AKM) CBT');
  const [playerCourse, setPlayerCourse] = useState('X TKJ 1 - Pemrograman Web & Mobile');
  const [playerQuestions, setPlayerQuestions] = useState<AKMQuestion[]>(akmSampleQuestions);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'assignment' | 'quiz'>('quiz');
  const [taskTypeFilter, setTaskTypeFilter] = useState<'ALL' | 'quiz' | 'assignment'>('ALL');
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<number | string | null>(null);
  const [selectedAssignmentItem, setSelectedAssignmentItem] = useState<TaskItem | null>(null);
  const [assignmentSubmissionText, setAssignmentSubmissionText] = useState('');
  const [assignmentSubFileName, setAssignmentSubFileName] = useState('');
  const [assignmentSubFileUrl, setAssignmentSubFileUrl] = useState<string | undefined>(undefined);
  const [assignmentSubFileType, setAssignmentSubFileType] = useState('');
  const [assignmentSubFileSize, setAssignmentSubFileSize] = useState('');

  const [posts, setPosts] = useState<PostItem[]>([
    {
      id: 1,
      courseId: 'cls-1',
      channel: 'Umum',
      postKind: 'announcement',
      announcementTitle: 'Pelaksanaan Modul 4 & Asesmen AKM CBT',
      author: 'Wahyu Wibowo, S.Pd.',
      role: 'Guru Pengampu',
      time: 'Hari ini, 08:15 WIB',
      content:
        'Selamat pagi anak-anak. Silakan pelajari Modul Praktikum 4 pada tab File & Modul dan kerjakan Asesmen AKM CBT sebelum hari Jumat.',
      attachment: 'Modul_4_Layout_Web_Responsif.pdf',
      likes: 14,
      reactions: [
        { emoji: '👏', count: 5 },
        { emoji: '💡', count: 3 },
      ],
      replies: [
        {
          id: 101,
          author: 'Ahmad Fauzi (X TKJ 1)',
          time: '08:22 WIB',
          text: 'Siap Pak, modul sudah saya unduh dan sedang dipelajari.',
        },
      ],
    },
    {
      id: 2,
      courseId: 'cls-1',
      channel: 'Umum',
      postKind: 'discussion',
      author: 'Budi Santoso, M.T.',
      role: 'Wali Kelas',
      time: 'Kemarin, 14:30 WIB',
      content:
        'Jangan lupa menjaga kebersihan ruang praktik laboratorium TKJ setelah selesai pembelajaran.',
      attachment: null,
      likes: 9,
      reactions: [{ emoji: '✅', count: 6 }],
      replies: [],
    },
    {
      id: 3,
      courseId: 'cls-1',
      channel: 'Diskusi Praktikum',
      postKind: 'discussion',
      author: 'Ahmad Fauzi',
      role: 'Murid',
      time: 'Hari ini, 09:05 WIB',
      content:
        'Pak, untuk tugas layout responsif dengan Tailwind CSS, apakah navbar bawah harus tetap melayang di layar ponsel?',
      attachment: null,
      likes: 5,
      reactions: [{ emoji: '👍', count: 4 }],
      replies: [
        {
          id: 102,
          author: 'Wahyu Wibowo, S.Pd.',
          time: '09:12 WIB',
          text: 'Betul sekali, gunakan tinggi ringkas agar nyaman dijangkau ibu jari.',
        },
      ],
    },
    {
      id: 4,
      courseId: 'cls-1',
      channel: 'Materi & Modul',
      postKind: 'announcement',
      announcementTitle: 'Slide Pertemuan 6 Sudah Tersedia',
      author: 'Wahyu Wibowo, S.Pd.',
      role: 'Guru Pengampu',
      time: 'Kemarin, 11:00 WIB',
      content:
        'Materi arsitektur HTTP, HTTPS, dan praktik routing dasar sudah diunggah di tab File & Modul.',
      attachment: 'Slide_Pertemuan_6_Protokol_Web.pdf',
      likes: 11,
      reactions: [{ emoji: '📚', count: 4 }],
      replies: [],
    },
  ]);
  const [newPostText, setNewPostText] = useState('');
  const [newPostKind, setNewPostKind] = useState<'discussion' | 'announcement'>('discussion');
  const [newAnnouncementTitle, setNewAnnouncementTitle] = useState('');
  const [newPostAttachment, setNewPostAttachment] = useState<string | null>(null);
  const [newPostAttachmentUrl, setNewPostAttachmentUrl] = useState<string | undefined>(undefined);
  const [replyDrafts, setReplyDrafts] = useState<Record<string | number, string>>({});
  const [showPostEmojiPicker, setShowPostEmojiPicker] = useState(false);
  const [openReplyEmojiPostId, setOpenReplyEmojiPostId] = useState<number | string | null>(null);
  const [openReactionPickerPostId, setOpenReactionPickerPostId] = useState<number | string | null>(null);
  const [isDiscussionMuted, setIsDiscussionMuted] = useState(false);
  const postFileRef = useRef<HTMLInputElement>(null);

  const [classNotes, setClassNotes] = useState<ClassNoteItem[]>([
    {
      id: 1,
      courseId: 'cls-1',
      section: 'Pertemuan 4 · Layout Responsif',
      title: 'Ringkasan Grid & Flexbox Modern',
      author: 'Wahyu Wibowo, S.Pd.',
      updatedAt: '15 Okt 2026',
      content:
        '1. Gunakan CSS Grid untuk tata letak dua dimensi (kolom utama + bilah samping).\n2. Gunakan Flexbox untuk jajaran tombol kontrol sejajar satu baris.\n3. Selalu uji tampilan di lebar layar 375px (mobile) dan 1440px (desktop).',
    },
    {
      id: 2,
      courseId: 'cls-1',
      section: 'Pertemuan 5 · Persiapan AKM',
      title: 'Kisi-Kisi Protokol Jaringan & Keamanan Web',
      author: 'Wahyu Wibowo, S.Pd.',
      updatedAt: '17 Okt 2026',
      content:
        'Fokus utama asesmen meliputi pemetaan port standar (HTTP 80, HTTPS 443, SSH 22, DNS 53), perbedaan lapisan OSI Layer 2 & Layer 3, serta penerapan token CSRF pada formulir web.',
    },
  ]);
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteSection, setNewNoteSection] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [meetingRoomTitle, setMeetingRoomTitle] = useState('');

  const [materials, setMaterials] = useState<MaterialItem[]>(() => {
    try {
      const saved = localStorage.getItem(MATERIALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
    return INITIAL_MATERIALS;
  });
  const [isUploadMaterialOpen, setIsUploadMaterialOpen] = useState(false);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialFileName, setMaterialFileName] = useState('');
  const [materialFileUrl, setMaterialFileUrl] = useState<string | undefined>(undefined);
  const [materialFileMime, setMaterialFileMime] = useState<string | undefined>(undefined);
  const [materialFileSize, setMaterialFileSize] = useState('1.2 MB');
  const [materialDriveUrlInput, setMaterialDriveUrlInput] = useState('');
  const [isValidatingDriveUrl, setIsValidatingDriveUrl] = useState(false);
  const [isDraggingMaterialFile, setIsDraggingMaterialFile] = useState(false);
  const [uploadMaterialError, setUploadMaterialError] = useState('');
  const materialFileInputRef = useRef<HTMLInputElement>(null);
  const [editingMaterialId, setEditingMaterialId] = useState<number | string | null>(null);
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<number | string | null>(null);
  const [openMaterialMenuId, setOpenMaterialMenuId] = useState<number | string | null>(null);
  const [editingPostId, setEditingPostId] = useState<number | string | null>(null);

  useEffect(() => {
    if (openMaterialMenuId === null) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-material-menu]')) return;
      setOpenMaterialMenuId(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openMaterialMenuId]);

  useEffect(() => {
    if (openCourseMenuId === null) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-course-menu]')) return;
      setOpenCourseMenuId(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openCourseMenuId]);
  const [editPostText, setEditPostText] = useState('');
  const [editPostTitle, setEditPostTitle] = useState('');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<number | string | null>(null);
  const [viewerDoc, setViewerDoc] = useState<PreviewDocumentItem | null>(null);

  useEffect(() => {
    try {
      const persistable = materials.map((m) =>
        m.fileUrl && m.fileUrl.startsWith('blob:')
          ? { ...m, fileUrl: undefined }
          : m
      );
      localStorage.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Jika kuota localStorage penuh untuk file besar, tetap simpan di state sesi aktif
    }
  }, [materials]);

  const INITIAL_TASKS: TaskItem[] = [
    {
      id: 1,
      title: 'Asesmen Kompetensi Kejuruan (AKM) CBT - Standar ANBK',
      course: 'X TKJ 1 - Pemrograman Web & Mobile',
      due: '20 Okt 2026, 12:00 WIB',
      points: '100 Poin · 5 Soal AKM',
      status: 'Terbit',
      type: 'quiz',
      questions: akmSampleQuestions,
    },
    {
      id: 2,
      title: 'Praktik 1: Layout Header Responsif & Identitas Sekolah',
      course: 'X TKJ 1 - Pemrograman Web & Mobile',
      due: '24 Okt 2026, 23:59 WIB',
      points: '100 Poin',
      status: 'Menunggu Pengumpulan',
      type: 'assignment',
      instructions:
        'Buat halaman profil SMKN 1 Sidayu responsif dengan header logo sekolah, navigasi bersih, dan tata letak grid 2 kolom.',
    },
    {
      id: 3,
      title: 'Kuis Teori 2: Protokol Jaringan & Keamanan Web',
      course: 'XI TKJ 2 - Administrasi Infrastruktur Jaringan',
      due: '28 Okt 2026, 15:00 WIB',
      points: '100 Poin · AKM CBT',
      status: 'Terbit',
      type: 'quiz',
      questions: akmSampleQuestions,
    },
  ];

  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const saved = localStorage.getItem(TASKS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((t: TaskItem) => ({
            ...t,
            questions: normalizeTaskQuestions(t.questions),
          }));
        }
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
    return INITIAL_TASKS;
  });

  useEffect(() => {
    try {
      const persistable = tasks.map((t) => ({
        ...t,
        attachmentUrl:
          t.attachmentUrl && t.attachmentUrl.startsWith('blob:') ? undefined : t.attachmentUrl,
        submissionFileUrl:
          t.submissionFileUrl && t.submissionFileUrl.startsWith('blob:')
            ? undefined
            : t.submissionFileUrl,
      }));
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Abaikan jika kuota localStorage penuh
    }
  }, [tasks]);

  const [gradeRows, setGradeRows] = useState([
    { nisn: '0074128931', name: 'Ahmad Fauzi', course: 'Pemrograman Web & Mobile', tugas: 90, kuis: 92, praktik: 88, avg: 90.0 },
    { nisn: '0074128932', name: 'Bagas Pratama', course: 'Pemrograman Web & Mobile', tugas: 85, kuis: 80, praktik: 84, avg: 83.0 },
    { nisn: '0074128933', name: 'Citra Dewi', course: 'Pemrograman Web & Mobile', tugas: 95, kuis: 96, praktik: 94, avg: 95.0 },
    { nisn: '0074128934', name: 'Dimas Setiawan', course: 'Pemrograman Web & Mobile', tugas: 78, kuis: 82, praktik: 80, avg: 80.0 },
    { nisn: '0074128935', name: 'Eka Nurul Aini', course: 'Pemrograman Web & Mobile', tugas: 92, kuis: 90, praktik: 91, avg: 91.0 },
  ]);
  const [gradeSearch, setGradeSearch] = useState('');

  const [isMeetingOpen, setIsMeetingOpen] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [drivePickerTarget, setDrivePickerTarget] = useState<
    'material' | 'post' | 'assignmentSub' | 'profileBrowse' | null
  >(null);
  const [workspaceConfirm, setWorkspaceConfirm] = useState<{
    request: WorkspaceConfirmRequest;
    action: () => Promise<void>;
  } | null>(null);
  const [isWorkspaceActionRunning, setIsWorkspaceActionRunning] = useState(false);

  const loadDataFromSheets = async (showNotice = false) => {
    setIsSyncing(true);
    try {
      if (showNotice && cloudUser) {
        clearLmsCache();
        const [cloudClasses, cloudTasks, cloudGrades] = await Promise.all([
          listCloudClasses(true),
          listCloudTasks(canManageClass, true),
          listCloudGrades(canManageClass || activeRole === 'Kepala Sekolah', true),
        ]);
        if (cloudClasses.length > 0) {
          const mappedCourses: CourseItem[] = cloudClasses.map((c) => ({
            id: c.id,
            title: c.title,
            teacher: c.teacherName,
            class: c.className,
            major: c.major,
            code: c.joinCode,
            modules: c.modulesCount,
            students: c.studentsCount,
            progress: c.progress,
            desc: c.description || `Ruang belajar ${c.className} dengan pengampu ${c.teacherName}.`,
          }));
          const cloudIds = new Set(mappedCourses.map((c) => c.id));
          setCloudClassIds(cloudIds);
          setCourseList([...mappedCourses, ...INITIAL_COURSES.filter((c) => !cloudIds.has(c.id))]);
        }
        if (cloudTasks.length > 0) {
          setTasks((prev) => {
            const existingById = new Map(prev.map((p) => [String(p.id), p]));
            const mappedTasks: TaskItem[] = cloudTasks.map((t) => {
              const existing = existingById.get(String(t.id));
              return {
                id: t.id,
                title: t.title,
                course: t.courseName,
                due: t.dueLabel,
                points: t.pointsLabel,
                status: t.status,
                type: t.taskType,
                instructions: t.instructions,
                attachmentName: t.attachmentName,
                attachmentUrl: t.driveUrl,
                questions:
                  t.taskType === 'quiz'
                    ? existing?.questions || akmSampleQuestions
                    : undefined,
              };
            });
            const cloudIds = new Set(mappedTasks.map((t) => String(t.id)));
            return [...mappedTasks, ...prev.filter((p) => !cloudIds.has(String(p.id)))];
          });
        }
        if (cloudGrades.length > 0) {
          const mappedGrades = cloudGrades.map((g) => ({
            nisn: g.nisn,
            name: g.studentName,
            course: g.courseName,
            tugas: g.tugasScore,
            kuis: g.kuisScore,
            praktik: g.praktikScore,
            avg: g.avgScore,
          }));
          setGradeRows((prev) => {
            const existingKeys = new Set(mappedGrades.map((g) => `${g.nisn}::${g.course}`));
            return [
              ...mappedGrades,
              ...prev.filter((r) => !existingKeys.has(`${r.nisn}::${r.course}`)),
            ];
          });
        }
      }

      const workspaceMeta = await loadActiveSpreadsheetMeta(showNotice);
      if (workspaceMeta?.spreadsheetId && (showNotice || hasWorkspaceSessionToken())) {
        const [classSheet, gradeSheet] = await Promise.all([
          readSheetRecords(workspaceMeta.spreadsheetId, ['Daftar_Kelas']),
          readSheetRecords(workspaceMeta.spreadsheetId, ['Nilai_Kuis_AKM']),
        ]);

        if (classSheet.rows.length > 0) {
          const mappedSheetCourses: CourseItem[] = classSheet.rows
            .filter((r) => r.Mata_Pelajaran || r.Nama_Kelas)
            .map((r, idx) => ({
              id: r.ID_Kelas || `gs-${idx + 1}`,
              title: r.Mata_Pelajaran || r.Nama_Kelas || `Kelas ${idx + 1}`,
              teacher: r.Guru_Pengampu || 'Guru SMKN 1 Sidayu',
              class: r.Nama_Kelas || 'X TKJ 1',
              major: r.Jurusan || 'TKJ',
              code: r.Kode_Gabung || `SMK-${101 + idx}`,
              modules: 12,
              students: Number(r.Jumlah_Siswa) || 32,
              progress: 75,
              desc: `Ruang belajar ${r.Nama_Kelas || ''} (${r.Jurusan || 'Kejuruan'}) dengan pengampu ${r.Guru_Pengampu || 'Guru'}.`,
            }));
          if (mappedSheetCourses.length > 0) {
            const sheetIds = new Set(mappedSheetCourses.map((c) => c.id));
            setCourseList((prev) => [
              ...mappedSheetCourses,
              ...prev.filter((p) => !sheetIds.has(p.id)),
            ]);
          }
        }

        if (gradeSheet.rows.length > 0) {
          const mappedSheetGrades = gradeSheet.rows
            .filter((r) => r.Nama_Siswa || r.NISN)
            .map((r, idx) => {
              const tugas = Number(r.Tugas || r.Rata_Rata || 85);
              const kuis = Number(r.Kuis_CBT || r.Rata_Rata || 85);
              const praktik = Number(r.Praktik || r.Rata_Rata || 85);
              const avg = Number(r.Rata_Rata || ((tugas + kuis + praktik) / 3).toFixed(1));
              return {
                nisn: String(r.NISN || `00741299${idx}`),
                name: String(r.Nama_Siswa || `Murid ${idx + 1}`),
                course: String(r.Mata_Pelajaran || 'Pemrograman Web & Mobile'),
                tugas,
                kuis,
                praktik,
                avg,
              };
            });
          if (mappedSheetGrades.length > 0) {
            setGradeRows((prev) => {
              const existingKeys = new Set(mappedSheetGrades.map((g) => `${g.nisn}::${g.course}`));
              return [
                ...mappedSheetGrades,
                ...prev.filter((r) => !existingKeys.has(`${r.nisn}::${r.course}`)),
              ];
            });
          }
        }

        if (showNotice) {
          showToast(
            `Sinkronisasi dari "${workspaceMeta.spreadsheetTitle}" selesai (${classSheet.rows.length} kelas, ${gradeSheet.rows.length} nilai).`
          );
        }
        setIsSyncing(false);
        return;
      }

      const liveClasses = await fetchClassesFromSheets();
      if (liveClasses && liveClasses.length > 0) {
        const mappedCourses: CourseItem[] = liveClasses.map((c, idx) => ({
          id: c.id || `sheet-${idx + 1}`,
          title: c.name.includes('-') ? c.name.split('-')[1].trim() : c.name,
          teacher: c.teacher,
          class: c.name.includes('-') ? c.name.split('-')[0].trim() : c.name,
          major: c.department || 'TKJ',
          code: c.code || `SMK-${idx + 101}`,
          modules: 12,
          students: c.members,
          progress: 75,
          desc: `Mata pelajaran kejuruan ${c.department || ''} di SMKN 1 Sidayu dengan pengampu ${c.teacher}.`,
        }));
        setCourseList(mappedCourses);
        if (showNotice) showToast('Daftar kelas berhasil disinkronkan dari Google Sheets.');
      } else if (showNotice) {
        showToast(
          cloudUser
            ? 'Data Cloud diperbarui. Untuk sinkron Google Sheets, buka menu Drive & Sheets di bilah atas.'
            : 'Belum ada Google Spreadsheet yang terhubung. Buka Drive & Sheets untuk menghubungkan.',
          'info'
        );
      }

      const liveGrades = await fetchGradesFromSheets();
      if (liveGrades && liveGrades.length > 0) {
        const mappedGrades = liveGrades.map((g: any, i: number) => ({
          nisn: String(g.NISN || `00741289${40 + i}`),
          name: String(g.Nama_Siswa || g.Nama || `Murid ${i + 1}`),
          course: String(g.Mata_Pelajaran || g.Judul_Kuis || 'Pemrograman Web'),
          tugas: Number(g.Skor_Tugas || g.Nilai_Akhir || 85),
          kuis: Number(g.Nilai_Akhir || 85),
          praktik: Number(g.Nilai_Akhir || 85),
          avg: Number(g.Nilai_Akhir || 85),
        }));
        setGradeRows(mappedGrades);
      }
    } catch (err) {
      if (showNotice) {
        showToast(
          err instanceof Error ? err.message : 'Gagal memuat data dari Google Sheets.',
          'warning'
        );
      }
    }
    setIsSyncing(false);
  };

  useEffect(() => {
    void loadDataFromSheets(false);
  }, []);

  useEffect(() => {
    if (!cloudUser) return;
    let active = true;
    const loadCloudOverview = async () => {
      try {
        const [cloudClasses, cloudTasks, cloudGrades] = await Promise.all([
          listCloudClasses(),
          listCloudTasks(canManageClass),
          listCloudGrades(canManageClass || activeRole === 'Kepala Sekolah'),
        ]);
        if (!active) return;

        if (cloudClasses.length > 0) {
          const mappedCourses: CourseItem[] = cloudClasses.map((c) => ({
            id: c.id,
            title: c.title,
            teacher: c.teacherName,
            class: c.className,
            major: c.major,
            code: c.joinCode,
            modules: c.modulesCount,
            students: c.studentsCount,
            progress: c.progress,
            desc: c.description || `Ruang belajar ${c.className} dengan pengampu ${c.teacherName}.`,
          }));
          const cloudIds = new Set(mappedCourses.map((c) => c.id));
          setCloudClassIds(cloudIds);
          setCourseList([
            ...mappedCourses,
            ...INITIAL_COURSES.filter((c) => !cloudIds.has(c.id)),
          ]);
        }

        if (cloudTasks.length > 0) {
          setTasks((prev) => {
            const existingById = new Map(prev.map((p) => [String(p.id), p]));
            const mappedTasks: TaskItem[] = cloudTasks.map((t) => {
              const existing = existingById.get(String(t.id));
              return {
                id: t.id,
                title: t.title,
                course: t.courseName,
                due: t.dueLabel,
                points: t.pointsLabel,
                status: t.status,
                type: t.taskType,
                instructions: t.instructions,
                attachmentName: t.attachmentName,
                attachmentUrl: t.driveUrl,
                questions:
                  t.taskType === 'quiz'
                    ? existing?.questions || akmSampleQuestions
                    : undefined,
              };
            });
            const cloudIds = new Set(mappedTasks.map((t) => String(t.id)));
            return [...mappedTasks, ...prev.filter((p) => !cloudIds.has(String(p.id)))];
          });
        }

        if (cloudGrades.length > 0) {
          const mappedGrades = cloudGrades.map((g) => ({
            nisn: g.nisn,
            name: g.studentName,
            course: g.courseName,
            tugas: g.tugasScore,
            kuis: g.kuisScore,
            praktik: g.praktikScore,
            avg: g.avgScore,
          }));
          setGradeRows((prev) => {
            const existingKeys = new Set(
              mappedGrades.map((g) => `${g.nisn}::${g.course}`)
            );
            return [
              ...mappedGrades,
              ...prev.filter((r) => !existingKeys.has(`${r.nisn}::${r.course}`)),
            ];
          });
        }
      } catch (err) {
        console.warn('Gagal memuat ringkasan Cloud Firestore:', err);
      }
    };

    void loadCloudOverview();
    return () => {
      active = false;
    };
  }, [cloudUser?.uid, activeRole, canManageClass]);

  useEffect(() => {
    if (!cloudUser || !activeCourse?.id) return;
    let active = true;
    const courseId = activeCourse.id;
    const loadCourseWorkspace = async () => {
      try {
        const [cloudMaterials, cloudPosts] = await Promise.all([
          listMaterialsForCourse(courseId),
          listPostsForCourse(courseId),
        ]);
        if (!active) return;

        if (cloudMaterials.length > 0) {
          const mappedMaterials: MaterialItem[] = cloudMaterials.map((m) => ({
            id: m.id,
            courseId: m.courseId,
            name: m.name,
            type: m.fileType,
            size: m.sizeLabel,
            uploadedBy: m.uploadedBy,
            date: m.dateLabel,
            completed: false,
            fileUrl: m.driveUrl,
          }));
          setMaterials((prev) => {
            const cloudIds = new Set(mappedMaterials.map((m) => m.id));
            return [...mappedMaterials, ...prev.filter((m) => !cloudIds.has(m.id))];
          });
        }

        if (cloudPosts.length > 0) {
          const mappedPosts: PostItem[] = cloudPosts.map((p) => ({
            id: p.id,
            courseId: p.courseId,
            channel: p.channel,
            postKind: p.postKind,
            announcementTitle: p.announcementTitle,
            author: p.authorName,
            role: p.authorRole,
            time: 'Tersimpan di Cloud',
            content: p.content,
            attachment: p.attachmentName || null,
            attachmentUrl: p.driveUrl,
            likes: p.likesCount,
            reactions: [],
            replies: [],
          }));
          setPosts((prev) => {
            const cloudIds = new Set(mappedPosts.map((p) => p.id));
            return [...mappedPosts, ...prev.filter((p) => !cloudIds.has(p.id))];
          });
        }
      } catch (err) {
        console.warn('Gagal memuat materi & diskusi Cloud Firestore:', err);
      }
    };

    void loadCourseWorkspace();
    return () => {
      active = false;
    };
  }, [cloudUser?.uid, activeCourse?.id]);

  const openClassroom = (
    course: CourseItem,
    tab: 'diskusi' | 'materi' | 'tugas' | 'nilai' | 'catatan' = 'diskusi',
    channel = 'Umum'
  ) => {
    setActiveCourse(course);
    setClassroomTab(tab);
    setActiveChannel(channel);
    onSelectTab('courses');
  };

  const getChannelsForCourse = (courseId: string) => {
    const custom = customChannelsByCourse[courseId] || [];
    return [...DEFAULT_CHANNELS, ...custom];
  };

  const handleAddChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    const cleaned = newChannelName.trim().replace(/^#+/, '');
    if (!cleaned) return;
    const existing = getChannelsForCourse(activeCourse.id);
    if (existing.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      showToast(`Saluran # ${cleaned} sudah tersedia.`, 'info');
      setActiveChannel(existing.find((c) => c.toLowerCase() === cleaned.toLowerCase()) || 'Umum');
      setNewChannelName('');
      setIsAddingChannel(false);
      return;
    }
    setCustomChannelsByCourse((prev) => ({
      ...prev,
      [activeCourse.id]: [...(prev[activeCourse.id] || []), cleaned],
    }));
    setActiveChannel(cleaned);
    setClassroomTab('diskusi');
    setNewChannelName('');
    setIsAddingChannel(false);
    showToast(`Saluran # ${cleaned} berhasil dibuat.`);
  };

  const handleAddClassNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !newNoteTitle.trim() || !newNoteContent.trim()) return;
    const item: ClassNoteItem = {
      id: Date.now(),
      courseId: activeCourse.id,
      section: newNoteSection.trim() || 'Catatan Pertemuan Baru',
      title: newNoteTitle.trim(),
      author: userInfo.name,
      updatedAt: 'Hari ini',
      content: newNoteContent.trim(),
    };
    setClassNotes((prev) => [item, ...prev]);
    setNewNoteTitle('');
    setNewNoteSection('');
    setNewNoteContent('');
    setIsAddingNote(false);
    showToast('Catatan kelas berhasil ditambahkan.');
  };

  const handleAddCourseFromClass = (newClass: ClassItem) => {
    const classId = cloudUser ? `cls_${Date.now()}` : newClass.id;
    const item: CourseItem = {
      id: classId,
      title: newClass.subject || newClass.name,
      teacher: newClass.teacher,
      class: newClass.name,
      major: newClass.department || 'TKJ',
      code: newClass.code || 'SMK-NEW',
      modules: 1,
      students: newClass.members,
      progress: 0,
      desc: `Ruang belajar ${newClass.name} dengan pengampu ${newClass.teacher}.`,
    };
    setCourseList((prev) => [item, ...prev]);
    if (cloudUser && canManageClass) {
      setCloudClassIds((prev) => {
        const next = new Set(prev);
        next.add(classId);
        return next;
      });
      void createCloudClass({
        id: classId,
        title: item.title,
        teacherName: item.teacher,
        className: item.class,
        major: item.major,
        joinCode: item.code,
        studentsCount: item.students,
        description: item.desc,
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    showToast(`Kelas "${newClass.name}" berhasil ditambahkan.`);
  };

  const handleUpdateCourseFromModal = (updated: {
    id: string;
    name: string;
    subject: string;
    teacher: string;
    department: string;
    code: string;
    members: number;
    desc: string;
  }) => {
    setCourseList((prev) =>
      prev.map((c) =>
        c.id === updated.id
          ? {
              ...c,
              title: updated.subject,
              class: updated.name,
              teacher: updated.teacher,
              major: updated.department,
              code: updated.code,
              students: updated.members,
              desc: updated.desc,
            }
          : c
      )
    );
    setActiveCourse((prev) =>
      prev && prev.id === updated.id
        ? {
            ...prev,
            title: updated.subject,
            class: updated.name,
            teacher: updated.teacher,
            major: updated.department,
            code: updated.code,
            students: updated.members,
            desc: updated.desc,
          }
        : prev
    );
    if (cloudUser && canManageClass && cloudClassIds.has(updated.id)) {
      void updateCloudClass(updated.id, {
        title: updated.subject,
        teacherName: updated.teacher,
        className: updated.name,
        major: updated.department,
        joinCode: updated.code,
        studentsCount: updated.members,
        description: updated.desc,
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    setEditingCourse(null);
    showToast(`Kelas "${updated.name} · ${updated.subject}" berhasil diperbarui.`);
  };

  const handleDeleteCourse = (courseId: string) => {
    const targetIdx = courseList.findIndex((c) => c.id === courseId);
    const snapshot = targetIdx !== -1 ? courseList[targetIdx] : null;
    const wasCloudClass = cloudClassIds.has(courseId);

    setCourseList((prev) => prev.filter((c) => c.id !== courseId));
    setConfirmDeleteCourseId(null);
    setOpenCourseMenuId(null);
    if (activeCourse?.id === courseId) {
      setActiveCourse(null);
    }

    if (cloudUser && canManageClass && wasCloudClass) {
      void deleteCloudClass(courseId).catch((err) =>
        showToast(formatFirestoreErrorMessage(err), 'warning')
      );
    }

    if (snapshot) {
      registerDeletedItem({
        category: 'Kelas & Mata Pelajaran',
        label: `${snapshot.class} · ${snapshot.title}`,
        detail: `Pengampu: ${snapshot.teacher}`,
        restore: async () => {
          setCourseList((prev) => {
            if (prev.some((c) => c.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && canManageClass && wasCloudClass) {
            await createCloudClass({
              id: snapshot.id,
              title: snapshot.title,
              teacherName: snapshot.teacher,
              className: snapshot.class,
              major: snapshot.major,
              joinCode: snapshot.code,
              studentsCount: snapshot.students,
              description: snapshot.desc,
            });
          }
        },
      });
    } else {
      showToast('Kelas berhasil dihapus.', 'info');
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newPostText.trim() && !newPostAttachment) || !activeCourse) return;
    const postId: number | string = cloudUser ? `pst_${Date.now()}` : Date.now();
    const finalContent = newPostText.trim() || `Mengunggah lampiran: ${newPostAttachment}`;
    const finalAnnouncementTitle =
      newPostKind === 'announcement'
        ? newAnnouncementTitle.trim() || `Pengumuman # ${activeChannel}`
        : undefined;
    const item: PostItem = {
      id: postId,
      courseId: activeCourse.id,
      channel: activeChannel,
      postKind: newPostKind,
      announcementTitle: finalAnnouncementTitle,
      author: userInfo.name,
      role: activeRole === 'Siswa' ? 'Murid' : activeRole,
      time: cloudUser ? 'Baru saja · Cloud' : 'Baru saja',
      content: finalContent,
      attachment: newPostAttachment,
      attachmentUrl: newPostAttachmentUrl,
      likes: 0,
      reactions: [],
      replies: [],
    };
    setPosts((prev) => [item, ...prev]);
    if (cloudUser) {
      void createCloudPost({
        id: String(postId),
        courseId: activeCourse.id,
        channel: activeChannel,
        postKind: newPostKind,
        announcementTitle: finalAnnouncementTitle,
        authorName: userInfo.name,
        authorRole: activeRole === 'Siswa' ? 'Murid' : activeRole,
        content: finalContent,
        attachmentName: newPostAttachment || undefined,
        driveUrl: isValidHttpsUrl(newPostAttachmentUrl) ? newPostAttachmentUrl : undefined,
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    setNewPostText('');
    setNewAnnouncementTitle('');
    setNewPostKind('discussion');
    setNewPostAttachment(null);
    setNewPostAttachmentUrl(undefined);
    setShowPostEmojiPicker(false);
    showToast(`Kiriman ditambahkan ke saluran # ${activeChannel}.`);
  };

  const handleToggleReaction = (postId: number | string, emoji: string) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const current = post.reactions || [];
        const existing = current.find((r) => r.emoji === emoji);
        let updated: PostReaction[];
        if (existing) {
          const nextCount = existing.reacted ? existing.count - 1 : existing.count + 1;
          updated =
            nextCount <= 0
              ? current.filter((r) => r.emoji !== emoji)
              : current.map((r) =>
                  r.emoji === emoji ? { ...r, count: nextCount, reacted: !r.reacted } : r
                );
        } else {
          updated = [...current, { emoji, count: 1, reacted: true }];
        }
        return { ...post, reactions: updated };
      })
    );
    setOpenReactionPickerPostId(null);
  };

  const handleAddReply = (postId: number | string) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              replies: [
                ...p.replies,
                { id: Date.now(), author: userInfo.name, time: 'Baru saja', text },
              ],
            }
          : p
      )
    );
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    setOpenReplyEmojiPostId(null);
  };

  const handleStartEditPost = (post: PostItem) => {
    setEditingPostId(post.id);
    setEditPostText(post.content);
    setEditPostTitle(post.announcementTitle || '');
    setConfirmDeletePostId(null);
  };

  const handleSaveEditPost = (postId: number | string) => {
    if (!editPostText.trim()) return;
    const cleanedText = editPostText.trim();
    const cleanedTitle = editPostTitle.trim();
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              content: cleanedText,
              announcementTitle:
                p.postKind === 'announcement'
                  ? cleanedTitle || p.announcementTitle
                  : p.announcementTitle,
              time: p.time.includes('(diedit)') ? p.time : `${p.time} (diedit)`,
            }
          : p
      )
    );
    if (cloudUser && typeof postId === 'string' && postId.startsWith('pst_')) {
      void updateCloudPostContent(postId, cleanedText, cleanedTitle || undefined).catch((err) =>
        showToast(formatFirestoreErrorMessage(err), 'warning')
      );
    }
    setEditingPostId(null);
    setEditPostText('');
    setEditPostTitle('');
    showToast('Postingan berhasil diperbarui.');
  };

  const handleDeletePost = (postId: number | string) => {
    const targetIdx = posts.findIndex((p) => p.id === postId);
    const snapshot = targetIdx !== -1 ? posts[targetIdx] : null;

    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setConfirmDeletePostId(null);
    if (editingPostId === postId) setEditingPostId(null);
    if (cloudUser && typeof postId === 'string' && postId.startsWith('pst_')) {
      void deleteCloudPost(postId).catch((err) =>
        showToast(formatFirestoreErrorMessage(err), 'warning')
      );
    }
    if (snapshot) {
      registerDeletedItem({
        category: snapshot.postKind === 'announcement' ? 'Pengumuman' : 'Postingan Diskusi',
        label:
          snapshot.announcementTitle ||
          snapshot.content.slice(0, 48) ||
          `Postingan ${snapshot.author}`,
        detail: `# ${snapshot.channel || 'Umum'} · ${snapshot.author}`,
        restore: async () => {
          setPosts((prev) => {
            if (prev.some((p) => p.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && typeof snapshot.id === 'string' && snapshot.id.startsWith('pst_')) {
            await createCloudPost({
              id: snapshot.id,
              courseId: snapshot.courseId || 'cls-1',
              channel: snapshot.channel || 'Umum',
              postKind: snapshot.postKind === 'announcement' ? 'announcement' : 'discussion',
              announcementTitle: snapshot.announcementTitle,
              authorName: snapshot.author,
              authorRole: snapshot.role,
              content: snapshot.content,
              attachmentName: snapshot.attachment || undefined,
              driveUrl: isValidHttpsUrl(snapshot.attachmentUrl) ? snapshot.attachmentUrl : undefined,
              likesCount: snapshot.likes,
            });
          }
        },
      });
    } else {
      showToast('Postingan berhasil dihapus.', 'info');
    }
  };

  const processMaterialFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setMaterialFileName(file.name);
    setMaterialFileUrl(objectUrl);
    setMaterialFileMime(file.type || undefined);
    setMaterialFileSize(formatFileSizeLabel(file.size));
    setMaterialDriveUrlInput('');
    setUploadMaterialError('');
    setMaterialTitle((prev) => (prev.trim() ? prev : file.name));

    if (file.size <= 2.5 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMaterialFileUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleValidateMaterialDriveLink = async () => {
    const raw = materialDriveUrlInput.trim();
    if (!raw) {
      setUploadMaterialError('Tempel tautan Google Drive / Google Docs terlebih dahulu.');
      return;
    }
    setIsValidatingDriveUrl(true);
    setUploadMaterialError('');
    const result = await validateDriveLinkViaApi(raw);
    setIsValidatingDriveUrl(false);

    if (!result.valid || !result.previewUrl) {
      setUploadMaterialError(result.error || 'Tautan Google Drive tidak valid.');
      return;
    }

    const typeLabel = result.normalizedType || 'DRIVE';
    const fallbackFileName = `Dokumen Google Drive (${typeLabel})`;
    setMaterialFileUrl(result.previewUrl);
    setMaterialFileMime(undefined);
    setMaterialFileName(fallbackFileName);
    setMaterialFileSize('Google Drive');
    setMaterialTitle((prev) => (prev.trim() ? prev : fallbackFileName));
    showToast('Tautan Google Drive valid dan siap disimpan.');
  };

  const handleStartEditMaterial = (mat: MaterialItem) => {
    setEditingMaterialId(mat.id);
    setMaterialTitle(mat.name);
    setMaterialFileName(mat.fileUrl ? mat.name : '');
    setMaterialFileUrl(mat.fileUrl);
    setMaterialFileMime(mat.fileMime);
    setMaterialFileSize(mat.size);
    setMaterialDriveUrlInput(
      mat.fileUrl && isValidHttpsUrl(mat.fileUrl) ? mat.fileUrl : ''
    );
    setUploadMaterialError('');
    setConfirmDeleteMaterialId(null);
    setIsUploadMaterialOpen(true);
  };

  const handleDeleteMaterial = (id: number | string) => {
    const targetIdx = materials.findIndex((m) => m.id === id);
    const snapshot = targetIdx !== -1 ? materials[targetIdx] : null;

    setMaterials((prev) => prev.filter((m) => m.id !== id));
    setConfirmDeleteMaterialId(null);
    if (viewerDoc?.id === id) setViewerDoc(null);
    if (cloudUser && typeof id === 'string' && id.startsWith('mat_')) {
      void deleteCloudMaterial(id).catch((err) =>
        showToast(formatFirestoreErrorMessage(err), 'warning')
      );
    }
    if (snapshot) {
      registerDeletedItem({
        category: 'Materi Pembelajaran',
        label: snapshot.name,
        detail: `${snapshot.type} · ${snapshot.size}`,
        restore: async () => {
          setMaterials((prev) => {
            if (prev.some((m) => m.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && typeof snapshot.id === 'string' && snapshot.id.startsWith('mat_')) {
            await saveCloudMaterial({
              id: snapshot.id,
              courseId: snapshot.courseId,
              name: snapshot.name,
              fileType: snapshot.type,
              sizeLabel: snapshot.size,
              driveUrl: isValidHttpsUrl(snapshot.fileUrl) ? snapshot.fileUrl : undefined,
              uploadedBy: snapshot.uploadedBy,
              dateLabel: snapshot.date,
            });
          }
        },
      });
    } else {
      showToast('Materi pembelajaran berhasil dihapus.', 'info');
    }
  };

  const handleDeleteTask = (taskId: number | string) => {
    const targetIdx = tasks.findIndex((t) => t.id === taskId);
    const snapshot = targetIdx !== -1 ? tasks[targetIdx] : null;

    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setConfirmDeleteTaskId(null);
    if (selectedAssignmentItem?.id === taskId) setSelectedAssignmentItem(null);
    if (cloudUser && typeof taskId === 'string' && taskId.startsWith('tsk_')) {
      void deleteCloudTask(taskId).catch((err) =>
        showToast(formatFirestoreErrorMessage(err), 'warning')
      );
    }
    if (snapshot) {
      registerDeletedItem({
        category: snapshot.type === 'quiz' ? 'Kuis CBT AKM' : 'Tugas Praktik',
        label: snapshot.title,
        detail: snapshot.course,
        restore: async () => {
          setTasks((prev) => {
            if (prev.some((t) => t.id === snapshot.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, targetIdx), next.length), 0, snapshot);
            return next;
          });
          if (cloudUser && typeof snapshot.id === 'string' && snapshot.id.startsWith('tsk_')) {
            await createCloudTask({
              id: snapshot.id,
              title: snapshot.title,
              courseName: snapshot.course,
              taskType: snapshot.type,
              dueLabel: snapshot.due,
              pointsLabel: snapshot.points,
              status: snapshot.status === 'Draf' ? 'Draf' : 'Terbit',
              instructions: snapshot.instructions,
              attachmentName: snapshot.attachmentName,
              driveUrl: isValidHttpsUrl(snapshot.attachmentUrl)
                ? snapshot.attachmentUrl
                : undefined,
            });
          }
        },
      });
    } else {
      showToast('Tugas / Kuis berhasil dihapus.', 'info');
    }
  };

  const resetUploadModalState = () => {
    setIsUploadMaterialOpen(false);
    setEditingMaterialId(null);
    setMaterialTitle('');
    setMaterialFileName('');
    setMaterialFileUrl(undefined);
    setMaterialFileMime(undefined);
    setMaterialFileSize('1.2 MB');
    setMaterialDriveUrlInput('');
    setIsValidatingDriveUrl(false);
    setIsDraggingMaterialFile(false);
    setUploadMaterialError('');
  };

  const handleUploadMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    const finalName = materialTitle.trim() || materialFileName.trim();
    if (!finalName) {
      setUploadMaterialError('Pilih file materi, isi tautan Google Drive, atau ketik judul materi.');
      return;
    }

    const detectedType =
      materialFileSize === 'Google Drive'
        ? 'DRIVE'
        : detectMaterialType(materialFileName || finalName, materialFileMime);

    if (editingMaterialId !== null) {
      const updatedType = materialFileName ? detectedType : undefined;
      setMaterials((prev) =>
        prev.map((m) =>
          m.id === editingMaterialId
            ? {
                ...m,
                name: finalName,
                type: updatedType ?? m.type,
                size: materialFileName ? materialFileSize : m.size,
                fileUrl: materialFileUrl ?? m.fileUrl,
                fileMime: materialFileMime ?? m.fileMime,
              }
            : m
        )
      );
      if (
        cloudUser &&
        typeof editingMaterialId === 'string' &&
        editingMaterialId.startsWith('mat_')
      ) {
        void updateCloudMaterial(editingMaterialId, {
          name: finalName,
          fileType: updatedType ?? detectedType,
          sizeLabel: materialFileName ? materialFileSize : 'Cloud Drive',
          driveUrl: isValidHttpsUrl(materialFileUrl) ? materialFileUrl : undefined,
          dateLabel: 'Diperbarui hari ini',
        }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
      }
      resetUploadModalState();
      showToast('Materi pembelajaran berhasil diperbarui.');
      return;
    }

    const matId: number | string = cloudUser ? `mat_${Date.now()}` : Date.now();
    const newMat: MaterialItem = {
      id: matId,
      courseId: activeCourse.id,
      name: finalName,
      type: detectedType,
      size: materialFileName ? materialFileSize : '1.0 MB',
      uploadedBy: userInfo.name,
      date: cloudUser ? 'Hari ini · Cloud' : 'Hari ini',
      completed: false,
      fileUrl: materialFileUrl,
      fileMime: materialFileMime,
    };
    setMaterials((prev) => [newMat, ...prev]);
    if (cloudUser) {
      void saveCloudMaterial({
        id: String(matId),
        courseId: activeCourse.id,
        name: finalName,
        fileType: detectedType,
        sizeLabel: newMat.size,
        driveUrl: isValidHttpsUrl(materialFileUrl) ? materialFileUrl : undefined,
        uploadedBy: userInfo.name,
        dateLabel: 'Hari ini',
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    resetUploadModalState();
    showToast(`Materi "${finalName}" berhasil diunggah.`);
  };

  const getMaterialPreviewPages = (mat: MaterialItem) => {
    const lower = mat.name.toLowerCase();
    if (lower.includes('modul 1') || lower.includes('keselamatan')) {
      return [
        {
          heading: '1. Tujuan Pembelajaran & K3 Laboratorium',
          subtitle: 'Standar Operasional Prosedur Praktik Bengkel & Lab Komputer',
          paragraphs: [
            'Peserta didik mampu memahami prosedur Kesehatan dan Keselamatan Kerja (K3) sebelum mengoperasikan perangkat keras jaringan, workstation, maupun alat ukur kelistrikan.',
            'Setiap murid wajib memastikan kondisi kabel daya, grounding stopkontak, dan sirkulasi ruangan aman sebelum menyalakan perangkat praktik.',
          ],
          highlights: [
            'Periksa tegangan sumber listrik (220V AC stabil) sebelum menghubungkan PC/Router.',
            'Gunakan gelang anti-statis (ESD) saat menangani komponen motherboard dan RAM.',
            'Dilarang membawa makanan atau minuman cair ke meja perangkat praktik.',
          ],
        },
        {
          heading: '2. Tata Tertib Penggunaan Perangkat Lab',
          subtitle: 'Manajemen Inventaris & Perawatan Berkala',
          paragraphs: [
            'Setiap kelompok praktik bertanggung jawab mencatat nomor unit perangkat pada buku log laboratorium di awal dan akhir jam pelajaran.',
            'Apabila ditemukan kabel UTP rusak, konektor RJ45 longgar, atau indikator daya bermasalah, segera laporkan kepada guru pengampu atau teknisi lab.',
          ],
          highlights: [
            'Pastikan sistem operasi dimatikan melalui menu Shut Down sebelum memutus arus.',
            'Rapikan kembali kabel patch cord, crimping tool, dan LAN tester ke rak penyimpanan.',
          ],
        },
        {
          heading: '3. Evaluasi Kesiapan Praktikum',
          subtitle: 'Daftar Periksa Mandiri Murid',
          paragraphs: [
            'Setelah membaca modul ini, tandai modul sebagai selesai pada halaman File & Bahan Ajar lalu lanjutkan ke diskusi kelompok di saluran # Diskusi Praktikum.',
          ],
          highlights: [
            'Verifikasi kelengkapan APD dan alat praktik kelompok.',
            'Siapkan catatan konfigurasi IP Address sebelum sesi lab dimulai.',
          ],
        },
      ];
    }
    if (lower.includes('lkpd') || lower.includes('lembar kerja')) {
      return [
        {
          heading: 'Lembar Kerja Praktikum Murid (LKPD)',
          subtitle: 'Proyek Layout Header & Navigasi Responsif',
          paragraphs: [
            'Kerjakan lembar kerja ini secara berkelompok (2–3 murid) untuk merancang antarmuka web profil jurusan SMKN 1 Sidayu menggunakan HTML5 semantik dan Tailwind CSS.',
          ],
          highlights: [
            'Alat & Bahan: VS Code, Browser modern (Chrome/Edge), dan Node.js.',
            'Target luaran: Halaman responsif yang rapi pada ukuran layar ponsel (375px) dan desktop (1440px).',
          ],
        },
        {
          heading: 'Langkah Kerja Praktikum',
          subtitle: 'Tahapan Pengujian & Pengumpulan',
          paragraphs: [
            '1. Buat struktur folder proyek dan siapkan logo sekolah serta gambar sampul jurusan.',
            '2. Terapkan sistem grid responsif serta bilah navigasi bawah transparan untuk kemudahan akses di ponsel.',
            '3. Unggah hasil proyek ke tautan Google Drive atau repositori kelas melalui menu Tugas & Kuis.',
          ],
          highlights: [
            'Kriteria Penilaian: Kerapian tata letak (40%), Responsivitas (35%), Kebersihan kode (25%).',
          ],
        },
      ];
    }
    return [
      {
        heading: mat.name.replace(/\.(pdf|docx)$/i, ''),
        subtitle: `Bahan Ajar Resmi SMKN 1 Sidayu · Disusun oleh ${mat.uploadedBy}`,
        paragraphs: [
          'Dokumen pembelajaran ini disusun sebagai panduan terstruktur bagi murid dalam memahami konsep inti, langkah kerja praktikum, dan penerapan standar industri kejuruan.',
          'Pelajari setiap bagian secara berurutan, catat poin penting pada tab Catatan Kelas, dan ajukan pertanyaan di saluran # Materi & Modul apabila ada materi yang perlu diperjelas.',
        ],
        highlights: [
          'Kompetensi Dasar: Memahami arsitektur sistem, tata letak responsif, dan pengujian fungsional.',
          'Media Pendukung: Gunakan tombol Unduh untuk menyimpan salinan dokumen ke perangkat Anda.',
        ],
      },
      {
        heading: 'Ringkasan Konsep & Implementasi Teknis',
        subtitle: 'Contoh Pola Desain & Praktik Terbaik',
        paragraphs: [
          'Pada praktik industri modern, pemisahan antara struktur konten, tata letak responsif, dan keamanan pertukaran data menjadi syarat utama aplikasi web siap pakai.',
          'Pastikan setiap komponen antarmuka memiliki tingkat kontras baca yang jelas (minimal 4.5:1) serta tombol sentuh yang nyaman digunakan pada perangkat seluler maupun desktop.',
        ],
        highlights: [
          'Gunakan sistem grid 12-kolom untuk tata letak desktop dan tumpukan 1-kolom pada layar sempit.',
          'Lakukan validasi masukan pengguna sebelum menyimpan atau menyinkronkan data ke spreadsheet.',
        ],
      },
      {
        heading: 'Latihan Mandiri & Persiapan Asesmen',
        subtitle: 'Tindak Lanjut Setelah Membaca Modul',
        paragraphs: [
          'Setelah menyelesaikan materi ini, uji pemahaman Anda melalui Asesmen Kompetensi Kejuruan (AKM) CBT pada tab Tugas & Kuis untuk mendapatkan umpan balik nilai otomatis.',
        ],
        highlights: [
          'Klik tombol "Tandai Selesai" di atas agar progres belajar kelas Anda terbarui otomatis.',
        ],
      },
    ];
  };

  const handleOpenPdfViewer = (mat: MaterialItem) => {
    setViewerDoc({
      id: mat.id,
      name: mat.name,
      type: mat.type,
      size: mat.size,
      uploadedBy: mat.uploadedBy,
      date: mat.date,
      completed: mat.completed,
      fileUrl: mat.fileUrl,
      fileMime: mat.fileMime,
      courseLabel: activeCourse ? `${activeCourse.class} · ${activeCourse.title}` : undefined,
      fallbackPages: mat.fileUrl ? undefined : getMaterialPreviewPages(mat),
    });
  };

  const handleOpenPreviewAttachment = (opts: {
    id: string;
    name: string;
    fileUrl?: string;
    type?: string;
    size?: string;
    uploadedBy?: string;
  }) => {
    setViewerDoc({
      id: opts.id,
      name: opts.name,
      type: opts.type || detectMaterialType(opts.name),
      size: opts.size,
      uploadedBy: opts.uploadedBy,
      fileUrl: opts.fileUrl,
    });
  };

  const handleDownloadPreviewItem = (item: PreviewDocumentItem) => {
    if (item.fileUrl) {
      const link = document.createElement('a');
      link.href = item.fileUrl;
      if (isValidHttpsUrl(item.fileUrl)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.download = item.name;
      }
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(
        isValidHttpsUrl(item.fileUrl)
          ? `Membuka ${item.name} di Google Drive...`
          : `Mengunduh ${item.name}...`
      );
      return;
    }

    const matchedMat = materials.find((m) => m.id === item.id);
    if (matchedMat) {
      handleDownloadMaterial(matchedMat);
      return;
    }
    showToast(`Mengunduh ${item.name}...`, 'info');
  };

  const handleDownloadMaterial = (mat: MaterialItem) => {
    if (mat.fileUrl) {
      const link = document.createElement('a');
      link.href = mat.fileUrl;
      if (isValidHttpsUrl(mat.fileUrl)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.download = mat.name;
      }
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(
        isValidHttpsUrl(mat.fileUrl)
          ? `Membuka ${mat.name} di Google Drive...`
          : `Mengunduh ${mat.name}...`
      );
      return;
    }

    const pages = getMaterialPreviewPages(mat);
    const textContent = [
      `LMS SMKN 1 SIDAYU - BAHAN AJAR RESMI`,
      `Judul: ${mat.name}`,
      `Pengunggah: ${mat.uploadedBy} (${mat.date})`,
      `==================================================`,
      ...pages.flatMap((p, idx) => [
        `\n[Halaman ${idx + 1}] ${p.heading}`,
        p.subtitle,
        ...p.paragraphs,
        ...p.highlights.map((h) => `- ${h}`),
      ]),
    ].join('\n');

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = mat.name.replace(/\.(pdf|docx)$/i, '') + '.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengunduh salinan ${mat.name}.`);
  };

  const toggleMaterialComplete = (id: number | string) => {
    setMaterials((prev) =>
      prev.map((m) => (m.id === id ? { ...m, completed: !m.completed } : m))
    );
    setViewerDoc((prev) =>
      prev && prev.id === id ? { ...prev, completed: !prev.completed } : prev
    );
  };

  const openAssignmentDetailModal = (item: TaskItem) => {
    setSelectedAssignmentItem(item);
    setAssignmentSubmissionText(item.submissionText || '');
    setAssignmentSubFileName(item.submissionFileName || '');
    setAssignmentSubFileUrl(item.submissionFileUrl);
    setAssignmentSubFileType(item.submissionFileType || '');
    setAssignmentSubFileSize(item.submissionFileSize || '');
  };

  const handleSaveAssignmentSubmission = () => {
    if (!selectedAssignmentItem) return;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === selectedAssignmentItem.id
          ? {
              ...t,
              status: activeRole === 'Guru' ? 'Sudah Dinilai' : 'Dikumpulkan',
              submissionText: assignmentSubmissionText.trim() || undefined,
              submissionFileName: assignmentSubFileName || undefined,
              submissionFileUrl: assignmentSubFileUrl,
              submissionFileType: assignmentSubFileType || undefined,
              submissionFileSize: assignmentSubFileSize || undefined,
            }
          : t
      )
    );
    setSelectedAssignmentItem(null);
    showToast(
      activeRole === 'Guru'
        ? 'Penilaian & catatan tugas berhasil disimpan.'
        : 'Tugas dan lampiran Anda berhasil dikumpulkan!'
    );
  };

  const renderAssignmentModal = () =>
    selectedAssignmentItem ? (
      <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
          <div className="flex items-start justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">{selectedAssignmentItem.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedAssignmentItem.course} · {selectedAssignmentItem.due}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAssignmentItem(null)}
              className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {selectedAssignmentItem.instructions && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 space-y-1">
              <p className="font-bold text-slate-900 text-xs">Instruksi Tugas</p>
              <p className="whitespace-pre-line leading-relaxed">
                {selectedAssignmentItem.instructions}
              </p>
            </div>
          )}

          {selectedAssignmentItem.attachmentName && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#047857]">Lampiran Soal / LKPD</p>
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {selectedAssignmentItem.attachmentName}
                  {selectedAssignmentItem.attachmentSize
                    ? ` (${selectedAssignmentItem.attachmentSize})`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleOpenPreviewAttachment({
                      id: `asg-${selectedAssignmentItem.id}`,
                      name: selectedAssignmentItem.attachmentName!,
                      fileUrl: selectedAssignmentItem.attachmentUrl,
                      type: selectedAssignmentItem.attachmentType,
                      size: selectedAssignmentItem.attachmentSize,
                      uploadedBy: 'Guru Pengampu',
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-[#047857] hover:bg-emerald-50 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Lihat Lampiran</span>
                </button>
                {selectedAssignmentItem.attachmentUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadPreviewItem({
                        id: `asg-${selectedAssignmentItem.id}`,
                        name: selectedAssignmentItem.attachmentName!,
                        type: selectedAssignmentItem.attachmentType || 'BERKAS',
                        fileUrl: selectedAssignmentItem.attachmentUrl,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              {activeRole === 'Guru' ? 'Catatan Penilaian Guru' : 'Tautan / Catatan Jawaban'}
            </label>
            <textarea
              rows={3}
              value={assignmentSubmissionText}
              onChange={(e) => setAssignmentSubmissionText(e.target.value)}
              placeholder={
                activeRole === 'Guru'
                  ? 'Tulis komentar dan nilai untuk murid...'
                  : 'Tempel tautan hasil praktik atau tulis catatan jawaban...'
              }
              className="w-full p-3 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#059669] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {activeRole === 'Guru'
                ? 'Lampirkan Berkas Umpan Balik (Opsional)'
                : 'Unggah Berkas Jawaban (PDF, Word, Gambar, dll.)'}
            </label>
            <input
              id="assignment-sub-file"
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const ext = detectMaterialType(f.name, f.type);
                  const sizeLabel = formatFileSizeLabel(f.size);
                  const objUrl = URL.createObjectURL(f);
                  setAssignmentSubFileName(f.name);
                  setAssignmentSubFileUrl(objUrl);
                  setAssignmentSubFileType(ext);
                  setAssignmentSubFileSize(sizeLabel);
                  if (f.size <= 2.5 * 1024 * 1024) {
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setAssignmentSubFileUrl(reader.result);
                    };
                    reader.readAsDataURL(f);
                  }
                }
                e.target.value = '';
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                htmlFor="assignment-sub-file"
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#059669] shrink-0" />
                <span>{assignmentSubFileName ? 'Ganti berkas lokal' : 'Pilih dari perangkat'}</span>
              </label>
              <button
                type="button"
                onClick={() => setDrivePickerTarget('assignmentSub')}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer transition-colors"
              >
                <HardDrive className="w-4 h-4 shrink-0" />
                <span>Pilih / Unggah Google Drive</span>
              </button>
            </div>

            {assignmentSubFileName && (
              <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span className="font-semibold text-slate-800 truncate">
                  {assignmentSubFileName} ({assignmentSubFileType} · {assignmentSubFileSize})
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPreviewAttachment({
                        id: `sub-${selectedAssignmentItem.id}`,
                        name: assignmentSubFileName,
                        fileUrl: assignmentSubFileUrl,
                        type: assignmentSubFileType,
                        size: assignmentSubFileSize,
                        uploadedBy: userInfo.name,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#047857] font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Lihat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignmentSubFileName('');
                      setAssignmentSubFileUrl(undefined);
                      setAssignmentSubFileType('');
                      setAssignmentSubFileSize('');
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSelectedAssignmentItem(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAssignmentSubmission}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{activeRole === 'Guru' ? 'Simpan Penilaian' : 'Kumpulkan Tugas'}</span>
            </button>
          </div>
        </div>
      </div>
    ) : null;

  const renderDocumentViewerModal = () => (
    <DocumentViewerModal
      documentItem={viewerDoc}
      onClose={() => setViewerDoc(null)}
      onDownload={handleDownloadPreviewItem}
      onToggleComplete={
        viewerDoc && materials.some((m) => m.id === viewerDoc.id)
          ? toggleMaterialComplete
          : undefined
      }
    />
  );

  const handleSaveAssignment = (asg: AssignmentData) => {
    const taskId: number | string = cloudUser ? `tsk_${Date.now()}` : asg.id;
    const dueLabel = asg.dueDate ? asg.dueDate.replace('T', ' ') + ' WIB' : 'Jadwal fleksibel';
    const pointsLabel = `${asg.maxScore} Poin`;
    setTasks((prev) => [
      {
        id: taskId,
        title: asg.title,
        course: asg.course,
        due: dueLabel,
        points: pointsLabel,
        status: asg.status,
        type: 'assignment',
        instructions: asg.instructions,
        attachmentName: asg.attachmentName,
        attachmentUrl: asg.attachmentUrl,
        attachmentType: asg.attachmentType,
        attachmentSize: asg.attachmentSize,
      },
      ...prev,
    ]);
    if (cloudUser && canManageClass) {
      void createCloudTask({
        id: String(taskId),
        title: asg.title,
        courseName: asg.course,
        taskType: 'assignment',
        dueLabel,
        pointsLabel,
        status: asg.status === 'Draf' ? 'Draf' : 'Terbit',
        instructions: asg.instructions,
        attachmentName: asg.attachmentName,
        driveUrl: isValidHttpsUrl(asg.attachmentUrl) ? asg.attachmentUrl : undefined,
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    showToast(`Tugas "${asg.title}" berhasil disimpan.`);
  };

  const handleSaveQuiz = (quiz: QuizData) => {
    const taskId: number | string = cloudUser ? `tsk_${Date.now()}` : quiz.id;
    const dueLabel = `Durasi ${quiz.durationMinutes} Menit`;
    const pointsLabel = `${quiz.questions.reduce((s, q) => s + (Number(q.points) || 20), 0)} Poin · ${quiz.questions.length} Soal AKM`;
    setTasks((prev) => [
      {
        id: taskId,
        title: quiz.title,
        course: quiz.course,
        due: dueLabel,
        points: pointsLabel,
        status: quiz.status,
        type: 'quiz',
        questions: quiz.questions,
      },
      ...prev,
    ]);
    if (cloudUser && canManageClass) {
      void createCloudTask({
        id: String(taskId),
        title: quiz.title,
        courseName: quiz.course,
        taskType: 'quiz',
        dueLabel,
        pointsLabel,
        status: quiz.status === 'Draf' ? 'Draf' : 'Terbit',
      }).catch((err) => showToast(formatFirestoreErrorMessage(err), 'warning'));
    }
    showToast(`Kuis CBT "${quiz.title}" (${quiz.questions.length} soal) berhasil disimpan.`);
  };

  const handleRequestSyncGradesToSheets = () => {
    void (async () => {
      const meta = await loadActiveSpreadsheetMeta();
      if (!meta?.spreadsheetId) {
        showToast(
          'Hubungkan atau buat Google Spreadsheet terlebih dahulu sebelum menyinkronkan nilai.',
          'info'
        );
        onOpenSheetsModal?.();
        return;
      }

      const timestamp = new Date().toLocaleString('id-ID');
      const rowsToSync = gradeRows.map((r) => [
        timestamp,
        r.nisn,
        r.name,
        r.course,
        r.tugas,
        r.kuis,
        r.praktik,
        Number(r.avg.toFixed(1)),
        r.avg >= 75 ? 'TUNTAS' : 'REMIDI',
      ]);

      setWorkspaceConfirm({
        request: {
          title: 'Sinkronkan Buku Nilai ke Google Sheets',
          description: `Sebanyak ${rowsToSync.length} baris rekap nilai akan ditulis ke tab "Nilai_Kuis_AKM" pada Spreadsheet tujuan. Data lama di tab tersebut akan diperbarui dengan daftar nilai terbaru.`,
          targetLabel: `${meta.spreadsheetTitle} (${meta.spreadsheetId})`,
          confirmLabel: 'Ya, Sinkronkan Nilai',
          isDestructive: true,
        },
        action: async () => {
          await syncSheetTabRows(
            meta.spreadsheetId,
            'Nilai_Kuis_AKM',
            Array.from(LMS_SHEET_DEFINITIONS[1].headers),
            rowsToSync
          );
          showToast(`${rowsToSync.length} nilai murid berhasil disinkronkan ke Google Sheets.`);
        },
      });
    })();
  };

  const renderWorkspaceModals = () => (
    <>
      <GoogleDrivePickerModal
        isOpen={drivePickerTarget !== null}
        onClose={() => setDrivePickerTarget(null)}
        title={
          drivePickerTarget === 'material'
            ? 'Pilih atau Unggah Materi ke Google Drive'
            : drivePickerTarget === 'assignmentSub'
            ? 'Pilih atau Unggah Jawaban ke Google Drive'
            : drivePickerTarget === 'profileBrowse'
            ? 'Jelajah & Unggah File di Google Drive'
            : 'Pilih atau Unggah Lampiran Diskusi dari Google Drive'
        }
        initialFilter="all"
        onSelectFile={(file: DriveFileItem) => {
          if (drivePickerTarget === 'material') {
            setMaterialFileName(file.name);
            setMaterialFileUrl(file.previewUrl);
            setMaterialFileMime(file.mimeType);
            setMaterialFileSize(file.sizeLabel || 'Google Drive');
            setMaterialDriveUrlInput(file.webViewLink || file.previewUrl);
            setUploadMaterialError('');
            setMaterialTitle((prev) => (prev.trim() ? prev : file.name));
            showToast(`File "${file.name}" dipilih dari Google Drive.`);
          } else if (drivePickerTarget === 'post') {
            setNewPostAttachment(file.name);
            setNewPostAttachmentUrl(file.previewUrl || file.webViewLink);
            showToast(`Lampiran "${file.name}" ditautkan dari Google Drive.`);
          } else if (drivePickerTarget === 'assignmentSub') {
            setAssignmentSubFileName(file.name);
            setAssignmentSubFileUrl(file.webViewLink || file.previewUrl);
            setAssignmentSubFileType(file.fileType || 'DRIVE');
            setAssignmentSubFileSize(file.sizeLabel || 'Google Drive');
            showToast(`Berkas "${file.name}" ditautkan dari Google Drive.`);
          } else if (drivePickerTarget === 'profileBrowse') {
            handleOpenPreviewAttachment({
              id: `drv-${file.id}`,
              name: file.name,
              fileUrl: file.webViewLink || file.previewUrl,
              type: file.fileType,
              size: file.sizeLabel,
              uploadedBy: userInfo.name,
            });
            showToast(`File "${file.name}" dibuka dari Google Drive.`);
          }
          setDrivePickerTarget(null);
        }}
      />
      <WorkspaceConfirmModal
        request={workspaceConfirm?.request || null}
        isLoading={isWorkspaceActionRunning}
        onCancel={() => {
          if (!isWorkspaceActionRunning) setWorkspaceConfirm(null);
        }}
        onConfirm={() => {
          if (!workspaceConfirm) return;
          void (async () => {
            setIsWorkspaceActionRunning(true);
            try {
              await workspaceConfirm.action();
              setWorkspaceConfirm(null);
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Sheets.',
                'warning'
              );
            } finally {
              setIsWorkspaceActionRunning(false);
            }
          })();
        }}
      />
    </>
  );

  const handleGradeRecorded = (grade: {
    nisn: string;
    name: string;
    course: string;
    tugas: number;
    kuis: number;
    praktik: number;
    avg: number;
  }) => {
    setGradeRows((prev) => [grade, ...prev]);
    showToast(`Nilai ujian ${grade.avg.toFixed(0)} berhasil dicatat di Buku Nilai.`);
  };

  const exportCSV = () => {
    const csv =
      'data:text/csv;charset=utf-8,' +
      [
        'NISN,Nama,Mata Pelajaran,Tugas,Kuis,Praktik,Rata-rata',
        ...gradeRows.map((r) => `${r.nisn},${r.name},${r.course},${r.tugas},${r.kuis},${r.praktik},${r.avg}`),
      ].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'Rekap-Nilai-SMKN1-Sidayu.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Rekap nilai berhasil diekspor ke file CSV.');
  };

  const filteredCourses = courseList.filter((course) => {
    const q = courseSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      course.title.toLowerCase().includes(q) ||
      course.teacher.toLowerCase().includes(q) ||
      course.class.toLowerCase().includes(q);
    const matchesMajor =
      courseMajorFilter === 'ALL' ||
      course.class.toUpperCase().includes(courseMajorFilter) ||
      course.major.toUpperCase().includes(courseMajorFilter);
    return matchesSearch && matchesMajor;
  });

  // =========================================================================
  // 1. BERANDA (COURSERA / CANVAS MODERN LMS HOME)
  // =========================================================================
  if (currentTab === 'dashboard') {
    if (activeRole === 'Kepala Sekolah') {
      return (
        <PrincipalMonitoringView
          onInspectClass={(majorOrClass) => {
            const match = courseList.find(
              (c) =>
                c.class.toUpperCase().includes(majorOrClass.toUpperCase()) ||
                c.major.toUpperCase() === majorOrClass.toUpperCase()
            );
            if (match) {
              openClassroom(match);
            } else {
              onSelectTab('courses');
            }
          }}
          onOpenSheetsModal={onOpenSheetsModal}
        />
      );
    }

    const featuredCourse = courseList[0];

    return (
      <div className="space-y-6">
        {/* Top Greeting Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#047857]">
              Selamat Datang Kembali · {activeRole === 'Siswa' ? 'Murid' : activeRole}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 mt-0.5">
              Halo, {userInfo.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {effectiveProfile?.role === 'Admin' && onOpenAdminUsersModal && (
              <button
                type="button"
                onClick={onOpenAdminUsersModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-xs sm:text-sm font-semibold text-[#047857] transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Kelola User &amp; Role</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveCourse(null);
                onSelectTab('courses');
              }}
              className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              Semua Kelas
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayerTitle('Asesmen Kompetensi Kejuruan (AKM) CBT - Standar ANBK');
                setPlayerCourse('X TKJ 1 - Pemrograman Web & Mobile');
                setPlayerQuestions(akmSampleQuestions);
                setIsPlayerOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Mulai Ujian AKM
            </button>
          </div>
        </div>

        {/* Main 2-Column LMS Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Primary Learning Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Featured Resume Learning Banner (Coursera / Udemy / Dicoding Style) */}
            {featuredCourse && (
              <section className="relative rounded-3xl overflow-hidden border border-slate-200 bg-slate-900 text-white min-h-[210px] flex flex-col justify-end">
                <CourseCoverImage
                  major={featuredCourse.major}
                  title={featuredCourse.title}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-slate-950/25" />

                <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                  <div className="space-y-2 max-w-xl">
                    <p className="text-xs font-semibold text-emerald-300">
                      Lanjutkan Belajar · {featuredCourse.class}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-balance">
                      {featuredCourse.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200">
                      Pengampu: {featuredCourse.teacher} · {featuredCourse.modules} Modul
                    </p>

                    <div className="pt-2 max-w-xs">
                      <div className="flex justify-between text-xs text-slate-200 mb-1.5">
                        <span>Progres Kelas</span>
                        <span className="font-bold tabular-nums">{featuredCourse.progress}%</span>
                      </div>
                      <div className="w-full bg-white/20 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-[#10B981] h-full rounded-full"
                          style={{ width: `${featuredCourse.progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openClassroom(featuredCourse, 'materi')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Lanjutkan Materi</span>
                  </button>
                </div>
              </section>
            )}

            {/* Quick Access Jurnal PKL & Refleksi khusus Murid */}
            {activeRole === 'Siswa' && (
              <section className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
                    <NotebookPen className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Jurnal PKL &amp; Jurnal Refleksi Murid
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Isi catatan harian PKL maupun refleksi belajar dengan template resmi (Segitiga Refleksi, Metode KULKAS, 4F, dan lainnya).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab('jurnal')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Buka Jurnal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            )}

            {/* Active Courses Grid with Cover Art */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Kelas Saya Semester Ini
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCourse(null);
                    onSelectTab('courses');
                  }}
                  className="text-xs font-semibold text-[#047857] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Lihat Semua ({courseList.length})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {courseList.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openClassroom(c)}
                    className="group text-left bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 overflow-hidden transition-all flex flex-col justify-between cursor-pointer"
                  >
                    <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                      <CourseCoverImage
                        major={c.major}
                        title={c.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                      <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between text-xs text-white font-semibold">
                        <span>{c.class}</span>
                        <span className="tabular-nums text-slate-200">{c.students} Murid</span>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between w-full">
                      <div>
                        <h3 className="font-bold text-sm text-slate-900 leading-snug group-hover:text-[#047857] transition-colors">
                          {c.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">{c.teacher}</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                          <span>Progres Belajar</span>
                          <span className="font-bold text-[#047857] tabular-nums">{c.progress}%</span>
                        </div>
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#059669] h-full rounded-full"
                            style={{ width: `${c.progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right Sidebar: To-Do Agenda, Summary Metrics, Announcements */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Agenda / To-Do List (Canvas / Classroom signature widget) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Agenda &amp; Tenggat</h2>
                <button
                  type="button"
                  onClick={() => onSelectTab('assignments')}
                  className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                >
                  Semua
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {tasks.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (t.type === 'quiz') {
                        setPlayerTitle(t.title);
                        setPlayerCourse(t.course);
                        setPlayerQuestions(t.questions || akmSampleQuestions);
                        setIsPlayerOpen(true);
                      } else {
                        openAssignmentDetailModal(t);
                      }
                    }}
                    className="w-full py-3 first:pt-1 last:pb-0 text-left hover:bg-slate-50/70 rounded-xl transition-colors cursor-pointer block"
                  >
                    <p className="text-xs font-semibold text-[#047857]">
                      {t.type === 'quiz' ? 'Kuis AKM CBT' : 'Tugas Praktik'}
                    </p>
                    <p className="text-xs font-bold text-slate-900 mt-0.5 line-clamp-2">
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{t.due}</span>
                    </p>
                  </button>
                ))}
              </div>
            </section>

            {/* 2x2 Compact Metrics */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-sm font-bold text-slate-900 mb-3.5">Ringkasan Akademik</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Kelas Aktif</span>
                  <span className="text-xl font-extrabold text-slate-900 mt-1 block tabular-nums">
                    {courseList.length}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Kehadiran</span>
                  <span className="text-xl font-extrabold text-[#047857] mt-1 block tabular-nums">
                    96%
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Rata-rata Nilai</span>
                  <span className="text-xl font-extrabold text-slate-900 mt-1 block tabular-nums">
                    {activeRole === 'Guru' ? '85.2' : '88.4'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Tugas &amp; Kuis</span>
                  <span className="text-xl font-extrabold text-amber-700 mt-1 block tabular-nums">
                    {tasks.length}
                  </span>
                </div>
              </div>
            </section>

            {/* Teams Activity & Quick Shortcuts */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Aktivitas &amp; Obrolan Teams</h2>
                <button
                  type="button"
                  onClick={() => onSelectTab('chat')}
                  className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                >
                  Buka Obrolan
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (featuredCourse) openClassroom(featuredCourse, 'diskusi', 'Umum');
                  }}
                  className="w-full py-2.5 first:pt-0 text-left hover:bg-slate-50 rounded-xl transition-colors cursor-pointer block"
                >
                  <p className="font-bold text-[#047857]"># Umum · {featuredCourse?.class || 'X TKJ 1'}</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Wahyu Wibowo membagikan pengumuman Modul 4 &amp; Asesmen AKM CBT.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab('chat')}
                  className="w-full py-2.5 last:pb-0 text-left hover:bg-slate-50 rounded-xl transition-colors cursor-pointer block"
                >
                  <p className="font-bold text-slate-900">Obrolan Grup Kelas X TKJ 1</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    2 pesan baru · Diskusi kesiapan Lab TKJ 1 &amp; jadwal tatap muka.
                  </p>
                </button>
              </div>
            </section>

            {/* School Notices */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Pengumuman Sekolah</h2>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2.5 first:pt-0">
                  <p className="font-bold text-amber-800">Jadwal PTS Semester Ganjil</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Dimulai 20 Oktober 2026. Pastikan jadwal ujian sudah dicek.
                  </p>
                </div>
                <div className="py-2.5 last:pb-0">
                  <p className="font-bold text-[#047857]">Prestasi LKS Jawa Timur</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Juara 1 bidang IT Network System Administration diraih SMKN 1 Sidayu.
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>

        {/* Reusable Modals when clicking Agenda directly from Home */}
        {renderAssignmentModal()}
        {renderDocumentViewerModal()}
        {renderWorkspaceModals()}

        <AKMQuizPlayerModal
          isOpen={isPlayerOpen}
          onClose={() => setIsPlayerOpen(false)}
          quizTitle={playerTitle}
          courseName={playerCourse}
          durationMinutes={45}
          questions={playerQuestions}
          cloudUser={cloudUser}
          onGradeRecorded={handleGradeRecorded}
        />
      </div>
    );
  }

  const renderMeetingModal = (fallbackTitle: string) =>
    isMeetingOpen ? (
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 text-center">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-left">
            <div>
              <h3 className="text-base font-bold text-slate-900">Sesi Tatap Muka Online</h3>
              <p className="text-xs text-slate-500">{meetingRoomTitle || fallbackTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsMeetingOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl py-10 px-6 space-y-2">
            <div className="w-16 h-16 rounded-full bg-[#059669] mx-auto flex items-center justify-center text-xl font-bold">
              {userInfo.initials}
            </div>
            <p className="font-bold text-base mt-2">{userInfo.name}</p>
            <p className="text-xs text-slate-300">
              {camOn ? 'Kamera aktif' : 'Kamera dimatikan'} ·{' '}
              {micOn ? 'Mikrofon aktif' : 'Mikrofon dibisukan'}
            </p>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setMicOn((prev) => !prev)}
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                micOn
                  ? 'bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span>{micOn ? 'Mikrofon' : 'Bisu'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCamOn((prev) => !prev)}
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                camOn
                  ? 'bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span>{camOn ? 'Kamera' : 'Mati'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMeetingOpen(false);
                showToast('Sesi tatap muka selesai.');
              }}
              className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Akhiri</span>
            </button>
          </div>
        </div>
      </div>
    ) : null;

  // =========================================================================
  // 1B. OBROLAN (MICROSOFT TEAMS DIRECT & GROUP CHAT)
  // =========================================================================
  if (currentTab === 'chat') {
    return (
      <div className="space-y-4">
        <TeamsChatView
          activeRole={activeRole}
          userName={userInfo.name}
          userInitials={userInfo.initials}
          onStartVideoCall={(roomName) => {
            setMeetingRoomTitle(roomName);
            setIsMeetingOpen(true);
          }}
        />
        {renderMeetingModal('Rapat Obrolan Teams')}
      </div>
    );
  }

  // =========================================================================
  // 1C. JURNAL PKL & JURNAL REFLEKSI MURID
  // =========================================================================
  if (currentTab === 'jurnal') {
    return (
      <StudentJournalView
        studentName={userInfo.name}
        idLabel={userInfo.idLabel}
        classLabel={cloudUser?.className || 'X TKJ 1'}
        cloudUser={cloudUser}
      />
    );
  }

  // =========================================================================
  // 2. KELAS SAYA (LIST & MODERN RUANG KELAS)
  // =========================================================================
  if (currentTab === 'courses') {
    if (activeCourse) {
      const channels = getChannelsForCourse(activeCourse.id);
      const allCoursePosts = posts.filter(
        (p) => p.courseId === activeCourse.id || (activeCourse.id === 'cls-1' && p.courseId === 'cls-1')
      );
      const channelPosts = allCoursePosts.filter(
        (p) => (p.channel || 'Umum') === activeChannel
      );
      const courseMaterials = materials.filter(
        (m) => m.courseId === activeCourse.id || m.courseId === 'cls-1'
      );
      const courseNotes = classNotes.filter(
        (n) => n.courseId === activeCourse.id || n.courseId === 'cls-1'
      );
      const completedCount = courseMaterials.filter((m) => m.completed).length;

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT MICROSOFT TEAMS RAIL: CLASS SWITCHER & CHANNELS */}
            <aside className="hidden lg:block lg:col-span-3 bg-white rounded-3xl border border-slate-200 p-4 space-y-5">
              <div className="space-y-3 pb-4 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveCourse(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#047857] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Semua Tim Kelas</span>
                </button>

                <div>
                  <label
                    htmlFor="teams-class-switcher"
                    className="block text-[11px] font-semibold text-slate-500 mb-1"
                  >
                    Tim Kelas Aktif
                  </label>
                  <select
                    id="teams-class-switcher"
                    value={activeCourse.id}
                    onChange={(e) => {
                      const next = courseList.find((c) => c.id === e.target.value);
                      if (next) openClassroom(next, classroomTab, 'Umum');
                    }}
                    className="w-full px-3 py-2 text-xs font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  >
                    {courseList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.class} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Channels List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-900">Saluran Kelas</span>
                  {canManageClass && (
                    <button
                      type="button"
                      onClick={() => setIsAddingChannel((prev) => !prev)}
                      title="Tambah saluran baru"
                      className="text-xs font-semibold text-[#047857] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Saluran</span>
                    </button>
                  )}
                </div>

                {isAddingChannel && (
                  <form onSubmit={handleAddChannel} className="p-2 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <input
                      type="text"
                      value={newChannelName}
                      onChange={(e) => setNewChannelName(e.target.value)}
                      placeholder="Nama saluran baru..."
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingChannel(false);
                          setNewChannelName('');
                        }}
                        className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#059669] text-white rounded-lg cursor-pointer"
                      >
                        Buat
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1">
                  {channels.map((ch) => {
                    const isChannelActive = activeChannel === ch && classroomTab === 'diskusi';
                    const count = allCoursePosts.filter((p) => (p.channel || 'Umum') === ch).length;
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setActiveChannel(ch);
                          setClassroomTab('diskusi');
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isChannelActive
                            ? 'bg-emerald-50 text-[#047857]'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Hash className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{ch}</span>
                        </span>
                        {count > 0 && (
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Teams Meeting Card */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">Rapat Tatap Muka</p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Mulai sesi kelas sinkron bersama {activeCourse.students} murid di ruang video.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMeetingRoomTitle(`${activeCourse.class} · ${activeCourse.title}`);
                    setIsMeetingOpen(true);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Rapat Sekarang</span>
                </button>
              </div>
            </aside>

            {/* RIGHT MAIN WORKSPACE: LMS COVER HEADER + TEAMS TABS */}
            <div className="lg:col-span-9 space-y-5">
              <section className="rounded-3xl overflow-hidden border border-slate-200 bg-white">
                <div className="relative min-h-[175px] sm:min-h-[195px] bg-slate-900 text-white flex flex-col justify-between p-5 sm:p-6">
                  <CourseCoverImage
                    major={activeCourse.major}
                    title={activeCourse.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/30" />

                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveCourse(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-md hover:bg-white/25 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Semua Kelas</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(activeCourse.code);
                          showToast(`Kode tim ${activeCourse.code} disalin.`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-md hover:bg-white/25 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Kode: {activeCourse.code}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMeetingRoomTitle(`${activeCourse.class} · ${activeCourse.title}`);
                          setIsMeetingOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Tatap Muka</span>
                      </button>

                      {canManageClass && (
                        confirmDeleteCourseId === activeCourse.id ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-950/90 border border-rose-400/50 text-white text-xs backdrop-blur-md">
                            <span className="font-semibold">Hapus kelas?</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(activeCourse.id)}
                              className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCourseId(null)}
                              className="px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="relative" data-course-menu>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenCourseMenuId((prev) =>
                                  prev === `header-${activeCourse.id}` ? null : `header-${activeCourse.id}`
                                )
                              }
                              aria-label={`Aksi untuk kelas ${activeCourse.class}`}
                              aria-expanded={openCourseMenuId === `header-${activeCourse.id}`}
                              title="Menu Aksi Kelas"
                              className="p-2 rounded-xl bg-white/15 backdrop-blur-md hover:bg-white/25 text-white transition-colors cursor-pointer"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {openCourseMenuId === `header-${activeCourse.id}` && (
                              <div className="absolute right-0 top-full mt-1.5 z-30 w-44 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs text-slate-800">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCourseMenuId(null);
                                    setEditingCourse(activeCourse);
                                    setIsAddClassOpen(true);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4 shrink-0 text-[#059669]" />
                                  <span>Edit Kelas</span>
                                </button>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCourseMenuId(null);
                                    setConfirmDeleteCourseId(activeCourse.id);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                  <span>Hapus Kelas</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="relative z-10 mt-5">
                    <p className="text-xs font-semibold text-emerald-300">
                      {activeCourse.class} · Jurusan {activeCourse.major} · {activeCourse.students} Murid · Saluran # {activeChannel}
                    </p>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                      {activeCourse.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-200 mt-1">
                      Pengampu: <strong>{activeCourse.teacher}</strong>
                    </p>
                  </div>
                </div>

                {/* Mobile Class Switcher & Horizontal Channel Bar */}
                <div className="lg:hidden px-4 py-3 space-y-2.5 bg-slate-50 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Pilih Tim Kelas Aktif"
                      value={activeCourse.id}
                      onChange={(e) => {
                        const next = courseList.find((c) => c.id === e.target.value);
                        if (next) openClassroom(next, classroomTab, 'Umum');
                      }}
                      className="min-w-0 flex-1 px-3 py-2 text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    >
                      {courseList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.class} · {c.title}
                        </option>
                      ))}
                    </select>
                    {canManageClass && (
                      <button
                        type="button"
                        onClick={() => setIsAddingChannel((prev) => !prev)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#047857] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Saluran</span>
                      </button>
                    )}
                  </div>

                  {isAddingChannel && (
                    <form onSubmit={handleAddChannel} className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center gap-2">
                      <input
                        type="text"
                        value={newChannelName}
                        onChange={(e) => setNewChannelName(e.target.value)}
                        placeholder="Nama saluran baru..."
                        className="min-w-0 flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingChannel(false);
                          setNewChannelName('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold bg-[#059669] text-white rounded-lg cursor-pointer"
                      >
                        Buat
                      </button>
                    </form>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {channels.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setActiveChannel(ch);
                          setClassroomTab('diskusi');
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                          activeChannel === ch && classroomTab === 'diskusi'
                            ? 'bg-white text-[#047857] border border-emerald-200 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Hash className="w-3 h-3" />
                        <span>{ch}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Microsoft Teams + Modern LMS Tab Strip */}
                <div className="px-4 sm:px-6 py-3 flex items-center gap-1.5 overflow-x-auto bg-white border-t border-slate-100">
                  {[
                    { id: 'diskusi', label: 'Postingan', icon: MessageSquare },
                    { id: 'materi', label: 'File & Modul', icon: FolderOpen },
                    { id: 'tugas', label: 'Tugas & Kuis', icon: ClipboardList },
                    { id: 'nilai', label: 'Nilai', icon: Award },
                    { id: 'catatan', label: 'Catatan Kelas', icon: NotebookPen },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = classroomTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setClassroomTab(tab.id as any)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#059669] text-white'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* TAB 1: POSTINGAN / ALUR DISKUSI PER SALURAN */}
              {classroomTab === 'diskusi' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleCreatePost}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                          <Hash className="w-4 h-4 text-[#059669]" />
                          <span>{activeChannel}</span>
                        </span>

                        {canManageClass && (
                          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setNewPostKind('discussion')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                newPostKind === 'discussion'
                                  ? 'bg-white text-slate-900 shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Percakapan
                            </button>
                            <button
                              type="button"
                              onClick={() => setNewPostKind('announcement')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                newPostKind === 'announcement'
                                  ? 'bg-[#059669] text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <Megaphone className="w-3 h-3" />
                              <span>Pengumuman</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const nextMuted = !isDiscussionMuted;
                          setIsDiscussionMuted(nextMuted);
                          showToast(
                            nextMuted
                              ? `Notifikasi saluran # ${activeChannel} dibisukan.`
                              : `Notifikasi saluran # ${activeChannel} diaktifkan.`,
                            'info'
                          );
                        }}
                        title={isDiscussionMuted ? 'Aktifkan notifikasi saluran' : 'Bisukan notifikasi saluran'}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          isDiscussionMuted
                            ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {isDiscussionMuted ? (
                          <BellOff className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Bell className="w-3.5 h-3.5 text-[#059669]" />
                        )}
                        <span>{isDiscussionMuted ? 'Saluran Dibisukan' : 'Notifikasi Aktif'}</span>
                      </button>
                    </div>

                    {newPostKind === 'announcement' && (
                      <input
                        type="text"
                        value={newAnnouncementTitle}
                        onChange={(e) => setNewAnnouncementTitle(e.target.value)}
                        placeholder="Judul pengumuman penting (contoh: Jadwal Praktikum Lab TKJ)..."
                        className="w-full px-3.5 py-2.5 text-sm font-semibold bg-emerald-50/60 border border-emerald-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    )}

                    <textarea
                      id="class-post-input"
                      rows={3}
                      value={newPostText}
                      onChange={(e) => setNewPostText(e.target.value)}
                      placeholder={`Mulai percakapan baru di # ${activeChannel}...`}
                      className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                    />

                    {newPostAttachment && (
                      <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-[#047857]">
                        <span className="font-medium truncate">Lampiran: {newPostAttachment}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setNewPostAttachment(null);
                            setNewPostAttachmentUrl(undefined);
                          }}
                          className="text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 relative">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={postFileRef}
                          type="file"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setNewPostAttachment(f.name);
                              setNewPostAttachmentUrl(URL.createObjectURL(f));
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => postFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Paperclip className="w-4 h-4 text-[#059669]" />
                          <span>Lampirkan Berkas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrivePickerTarget('post')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs font-semibold text-[#047857] hover:bg-emerald-100 cursor-pointer"
                        >
                          <HardDrive className="w-4 h-4" />
                          <span>Google Drive</span>
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowPostEmojiPicker((prev) => !prev)}
                            aria-label="Sisipkan emote ke diskusi"
                            title="Sisipkan Emote / Emoji"
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                              showPostEmojiPicker
                                ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Smile className="w-4 h-4 text-[#059669]" />
                            <span>Emote</span>
                          </button>

                          {showPostEmojiPicker && (
                            <div className="absolute left-0 bottom-full mb-2 z-20 w-60 max-w-[calc(100vw-2rem)] p-2.5 bg-white rounded-2xl border border-slate-200 shadow-lg grid grid-cols-6 gap-1">
                              {DISCUSSION_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => {
                                    setNewPostText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${emoji} `);
                                    setShowPostEmojiPicker(false);
                                  }}
                                  className="h-9 rounded-xl hover:bg-emerald-50 text-lg flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!newPostText.trim() && !newPostAttachment}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim</span>
                      </button>
                    </div>
                  </form>

                  {channelPosts.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-1.5">
                      <p className="text-sm font-bold text-slate-900">
                        Belum ada percakapan di # {activeChannel}
                      </p>
                      <p className="text-xs text-slate-500">
                        Tulis pesan pertama di atas untuk memulai diskusi pada saluran ini.
                      </p>
                    </div>
                  ) : (
                    channelPosts.map((post) => (
                      <article
                        key={post.id}
                        className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
                      >
                        {post.postKind === 'announcement' && (
                          <div className="bg-gradient-to-r from-[#0F172A] to-[#064E3B] text-white px-5 py-3 flex items-center gap-2.5">
                            <Megaphone className="w-4 h-4 text-emerald-300 shrink-0" />
                            <h3 className="text-sm font-bold leading-snug">
                              {post.announcementTitle || 'Pengumuman Kelas'}
                            </h3>
                          </div>
                        )}

                        <div className="p-5 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-slate-900">{post.author}</p>
                              <p className="text-xs text-slate-500">
                                {post.role} · {post.time} · # {post.channel || 'Umum'}
                              </p>
                            </div>

                            {(post.author === userInfo.name || canManageClass) && (
                              <div className="flex items-center gap-1 shrink-0">
                                {confirmDeletePostId === post.id ? (
                                  <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2 py-1 text-xs">
                                    <span className="font-semibold text-rose-700 mr-1">Hapus?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePost(post.id)}
                                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                                    >
                                      Ya
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeletePostId(null)}
                                      className="px-2 py-0.5 rounded-lg text-slate-600 hover:bg-white font-semibold cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditPost(post)}
                                      aria-label="Edit postingan"
                                      title="Edit Postingan"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#047857] hover:bg-emerald-50 transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeletePostId(post.id)}
                                      aria-label="Hapus postingan"
                                      title="Hapus Postingan"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          {editingPostId === post.id ? (
                            <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                              {post.postKind === 'announcement' && (
                                <input
                                  type="text"
                                  value={editPostTitle}
                                  onChange={(e) => setEditPostTitle(e.target.value)}
                                  placeholder="Judul pengumuman..."
                                  className="w-full px-3 py-2 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                                />
                              )}
                              <textarea
                                rows={3}
                                value={editPostText}
                                onChange={(e) => setEditPostText(e.target.value)}
                                className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingPostId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditPost(post.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Simpan
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-sm text-slate-700 leading-relaxed">{post.content}</p>
                          )}

                          {post.attachment && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenPreviewAttachment({
                                    id: `post-${post.id}`,
                                    name: post.attachment!,
                                    fileUrl: post.attachmentUrl,
                                    uploadedBy: post.author,
                                  })
                                }
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#047857] hover:bg-emerald-100 cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                                <span>Lihat Lampiran: {post.attachment}</span>
                              </button>
                              {post.attachmentUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDownloadPreviewItem({
                                      id: `post-${post.id}`,
                                      name: post.attachment!,
                                      type: detectMaterialType(post.attachment!),
                                      fileUrl: post.attachmentUrl,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                  <span>Unduh</span>
                                </button>
                              )}
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 relative">
                            <button
                              type="button"
                              onClick={() => {
                                const delta: 1 | -1 = post.likedByMe ? -1 : 1;
                                setPosts((prev) =>
                                  prev.map((item) =>
                                    item.id === post.id
                                      ? {
                                          ...item,
                                          likedByMe: !item.likedByMe,
                                          likes: Math.max(0, item.likes + delta),
                                        }
                                      : item
                                  )
                                );
                                if (
                                  cloudUser &&
                                  typeof post.id === 'string' &&
                                  post.id.startsWith('pst_')
                                ) {
                                  void toggleCloudPostLike(post.id, delta).catch(() => undefined);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                post.likedByMe
                                  ? 'bg-emerald-50 text-[#047857] border border-emerald-200'
                                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span className="tabular-nums">Suka ({post.likes})</span>
                            </button>

                            {(post.reactions || []).map((reaction) => (
                              <button
                                key={reaction.emoji}
                                type="button"
                                onClick={() => handleToggleReaction(post.id, reaction.emoji)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                  reaction.reacted
                                    ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span>{reaction.emoji}</span>
                                <span className="tabular-nums">{reaction.count}</span>
                              </button>
                            ))}

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenReactionPickerPostId((prev) =>
                                    prev === post.id ? null : post.id
                                  )
                                }
                                aria-label="Tambah reaksi emote"
                                title="Tambah Reaksi Emote"
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                  openReactionPickerPostId === post.id
                                    ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                    : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                                }`}
                              >
                                <SmilePlus className="w-3.5 h-3.5" />
                                <span>Emote</span>
                              </button>

                              {openReactionPickerPostId === post.id && (
                                <div className="absolute left-0 bottom-full mb-2 z-20 flex flex-wrap max-w-[calc(100vw-2rem)] items-center gap-1 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-lg">
                                  {DISCUSSION_EMOJIS.slice(0, 8).map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => handleToggleReaction(post.id, emoji)}
                                      className="w-8 h-8 rounded-xl hover:bg-emerald-50 text-base flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {post.replies.length > 0 && (
                            <div className="space-y-2 pt-1">
                              {post.replies.map((rep) => (
                                <div
                                  key={rep.id}
                                  className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs"
                                >
                                  <p className="font-bold text-slate-800">
                                    {rep.author}{' '}
                                    <span className="font-normal text-slate-500">· {rep.time}</span>
                                  </p>
                                  <p className="text-slate-700 mt-1">{rep.text}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center gap-2 relative">
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenReplyEmojiPostId((prev) =>
                                    prev === post.id ? null : post.id
                                  )
                                }
                                aria-label="Sisipkan emote ke balasan"
                                title="Sisipkan Emote"
                                className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                                  openReplyEmojiPostId === post.id
                                    ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-[#047857] hover:bg-emerald-50'
                                }`}
                              >
                                <Smile className="w-4 h-4" />
                              </button>

                              {openReplyEmojiPostId === post.id && (
                                <div className="absolute left-0 bottom-full mb-2 z-20 w-56 max-w-[calc(100vw-2rem)] p-2 bg-white rounded-2xl border border-slate-200 shadow-lg grid grid-cols-6 gap-1">
                                  {DISCUSSION_EMOJIS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => {
                                        setReplyDrafts((prev) => ({
                                          ...prev,
                                          [post.id]: `${prev[post.id] || ''}${emoji}`,
                                        }));
                                        setOpenReplyEmojiPostId(null);
                                      }}
                                      className="h-8 rounded-xl hover:bg-emerald-50 text-base flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <input
                              type="text"
                              value={replyDrafts[post.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddReply(post.id);
                                }
                              }}
                              placeholder="Tulis balasan singkat..."
                              className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddReply(post.id)}
                              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              Balas
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* TAB 2: FILE & MODUL DENGAN CEKLIS PROGRES */}
              {classroomTab === 'materi' && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">File &amp; Bahan Ajar</h2>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Selesai dipelajari: {completedCount} dari {courseMaterials.length} modul
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {deletedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRecoveryModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Pulihkan ({deletedItems.length})</span>
                        </button>
                      )}
                      {canManageClass && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMaterialId(null);
                              setMaterialTitle('');
                              setMaterialFileName('');
                              setMaterialFileUrl(undefined);
                              setMaterialFileMime(undefined);
                              setMaterialFileSize('1.2 MB');
                              setMaterialDriveUrlInput('');
                              setIsDraggingMaterialFile(false);
                              setUploadMaterialError('');
                              setIsUploadMaterialOpen(true);
                              setDrivePickerTarget('material');
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#047857] text-xs font-semibold cursor-pointer"
                          >
                            <HardDrive className="w-4 h-4" />
                            <span>Ambil dari Drive</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMaterialId(null);
                              setMaterialTitle('');
                              setMaterialFileName('');
                              setMaterialFileUrl(undefined);
                              setMaterialFileMime(undefined);
                              setMaterialFileSize('1.2 MB');
                              setMaterialDriveUrlInput('');
                              setIsDraggingMaterialFile(false);
                              setUploadMaterialError('');
                              setIsUploadMaterialOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Unggah Materi</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {courseMaterials.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">
                        Belum ada file atau bahan ajar pada kelas ini.
                      </p>
                    ) : (
                      courseMaterials.map((mat) => (
                        <div
                          key={mat.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleMaterialComplete(mat.id)}
                              aria-label={`Tandai ${mat.name} selesai`}
                              className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                mat.completed
                                  ? 'bg-[#059669] border-[#059669] text-white'
                                  : 'bg-white border-slate-300 text-transparent hover:border-emerald-400'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <div>
                              <button
                                type="button"
                                onClick={() => handleOpenPdfViewer(mat)}
                                className="text-left text-sm font-semibold text-slate-900 hover:text-[#047857] transition-colors cursor-pointer"
                              >
                                {mat.name}
                              </button>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {mat.type} · {mat.size} · {mat.uploadedBy} ({mat.date})
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 relative" data-material-menu>
                            {canManageClass && confirmDeleteMaterialId === mat.id ? (
                              <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 text-xs">
                                <span className="font-semibold text-rose-700 mr-1">Hapus?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMaterial(mat.id)}
                                  className="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                                >
                                  Ya
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMaterialId(null)}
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
                                    setOpenMaterialMenuId((prev) =>
                                      prev === mat.id ? null : mat.id
                                    )
                                  }
                                  aria-label={`Menu aksi untuk ${mat.name}`}
                                  aria-expanded={openMaterialMenuId === mat.id}
                                  title="Menu Aksi"
                                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                                    openMaterialMenuId === mat.id
                                      ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                  }`}
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>

                                {openMaterialMenuId === mat.id && (
                                  <div className="absolute right-0 top-full mt-1.5 z-30 w-48 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMaterialMenuId(null);
                                        handleOpenPdfViewer(mat);
                                      }}
                                      className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-[#047857] hover:bg-emerald-50 transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-4 h-4 shrink-0" />
                                      <span>
                                        {mat.type === 'PDF'
                                          ? 'Lihat PDF'
                                          : ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG'].includes(mat.type)
                                          ? 'Lihat Gambar'
                                          : ['MP4', 'WEBM', 'MOV'].includes(mat.type)
                                          ? 'Putar Video'
                                          : 'Lihat Dokumen'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMaterialMenuId(null);
                                        handleDownloadMaterial(mat);
                                      }}
                                      className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                    >
                                      <Download className="w-4 h-4 shrink-0 text-slate-500" />
                                      <span>Unduh</span>
                                    </button>

                                    {canManageClass && (
                                      <>
                                        <div className="my-1 border-t border-slate-100" />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMaterialMenuId(null);
                                            handleStartEditMaterial(mat);
                                          }}
                                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                        >
                                          <Pencil className="w-4 h-4 shrink-0 text-slate-500" />
                                          <span>Edit</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMaterialMenuId(null);
                                            setConfirmDeleteMaterialId(mat.id);
                                          }}
                                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                        >
                                          <Trash2 className="w-4 h-4 shrink-0" />
                                          <span>Hapus</span>
                                        </button>
                                      </>
                                    )}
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
              )}

              {/* TAB 3: TUGAS & KUIS */}
              {classroomTab === 'tugas' && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Tugas &amp; Kuis CBT</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pilih kegiatan di bawah untuk mengerjakan atau mengelola penilaian
                      </p>
                    </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {deletedItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setRecoveryModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Pulihkan ({deletedItems.length})</span>
                          </button>
                        )}
                        {canManageClass && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setModalMode('assignment');
                                setIsCreateOpen(true);
                              }}
                              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              + Buat Tugas
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalMode('quiz');
                                setIsCreateOpen(true);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                            >
                              + Buat Kuis AKM
                            </button>
                          </>
                        )}
                      </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {tasks.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-xs font-semibold text-[#047857]">
                              {item.type === 'quiz' ? 'Kuis CBT AKM' : 'Tugas Praktik'} · {item.status}
                            </p>
                            {canManageClass && (
                              confirmDeleteTaskId === item.id ? (
                                <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-0.5 text-[11px]">
                                  <span className="font-semibold text-rose-700">Hapus?</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTask(item.id)}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                                  >
                                    Ya
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTaskId(null)}
                                    className="px-1.5 py-0.5 rounded text-slate-600 hover:bg-white font-semibold cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTaskId(item.id)}
                                  aria-label={`Hapus ${item.title}`}
                                  title="Hapus"
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">{item.title}</h3>
                          <p className="text-xs text-slate-500 mt-1">
                            {item.due} · {item.points}
                          </p>
                          {(item.attachmentName || item.submissionFileName) && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {item.attachmentName && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenPreviewAttachment({
                                      id: `asg-${item.id}`,
                                      name: item.attachmentName!,
                                      fileUrl: item.attachmentUrl,
                                      type: item.attachmentType,
                                      size: item.attachmentSize,
                                      uploadedBy: 'Guru Pengampu',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#047857] hover:bg-emerald-100 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span className="truncate max-w-[180px]">Lihat: {item.attachmentName}</span>
                                </button>
                              )}
                              {item.submissionFileName && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenPreviewAttachment({
                                      id: `sub-${item.id}`,
                                      name: item.submissionFileName!,
                                      fileUrl: item.submissionFileUrl,
                                      type: item.submissionFileType,
                                      size: item.submissionFileSize,
                                      uploadedBy: userInfo.name,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span className="truncate max-w-[180px]">Jawaban: {item.submissionFileName}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (item.type === 'quiz') {
                              setPlayerTitle(item.title);
                              setPlayerCourse(`${activeCourse.class} - ${activeCourse.title}`);
                              setPlayerQuestions(item.questions || akmSampleQuestions);
                              setIsPlayerOpen(true);
                            } else {
                              openAssignmentDetailModal(item);
                            }
                          }}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                            item.type === 'quiz'
                              ? 'bg-[#0F172A] hover:bg-slate-800'
                              : 'bg-[#059669] hover:bg-[#047857]'
                          }`}
                        >
                          {item.type === 'quiz'
                            ? activeRole === 'Guru'
                              ? 'Pratinjau Ujian CBT'
                              : 'Mulai Ujian CBT'
                            : activeRole === 'Guru'
                            ? 'Periksa / Lihat Tugas'
                            : 'Lihat & Kumpulkan Tugas'}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* TAB 4: NILAI */}
              {classroomTab === 'nilai' && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Rekap Nilai {activeCourse.class}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nilai tugas praktik, kuis AKM CBT, dan rata-rata akhir murid
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canManageClass && (
                        <button
                          type="button"
                          onClick={handleRequestSyncGradesToSheets}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#047857] cursor-pointer"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          <span>Sinkron ke Sheets</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        <span>Cetak</span>
                      </button>
                      <button
                        type="button"
                        onClick={exportCSV}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Ekspor CSV</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead className="bg-slate-50 text-slate-700 text-xs font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">NISN</th>
                          <th className="py-3 px-4">Nama Murid</th>
                          <th className="py-3 px-3 text-center">Tugas</th>
                          <th className="py-3 px-3 text-center">Kuis CBT</th>
                          <th className="py-3 px-3 text-center">Praktik</th>
                          <th className="py-3 px-4 text-center">Rata-rata</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {gradeRows.map((row) => (
                          <tr key={row.nisn} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                              {row.nisn}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                            <td className="py-3 px-3 text-center tabular-nums">{row.tugas}</td>
                            <td className="py-3 px-3 text-center tabular-nums">{row.kuis}</td>
                            <td className="py-3 px-3 text-center tabular-nums">{row.praktik}</td>
                            <td className="py-3 px-4 text-center font-bold text-[#047857] tabular-nums">
                              {row.avg.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* TAB 5: CATATAN KELAS (TEAMS CLASS NOTEBOOK) */}
              {classroomTab === 'catatan' && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Catatan Kelas Bersama</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ringkasan materi pertemuan, kisi-kisi, dan catatan kolaboratif kelas
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddingNote((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer self-start"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isAddingNote ? 'Tutup Form' : 'Tambah Catatan'}</span>
                    </button>
                  </div>

                  {isAddingNote && (
                    <form
                      onSubmit={handleAddClassNote}
                      className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={newNoteSection}
                          onChange={(e) => setNewNoteSection(e.target.value)}
                          placeholder="Bagian / Pertemuan (cth: Pertemuan 6)"
                          className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                        />
                        <input
                          type="text"
                          required
                          value={newNoteTitle}
                          onChange={(e) => setNewNoteTitle(e.target.value)}
                          placeholder="Judul catatan kelas..."
                          className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                        />
                      </div>
                      <textarea
                        rows={4}
                        required
                        value={newNoteContent}
                        onChange={(e) => setNewNoteContent(e.target.value)}
                        placeholder="Tulis poin ringkasan materi atau instruksi praktik..."
                        className="w-full p-3 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsAddingNote(false)}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                        >
                          Simpan Catatan
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-3">
                    {courseNotes.map((note) => (
                      <article
                        key={note.id}
                        className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2"
                      >
                        <p className="text-xs font-semibold text-[#047857]">
                          {note.section} · Diperbarui {note.updatedAt}
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900">{note.title}</h3>
                        <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                          {note.content}
                        </p>
                        <p className="text-xs text-slate-500 pt-1">Ditulis oleh {note.author}</p>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>

          {/* Upload / Edit Material Modal */}
          {isUploadMaterialOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form
                onSubmit={handleUploadMaterial}
                noValidate
                className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">
                    {editingMaterialId !== null ? 'Edit Materi Pelajaran' : 'Unggah Materi Pelajaran'}
                  </h3>
                  <button
                    type="button"
                    onClick={resetUploadModalState}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {editingMaterialId !== null ? 'Ganti File Materi (Opsional)' : 'Pilih atau Seret File Materi'}
                  </label>
                  <input
                    ref={materialFileInputRef}
                    id="upload-material-file"
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) processMaterialFile(f);
                      e.target.value = '';
                    }}
                  />
                  <label
                    htmlFor="upload-material-file"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingMaterialFile(true);
                    }}
                    onDragLeave={() => setIsDraggingMaterialFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingMaterialFile(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) processMaterialFile(f);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 px-4 py-5 rounded-2xl border-2 border-dashed text-center cursor-pointer transition-colors ${
                      isDraggingMaterialFile
                        ? 'border-[#059669] bg-emerald-50/80'
                        : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#047857] flex items-center justify-center">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-800">
                      Klik untuk pilih file dari perangkat atau seret ke sini
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Mendukung PDF, Word, PowerPoint, Excel, Gambar, Video, ZIP, dll.
                    </p>
                  </label>

                  {materialFileName && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{materialFileName}</p>
                          <p className="text-[11px] text-[#047857]">
                            {detectMaterialType(materialFileName, materialFileMime)} · {materialFileSize} · Siap disimpan
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMaterialFileName('');
                          setMaterialFileUrl(undefined);
                          setMaterialFileMime(undefined);
                          setMaterialFileSize('1.2 MB');
                        }}
                        aria-label="Hapus file terpilih"
                        className="p-1 text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Atau Hubungkan Google Drive (Untuk File Besar)
                    </label>
                    <button
                      type="button"
                      onClick={() => setDrivePickerTarget('material')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>Pilih / Unggah Google Drive</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <HardDrive className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="url"
                        value={materialDriveUrlInput}
                        onChange={(e) => {
                          setMaterialDriveUrlInput(e.target.value);
                          if (uploadMaterialError) setUploadMaterialError('');
                        }}
                        placeholder="https://drive.google.com/file/d/..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleValidateMaterialDriveLink}
                      disabled={isValidatingDriveUrl}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {isValidatingDriveUrl ? 'Memeriksa...' : 'Validasi Drive'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Materi / Modul
                  </label>
                  <input
                    type="text"
                    value={materialTitle}
                    onChange={(e) => {
                      setMaterialTitle(e.target.value);
                      if (uploadMaterialError) setUploadMaterialError('');
                    }}
                    placeholder="Otomatis terisi dari nama file, atau ketik judul..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>

                {uploadMaterialError && (
                  <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {uploadMaterialError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={resetUploadModalState}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                  >
                    {editingMaterialId !== null ? 'Simpan Perubahan' : 'Simpan Materi'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {renderDocumentViewerModal()}
          {renderAssignmentModal()}
          {renderMeetingModal(`${activeCourse.class} · ${activeCourse.title}`)}

          <AKMQuizPlayerModal
            isOpen={isPlayerOpen}
            onClose={() => setIsPlayerOpen(false)}
            quizTitle={playerTitle}
            courseName={playerCourse}
            durationMinutes={45}
            questions={playerQuestions}
            cloudUser={cloudUser}
            onGradeRecorded={handleGradeRecorded}
          />
          <CreateAssignmentQuizModal
            isOpen={isCreateOpen}
            onClose={() => setIsCreateOpen(false)}
            defaultMode={modalMode}
            currentCourseName={`${activeCourse.class} - ${activeCourse.title}`}
            onSaveAssignment={handleSaveAssignment}
            onSaveQuiz={handleSaveQuiz}
            onTestRunQuiz={(customQuestions, title) => {
              setPlayerTitle(title);
              setPlayerQuestions(customQuestions);
              setIsPlayerOpen(true);
            }}
          />
          {renderWorkspaceModals()}
          <CreateClassModal
            isOpen={isAddClassOpen}
            onClose={() => {
              setIsAddClassOpen(false);
              setEditingCourse(null);
            }}
            activeRole={activeRole}
            onAddClass={handleAddCourseFromClass}
            editingClass={editingCourse}
            onUpdateClass={handleUpdateCourseFromModal}
            existingClasses={[]}
          />
        </div>
      );
    }

    // DAFTAR SEMUA KELAS (WITH MODERN 16:9 COVER ART)
    return (
      <div className="space-y-6">
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Kelas &amp; Mata Pelajaran</h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Pilih kartu kelas untuk membuka diskusi, materi ajar, tugas, dan buku nilai.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {deletedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRecoveryModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] rounded-xl transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Pulihkan ({deletedItems.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrivePickerTarget('profileBrowse')}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] rounded-xl transition-colors cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>Google Drive</span>
              </button>
              <button
                type="button"
                onClick={() => loadDataFromSheets(true)}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkron Sheets'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingCourse(null);
                  setIsAddClassOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#059669] hover:bg-[#047857] text-white rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{activeRole === 'Siswa' ? 'Gabung Kelas' : 'Buat / Gabung Kelas'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Cari mata pelajaran, kelas, atau guru..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
              />
              {courseSearch && (
                <button
                  type="button"
                  onClick={() => setCourseSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto">
              {(['ALL', 'TKJ', 'TKR', 'TITL', 'APHPi'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCourseMajorFilter(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    courseMajorFilter === m
                      ? 'bg-white text-[#047857] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m === 'ALL' ? 'Semua Jurusan' : m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada kelas yang sesuai dengan filter Anda.
            </p>
            <button
              type="button"
              onClick={() => {
                setCourseSearch('');
                setCourseMajorFilter('ALL');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-50 text-[#047857] text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
            >
              Tampilkan Semua Kelas
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCourses.map((course) => (
              <div
                key={course.id}
                className="group relative bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 flex flex-col justify-between transition-all"
              >
                <div className="relative h-36 w-full rounded-t-2xl overflow-hidden bg-slate-100">
                  <CourseCoverImage
                    major={course.major}
                    title={course.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
                  <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between text-xs text-white font-semibold">
                    <span>{course.class}</span>
                    <span className="tabular-nums text-slate-200">{course.students} Murid</span>
                  </div>
                </div>

                {canManageClass && (
                  <div className="absolute top-3 right-3 z-20" data-course-menu>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteCourseId(null);
                        setOpenCourseMenuId((prev) => (prev === course.id ? null : course.id));
                      }}
                      aria-label={`Menu aksi kelas ${course.class} ${course.title}`}
                      aria-expanded={openCourseMenuId === course.id}
                      title="Edit atau Hapus Kelas"
                      className={`p-2 rounded-xl border shadow-xs backdrop-blur-md transition-colors cursor-pointer ${
                        openCourseMenuId === course.id
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-white/90 hover:bg-white border-white/60 text-slate-700'
                      }`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {openCourseMenuId === course.id && (
                      <div className="absolute right-0 top-full mt-1.5 z-30 w-44 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenCourseMenuId(null);
                            setEditingCourse(course);
                            setIsAddClassOpen(true);
                          }}
                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 shrink-0 text-[#059669]" />
                          <span>Edit Kelas</span>
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setOpenCourseMenuId(null);
                            setConfirmDeleteCourseId(course.id);
                          }}
                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>Hapus Kelas</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base mb-1.5 leading-snug">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2 mb-3 leading-relaxed">
                      {course.desc}
                    </p>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
                      <GraduationCap className="w-4 h-4 text-[#059669] shrink-0" />
                      <span>{course.teacher}</span>
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    {confirmDeleteCourseId === course.id ? (
                      <div className="w-full flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5 text-xs">
                        <span className="font-semibold text-rose-700">Hapus kelas ini?</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteCourse(course.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourseId(null)}
                            className="px-2.5 py-1 rounded-lg bg-white text-slate-700 hover:bg-slate-100 font-semibold border border-slate-200 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {course.modules} Modul · {course.progress}%
                        </span>
                        <button
                          type="button"
                          onClick={() => openClassroom(course)}
                          className="px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Buka Kelas</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <CreateClassModal
          isOpen={isAddClassOpen}
          onClose={() => {
            setIsAddClassOpen(false);
            setEditingCourse(null);
          }}
          activeRole={activeRole}
          onAddClass={handleAddCourseFromClass}
          editingClass={editingCourse}
          onUpdateClass={handleUpdateCourseFromModal}
          existingClasses={[]}
        />
        {renderDocumentViewerModal()}
        {renderWorkspaceModals()}
      </div>
    );
  }

  // =========================================================================
  // 3. NILAI
  // =========================================================================
  if (currentTab === 'grades') {
    const filteredGrades = gradeRows.filter((row) => {
      const q = gradeSearch.trim().toLowerCase();
      return (
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.nisn.includes(q) ||
        row.course.toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Buku Nilai &amp; Hasil Evaluasi</h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Rekap nilai tugas praktik dan asesmen CBT · T.P. 2026/2027
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManageClass && (
                <button
                  type="button"
                  onClick={handleRequestSyncGradesToSheets}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Sinkron ke Sheets</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => loadDataFromSheets(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
              <button
                type="button"
                onClick={exportCSV}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ekspor CSV</span>
              </button>
            </div>
          </div>

          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={gradeSearch}
              onChange={(e) => setGradeSearch(e.target.value)}
              placeholder="Cari nama murid atau NISN..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-slate-50 text-slate-700 text-xs font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">NISN</th>
                  <th className="py-3 px-4">Nama Murid</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-3 text-center">Tugas</th>
                  <th className="py-3 px-3 text-center">Kuis CBT</th>
                  <th className="py-3 px-3 text-center">Praktik</th>
                  <th className="py-3 px-4 text-center">Rata-rata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGrades.map((row) => (
                  <tr key={row.nisn} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {row.nisn}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs sm:text-sm">{row.course}</td>
                    <td className="py-3 px-3 text-center tabular-nums">{row.tugas}</td>
                    <td className="py-3 px-3 text-center tabular-nums">{row.kuis}</td>
                    <td className="py-3 px-3 text-center tabular-nums">{row.praktik}</td>
                    <td className="py-3 px-4 text-center font-bold text-[#047857] tabular-nums">
                      {row.avg.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {renderWorkspaceModals()}
      </div>
    );
  }

  // =========================================================================
  // 4. PROFIL
  // =========================================================================
  if (currentTab === 'profile') {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#059669] flex items-center justify-center text-white text-xl font-extrabold shrink-0">
                {userInfo.initials}
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">{userInfo.name}</h1>
                <p className="text-sm text-slate-600">{userInfo.subtitle}</p>
                <p className="text-xs font-semibold text-[#047857] mt-1">
                  Peran Aktif: {activeRole === 'Siswa' ? 'Murid' : activeRole} · Akun Terverifikasi
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div>
              <span className="text-slate-500 text-xs block">Nomor Induk</span>
              <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{userInfo.idLabel}</p>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Email Resmi</span>
              <p className="font-semibold text-slate-900 mt-0.5">{userInfo.email}</p>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Sekolah</span>
              <p className="font-semibold text-slate-900 mt-0.5">SMKN 1 Sidayu, Gresik</p>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Tahun Pelajaran</span>
              <p className="font-semibold text-slate-900 mt-0.5">2026/2027 · Semester Ganjil</p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 text-[#059669] flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Integrasi Google Drive &amp; Workspace
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {hasWorkspaceSessionToken()
                      ? 'Sesi Google Drive aktif. Anda dapat menjelajah atau mengunggah file ke folder LMS SMKN 1 Sidayu.'
                      : 'Hubungkan Google Drive untuk menyimpan materi, lampiran tugas, dan jurnal PKL langsung ke cloud sekolah.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDrivePickerTarget('profileBrowse')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>Buka Google Drive</span>
                </button>
                {onOpenSheetsModal &&
                  (canManageClass || activeRole === 'Kepala Sekolah') && (
                    <button
                      type="button"
                      onClick={onOpenSheetsModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-[#047857] text-xs font-semibold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Drive &amp; Sheets</span>
                    </button>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <KeyRound className="w-4 h-4 text-[#059669]" />
                  Untuk mengganti kata sandi, buka menu akun di pojok kanan atas.
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <HelpCircle className="w-4 h-4 text-[#059669]" />
                  Bantuan teknis: admin@smkn1sidayu.sch.id
                </span>
              </div>
              {effectiveProfile?.role === 'Admin' && onOpenAdminUsersModal && (
                <button
                  type="button"
                  onClick={onOpenAdminUsersModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Kelola User, Sandi &amp; Role</span>
                </button>
              )}
            </div>
          </div>
        </div>
        {renderDocumentViewerModal()}
        {renderWorkspaceModals()}
      </div>
    );
  }

  // =========================================================================
  // 5. TUGAS & KUIS CBT
  // =========================================================================
  const visibleTasks = tasks.filter(
    (t) => taskTypeFilter === 'ALL' || t.type === taskTypeFilter
  );

  return (
    <div className="space-y-6">
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Tugas Praktik &amp; Ujian AKM CBT</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Kerjakan ujian berbasis komputer (5 model soal AKM) atau kumpulkan tugas praktik Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {deletedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[#047857] font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Pulihkan ({deletedItems.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPlayerTitle('Asesmen Kompetensi Kejuruan (AKM) CBT - Standar ANBK');
                setPlayerCourse('X TKJ 1 - Pemrograman Web & Mobile');
                setPlayerQuestions(akmSampleQuestions);
                setIsPlayerOpen(true);
              }}
              className="px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
            >
              Simulasi Ujian AKM CBT
            </button>

            {canManageClass && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setModalMode('assignment');
                    setIsCreateOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Tugas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalMode('quiz');
                    setIsCreateOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Kuis AKM</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit">
          {[
            { id: 'ALL', label: 'Semua' },
            { id: 'quiz', label: 'Kuis CBT AKM' },
            { id: 'assignment', label: 'Tugas Praktik' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTaskTypeFilter(f.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                taskTypeFilter === f.id
                  ? 'bg-white text-[#047857] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleTasks.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-emerald-300 transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2 gap-2">
                <span className="font-semibold text-[#047857]">
                  {item.type === 'quiz' ? 'Kuis CBT AKM' : 'Tugas Praktik'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-medium text-slate-600">{item.status}</span>
                  {canManageClass && (
                    confirmDeleteTaskId === item.id ? (
                      <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-0.5 text-[11px]">
                        <span className="font-semibold text-rose-700">Hapus?</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(item.id)}
                          className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                        >
                          Ya
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTaskId(null)}
                          className="px-1.5 py-0.5 rounded text-slate-600 hover:bg-white font-semibold cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTaskId(item.id)}
                        aria-label={`Hapus ${item.title}`}
                        title="Hapus"
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
              <h3 className="font-bold text-base text-slate-900 mb-1 leading-snug">{item.title}</h3>
              <p className="text-xs text-slate-500 mb-3">{item.course}</p>
              <div className="flex items-center gap-1.5 text-xs text-slate-600 mb-3">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  Batas: <strong>{item.due}</strong> · {item.points}
                </span>
              </div>
              {(item.attachmentName || item.submissionFileName) && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {item.attachmentName && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenPreviewAttachment({
                          id: `asg-${item.id}`,
                          name: item.attachmentName!,
                          fileUrl: item.attachmentUrl,
                          type: item.attachmentType,
                          size: item.attachmentSize,
                          uploadedBy: 'Guru Pengampu',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#047857] hover:bg-emerald-100 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span className="truncate max-w-[180px]">Lihat: {item.attachmentName}</span>
                    </button>
                  )}
                  {item.submissionFileName && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenPreviewAttachment({
                          id: `sub-${item.id}`,
                          name: item.submissionFileName!,
                          fileUrl: item.submissionFileUrl,
                          type: item.submissionFileType,
                          size: item.submissionFileSize,
                          uploadedBy: userInfo.name,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span className="truncate max-w-[180px]">Jawaban: {item.submissionFileName}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">SMKN 1 Sidayu</span>
              <button
                type="button"
                onClick={() => {
                  if (item.type === 'quiz') {
                    setPlayerTitle(item.title);
                    setPlayerCourse(item.course);
                    setPlayerQuestions(item.questions || akmSampleQuestions);
                    setIsPlayerOpen(true);
                  } else {
                    openAssignmentDetailModal(item);
                  }
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-xl text-white transition-colors cursor-pointer ${
                  item.type === 'quiz'
                    ? 'bg-[#0F172A] hover:bg-slate-800'
                    : 'bg-[#059669] hover:bg-[#047857]'
                }`}
              >
                {item.type === 'quiz'
                  ? activeRole === 'Guru'
                    ? 'Simulasi Soal'
                    : 'Mulai Ujian CBT'
                  : activeRole === 'Guru'
                  ? 'Periksa / Lihat Tugas'
                  : 'Lihat & Kumpulkan Tugas'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {renderAssignmentModal()}
      {renderDocumentViewerModal()}
      {renderWorkspaceModals()}

      <AKMQuizPlayerModal
        isOpen={isPlayerOpen}
        onClose={() => setIsPlayerOpen(false)}
        quizTitle={playerTitle}
        courseName={playerCourse}
        durationMinutes={45}
        questions={playerQuestions}
        cloudUser={cloudUser}
        onGradeRecorded={handleGradeRecorded}
      />

      <CreateAssignmentQuizModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        defaultMode={modalMode}
        currentCourseName="X TKJ 1 - Pemrograman Web & Mobile"
        onSaveAssignment={handleSaveAssignment}
        onSaveQuiz={handleSaveQuiz}
        onTestRunQuiz={(customQuestions, title) => {
          setPlayerTitle(title);
          setPlayerQuestions(customQuestions);
          setIsPlayerOpen(true);
        }}
      />
    </div>
  );
};
