import {
  auth,
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
} from '../firebase';
import {
  getSchoolWorkspaceConfig,
  saveSchoolWorkspaceConfig,
} from './firestoreLms';

const LOCAL_SHEETS_CONFIG_KEY = 'smkn1sidayu_sheets_workspace_meta';

export interface ActiveSpreadsheetMeta {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  driveFolderId?: string;
  driveFolderName?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  sizeLabel: string;
  fileType: string;
  modifiedTime?: string;
  webViewLink: string;
  previewUrl: string;
}

export interface SpreadsheetMetadataResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: Array<{ sheetId: number; title: string; index: number }>;
}

export function getSavedSpreadsheetMeta(): ActiveSpreadsheetMeta | null {
  try {
    const raw = localStorage.getItem(LOCAL_SHEETS_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSpreadsheetMeta;
    if (parsed && parsed.spreadsheetId) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveLocalSpreadsheetMeta(meta: ActiveSpreadsheetMeta | null): void {
  try {
    if (!meta) {
      localStorage.removeItem(LOCAL_SHEETS_CONFIG_KEY);
    } else {
      localStorage.setItem(LOCAL_SHEETS_CONFIG_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota issues
  }
}

export async function loadActiveSpreadsheetMeta(
  forceCloud = false
): Promise<ActiveSpreadsheetMeta | null> {
  const local = getSavedSpreadsheetMeta();
  if (auth.currentUser) {
    try {
      const cloud = await getSchoolWorkspaceConfig(forceCloud);
      if (cloud?.spreadsheetId && cloud.spreadsheetUrl) {
        const merged: ActiveSpreadsheetMeta = {
          spreadsheetId: cloud.spreadsheetId,
          spreadsheetTitle: cloud.spreadsheetTitle || 'Database LMS SMKN 1 Sidayu',
          spreadsheetUrl: cloud.spreadsheetUrl,
          driveFolderId: cloud.driveFolderId,
          driveFolderName: cloud.driveFolderName,
        };
        saveLocalSpreadsheetMeta(merged);
        return merged;
      }
    } catch {
      // Fallback to local
    }
  }
  return local;
}

export async function persistActiveSpreadsheetMeta(
  meta: ActiveSpreadsheetMeta,
  updatedBy: string
): Promise<void> {
  saveLocalSpreadsheetMeta(meta);
  if (auth.currentUser) {
    try {
      await saveSchoolWorkspaceConfig({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.spreadsheetTitle,
        spreadsheetUrl: meta.spreadsheetUrl,
        driveFolderId: meta.driveFolderId,
        driveFolderName: meta.driveFolderName,
        updatedBy,
      });
    } catch {
      // Non-blocking if caller is a student or offline
    }
  }
}

export function hasWorkspaceSessionToken(): boolean {
  return Boolean(getWorkspaceAccessToken());
}

export async function ensureWorkspaceAccessToken(): Promise<string> {
  const existing = getWorkspaceAccessToken();
  if (existing) return existing;

  const { accessToken } = await signInWithGoogleWorkspace();
  if (!accessToken) {
    throw new Error(
      'Izin Google Drive & Google Sheets belum diberikan. Centang izin akses saat popup login Google muncul.'
    );
  }
  return accessToken;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,160})/);
  if (match?.[1]) return match[1];
  if (/^[a-zA-Z0-9_-]{20,160}$/.test(trimmed)) return trimmed;
  return null;
}

function formatBytesLabel(bytes?: string | number): string {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return 'Google Drive';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

function mapDriveMimeToFileType(mimeType: string, name: string): string {
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'SHEETS';
  if (mimeType === 'application/vnd.google-apps.document') return 'DOCS';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'SLIDES';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'GAMBAR';
  if (mimeType.startsWith('video/')) return 'VIDEO';
  const ext = name.split('.').pop()?.trim().toUpperCase();
  return ext && ext.length <= 8 ? ext : 'DRIVE';
}

function buildDrivePreviewUrl(id: string, mimeType: string, webViewLink?: string): string {
  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    return `https://docs.google.com/spreadsheets/d/${id}/preview`;
  }
  if (mimeType === 'application/vnd.google-apps.document') {
    return `https://docs.google.com/document/d/${id}/preview`;
  }
  if (mimeType === 'application/vnd.google-apps.presentation') {
    return `https://docs.google.com/presentation/d/${id}/preview`;
  }
  if (id) {
    return `https://drive.google.com/file/d/${id}/preview`;
  }
  return webViewLink || `https://drive.google.com/file/d/${id}/view`;
}

async function parseGoogleApiError(res: Response, fallback: string): Promise<Error> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    if (res.status === 401) {
      return new Error('Sesi token Google Workspace berakhir. Klik "Hubungkan Google" untuk menyegarkan akses.');
    }
    if (res.status === 403) {
      return new Error(
        body?.error?.message ||
          'Akses Google Drive / Sheets ditolak. Pastikan Anda menyetujui izin saat masuk Google.'
      );
    }
    return new Error(body?.error?.message || fallback);
  } catch {
    return new Error(fallback);
  }
}

