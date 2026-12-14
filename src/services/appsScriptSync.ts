/**
 * Layanan Sinkronisasi Data Real-Time Google Apps Script & Google Sheets
 * LMS SMKN 1 SIDAYU GRESIK
 */

import { ClassItem } from '../components/CreateClassModal';

const APPS_SCRIPT_STORAGE_KEY = 'smkn1sidayu_apps_script_url';

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(?:\?.*)?$/i.test(
    trimmed
  );
}

export function getAppsScriptUrl(): string {
  const saved = localStorage.getItem(APPS_SCRIPT_STORAGE_KEY)?.trim() || '';
  return isValidAppsScriptUrl(saved) ? saved : '';
}

export function setAppsScriptUrl(url: string): void {
  const trimmed = url.trim();
  if (!trimmed) {
    localStorage.removeItem(APPS_SCRIPT_STORAGE_KEY);
    return;
  }
  if (!isValidAppsScriptUrl(trimmed)) {
    throw new Error(
      'URL Apps Script wajib menggunakan HTTPS resmi https://script.google.com/macros/s/.../exec'
    );
  }
  localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, trimmed);
}

export function isSheetsConnected(): boolean {
  return Boolean(getAppsScriptUrl());
}

/**
 * Mengambil daftar kelas langsung dari Google Sheets (tab Daftar_Kelas)
 */
export async function fetchClassesFromSheets(): Promise<ClassItem[] | null> {
  const url = getAppsScriptUrl();
  if (!url) return null;

  try {
    const targetUrl = url.includes('?') 
      ? `${url}&action=get_classes` 
      : `${url}?action=get_classes`;

    const res = await fetch(targetUrl, {
      method: 'GET',
      mode: 'cors',
    });

    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    const result = await res.json();

    if (result.status === 'success' && Array.isArray(result.data)) {
      if (result.data.length === 0) return null;

      return result.data.map((row: any, idx: number) => {
        const name = row.Nama_Kelas || `Kelas Kejuruan ${idx + 1}`;
        const major = row.Jurusan || '';
        const initials = name
          .split(' ')
          .slice(0, 2)
          .map((w: string) => w[0])
          .join('')
          .toUpperCase() || 'SMK';

        let color = 'bg-[#4F46E5]';
        if (major.includes('TKR')) color = 'bg-[#F59E0B]';
        else if (major.includes('TITL')) color = 'bg-[#0EA5E9]';
        else if (major.includes('APHP')) color = 'bg-[#10B981]';
        else if (major.includes('TKJ')) color = 'bg-[#4F46E5]';

        return {
          id: row.ID_Kelas ? `cls-${row.ID_Kelas}` : `cls-${idx + 1}`,
          name: name,
          teacher: row.Guru_Pengampu || 'Bapak/Ibu Guru SMKN 1 Sidayu',
          members: Number(row.Jumlah_Siswa) || 36,
          color: color,
          initials: initials,
          code: row.Kode_Gabung || `SMK-${Math.floor(1000 + Math.random() * 9000)}`,
          department: major,
          channels: [
            { id: 'general', name: 'Umum (General)', unread: false },
            { id: 'materi', name: 'Modul & Materi Ajar', unread: idx === 0 },
            { id: 'tugas', name: 'Tugas Praktik & Proyek', unread: false },
            { id: 'tanya-jawab', name: 'Tanya Jawab & Bantuan', unread: false },
          ],
        };
      });
    }
  } catch (err) {
    console.warn('Gagal mengambil data kelas dari Google Sheets:', err);
  }
  return null;
}

/**
 * Mengambil rekap nilai kuis siswa langsung dari Google Sheets (tab Nilai_Kuis_AKM)
 */
export async function fetchGradesFromSheets(): Promise<any[] | null> {
  const url = getAppsScriptUrl();
  if (!url) return null;

  try {
    const targetUrl = url.includes('?') 
      ? `${url}&action=get_grades` 
      : `${url}?action=get_grades`;

    const res = await fetch(targetUrl, {
      method: 'GET',
      mode: 'cors',
    });

    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    const result = await res.json();

    if (result.status === 'success' && Array.isArray(result.data)) {
      return result.data;
    }
  } catch (err) {
    console.warn('Gagal mengambil data nilai dari Google Sheets:', err);
  }
  return null;
}

/**
 * Mengambil daftar pengguna & role langsung dari Google Sheets (tab Data_Pengguna_Role)
 */
export async function fetchUsersFromSheets(): Promise<any[] | null> {
  const url = getAppsScriptUrl();
  if (!url) return null;

  try {
    const targetUrl = url.includes('?') 
      ? `${url}&action=get_users` 
      : `${url}?action=get_users`;

    const res = await fetch(targetUrl, {
      method: 'GET',
      mode: 'cors',
    });

    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    const result = await res.json();

    if (result.status === 'success' && Array.isArray(result.data)) {
      return result.data;
    }
  } catch (err) {
    console.warn('Gagal mengambil data pengguna dari Google Sheets:', err);
  }
  return null;
}

/**
 * Mengirim data kelas baru ke Google Sheets
 */
export async function postClassToSheets(classData: {
  id: string;
  name: string;
  major: string;
  teacher: string;
  members: number;
  code?: string;
}): Promise<boolean> {
  const url = getAppsScriptUrl();
  if (!url) return false;

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'create_class',
        id: classData.id,
        className: classData.name,
        major: classData.major,
        teacherName: classData.teacher,
        studentCount: classData.members,
        code: classData.code,
      }),
    });
    return true;
  } catch (err) {
    console.warn('Gagal menyimpan kelas ke Google Sheets:', err);
    return false;
  }
}

/**
 * Mengirim nilai kuis AKM siswa ke Google Sheets
 */
export async function postQuizScoreToSheets(scoreData: {
  nisn: string;
  studentName: string;
  className: string;
  major: string;
  quizTitle: string;
  scoreEarned: number;
  totalPossible: number;
  finalScore: number;
  passingGrade?: number;
}): Promise<boolean> {
  const url = getAppsScriptUrl();
  if (!url) return false;

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'submit_quiz_score',
        nisn: scoreData.nisn,
        studentName: scoreData.studentName,
        className: scoreData.className,
        major: scoreData.major,
        quizTitle: scoreData.quizTitle,
        scoreEarned: scoreData.scoreEarned,
        totalPossible: scoreData.totalPossible,
        finalScore: scoreData.finalScore,
        passingGrade: scoreData.passingGrade || 75,
      }),
    });
    return true;
  } catch (err) {
    console.warn('Gagal menyimpan nilai ke Google Sheets:', err);
    return false;
  }
}