// ===========================================================================
// GOOGLE DRIVE v3 API
// ===========================================================================
export async function listDriveFiles(options?: {
  searchQuery?: string;
  filter?: 'all' | 'spreadsheets' | 'documents' | 'media';
  pageSize?: number;
}): Promise<DriveFileItem[]> {
  const token = await ensureWorkspaceAccessToken();
  const qParts: string[] = [
    'trashed = false',
    "mimeType != 'application/vnd.google-apps.folder'",
  ];

  if (options?.filter === 'spreadsheets') {
    qParts.push("mimeType = 'application/vnd.google-apps.spreadsheet'");
  } else if (options?.filter === 'documents') {
    qParts.push(
      "(mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.presentation' or mimeType contains 'officedocument')"
    );
  } else if (options?.filter === 'media') {
    qParts.push("(mimeType contains 'image/' or mimeType contains 'video/')");
  }

  const cleanedSearch = (options?.searchQuery || '').trim().replace(/['\\]/g, '');
  if (cleanedSearch) {
    qParts.push(`name contains '${cleanedSearch}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: String(options?.pageSize ?? 25),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw await parseGoogleApiError(res, 'Gagal mengambil daftar file Google Drive.');
  }

  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      modifiedTime?: string;
      webViewLink?: string;
    }>;
  };

  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    sizeBytes: f.size ? Number(f.size) : undefined,
    sizeLabel: formatBytesLabel(f.size),
    fileType: mapDriveMimeToFileType(f.mimeType, f.name),
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
    previewUrl: buildDrivePreviewUrl(f.id, f.mimeType, f.webViewLink),
  }));
}

export async function findOrCreateLmsDriveFolder(
  folderName = 'LMS SMKN 1 Sidayu'
): Promise<{ id: string; name: string }> {
  const token = await ensureWorkspaceAccessToken();
  const safeName = folderName.replace(/['\\]/g, '');
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false`;
  const searchParams = new URLSearchParams({
    q,
    pageSize: '1',
    fields: 'files(id,name)',
  });

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?${searchParams.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as {
      files?: Array<{ id: string; name: string }>;
    };
    if (searchData.files && searchData.files[0]) {
      return searchData.files[0];
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw await parseGoogleApiError(createRes, 'Gagal membuat folder LMS di Google Drive.');
  }
  return (await createRes.json()) as { id: string; name: string };
}

export async function uploadFileToDrive(
  file: File,
  folderName = 'LMS SMKN 1 Sidayu'
): Promise<DriveFileItem> {
  const token = await ensureWorkspaceAccessToken();
  const folder = await findOrCreateLmsDriveFolder(folderName);

  const metadata = {
    name: file.name,
    parents: [folder.id],
    description: 'Diunggah melalui LMS SMKN 1 Sidayu Gresik',
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' })
  );
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
    }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, `Gagal mengunggah "${file.name}" ke Google Drive.`);
  }

  const uploaded = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
    modifiedTime?: string;
    webViewLink?: string;
  };

  return {
    id: uploaded.id,
    name: uploaded.name,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.size ? Number(uploaded.size) : file.size,
    sizeLabel: formatBytesLabel(uploaded.size || file.size),
    fileType: mapDriveMimeToFileType(uploaded.mimeType, uploaded.name),
    modifiedTime: uploaded.modifiedTime,
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    previewUrl: buildDrivePreviewUrl(uploaded.id, uploaded.mimeType, uploaded.webViewLink),
  };
}

// ===========================================================================
// GOOGLE SHEETS v4 API (Always inspects metadata first - never assumes Sheet1)
// ===========================================================================
export const LMS_SHEET_DEFINITIONS = [
  {
    title: 'Daftar_Kelas',
    headers: ['ID_Kelas', 'Nama_Kelas', 'Mata_Pelajaran', 'Jurusan', 'Guru_Pengampu', 'Jumlah_Siswa', 'Kode_Gabung'],
  },
  {
    title: 'Nilai_Kuis_AKM',
    headers: ['Timestamp', 'NISN', 'Nama_Siswa', 'Mata_Pelajaran', 'Tugas', 'Kuis_CBT', 'Praktik', 'Rata_Rata', 'Status'],
  },
  {
    title: 'Jurnal_PKL',
    headers: ['Tanggal', 'NISN', 'Nama_Siswa', 'Kelas', 'DU_DI', 'Divisi', 'Kehadiran', 'Uraian_Kegiatan', 'Status'],
  },
  {
    title: 'Data_Siswa',
    headers: ['UID', 'Nama_Lengkap', 'Peran', 'Kelas', 'Jurusan'],
  },
] as const;

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string
): Promise<SpreadsheetMetadataResult> {
  const token = await ensureWorkspaceAccessToken();
  const params = new URLSearchParams({
    fields: 'spreadsheetId,spreadsheetUrl,properties(title),sheets(properties(sheetId,title,index))',
  });

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, 'Gagal membaca metadata Google Spreadsheet.');
  }

  const data = (await res.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: { sheetId?: number; title?: string; index?: number };
    }>;
  };

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || 'Google Spreadsheet LMS',
    sheets: (data.sheets || [])
      .filter((s) => s.properties?.title)
      .map((s, idx) => ({
        sheetId: Number(s.properties?.sheetId ?? idx),
        title: String(s.properties?.title),
        index: Number(s.properties?.index ?? idx),
      })),
  };
}

export async function createLmsSpreadsheet(
  title = 'Database LMS SMKN 1 Sidayu Gresik'
): Promise<ActiveSpreadsheetMeta & { sheetNames: string[] }> {
  const token = await ensureWorkspaceAccessToken();

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
        locale: 'id_ID',
      },
      sheets: LMS_SHEET_DEFINITIONS.map((def, idx) => ({
        properties: {
          title: def.title,
          index: idx,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  if (!createRes.ok) {
    throw await parseGoogleApiError(createRes, 'Gagal membuat Google Spreadsheet LMS baru.');
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };

  // Populate headers for every created tab
  const valueData = LMS_SHEET_DEFINITIONS.map((def) => ({
    range: `${quoteSheetName(def.title)}!A1`,
    values: [Array.from(def.headers)],
  }));

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: valueData,
      }),
    }
  );

  // Format header rows cleanly in SMKN 1 Sidayu emerald green (#059669)
  const formatRequests = (created.sheets || [])
    .filter((s) => typeof s.properties?.sheetId === 'number')
    .map((s) => ({
      repeatCell: {
        range: {
          sheetId: s.properties!.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.02, green: 0.588, blue: 0.412 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

  if (formatRequests.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: formatRequests }),
      }
    ).catch(() => undefined);
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheetNames: LMS_SHEET_DEFINITIONS.map((d) => d.title),
  };
}

async function ensureSheetTab(
  spreadsheetId: string,
  targetTabTitle: string,
  headers: string[]
): Promise<string> {
  const token = await ensureWorkspaceAccessToken();
  const meta = await getSpreadsheetMetadata(spreadsheetId);
  const existing = meta.sheets.find(
    (s) => s.title.toLowerCase() === targetTabTitle.toLowerCase()
  );

  const actualTitle = existing ? existing.title : targetTabTitle;

  if (!existing) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: targetTabTitle,
                  gridProperties: { frozenRowCount: 1 },
                },
              },
            },
          ],
        }),
      }
    );
    if (!addRes.ok) {
      throw await parseGoogleApiError(addRes, `Gagal membuat tab "${targetTabTitle}" di Spreadsheet.`);
    }
  }

  // Ensure header row exists if row 1 is empty
  const checkRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `${quoteSheetName(actualTitle)}!1:1`
    )}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (checkRes.ok) {
    const checkData = (await checkRes.json()) as { values?: string[][] };
    if (!checkData.values || checkData.values.length === 0 || checkData.values[0].length === 0) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
          `${quoteSheetName(actualTitle)}!A1`
        )}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [headers] }),
        }
      );
    }
  }

  return actualTitle;
}

export async function readSheetRecords(
  spreadsheetId: string,
  preferredTabNames: string[]
): Promise<{ sheetTitle: string; rows: Record<string, string>[] }> {
  const token = await ensureWorkspaceAccessToken();
  const meta = await getSpreadsheetMetadata(spreadsheetId);
  if (meta.sheets.length === 0) {
    return { sheetTitle: '', rows: [] };
  }

  const matched =
    meta.sheets.find((s) =>
      preferredTabNames.some((pref) => s.title.toLowerCase() === pref.toLowerCase())
    ) || meta.sheets[0];

  const range = `${quoteSheetName(matched.title)}!A1:Z500`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, `Gagal membaca data dari tab "${matched.title}".`);
  }

  const data = (await res.json()) as { values?: string[][] };
  const rawValues = data.values || [];
  if (rawValues.length <= 1) {
    return { sheetTitle: matched.title, rows: [] };
  }

  const headers = rawValues[0].map((h) => String(h || '').trim());
  const rows = rawValues.slice(1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        record[header] = row[idx] !== undefined ? String(row[idx]) : '';
      }
    });
    return record;
  });

  return { sheetTitle: matched.title, rows };
}

export async function appendSheetRows(
  spreadsheetId: string,
  tabName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<void> {
  if (rows.length === 0) return;
  const token = await ensureWorkspaceAccessToken();
  const actualTitle = await ensureSheetTab(spreadsheetId, tabName, headers);

  const range = `${quoteSheetName(actualTitle)}!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: rows,
      }),
    }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, `Gagal menambahkan baris ke tab "${actualTitle}".`);
  }
}

export async function syncSheetTabRows(
  spreadsheetId: string,
  tabName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<void> {
  const token = await ensureWorkspaceAccessToken();
  const actualTitle = await ensureSheetTab(spreadsheetId, tabName, headers);

  const clearRange = `${quoteSheetName(actualTitle)}!A1:Z1000`;
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(clearRange)}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const writeRange = `${quoteSheetName(actualTitle)}!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [headers, ...rows],
      }),
    }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, `Gagal menyinkronkan data ke tab "${actualTitle}".`);
  }
}
