import coverAphpi from './images/cover_aphpi_aquaculture_1797216712542.jpg';
import coverTitl from './images/cover_titl_electrical_1797216712369.jpg';
import coverTkj from './images/cover_tkj_network_1797216709457.jpg';
import coverTkr from './images/cover_tkr_automotive_1797216710823.jpg';
import diagramTopologiJaringan from './images/diagram_topologi_jaringan_1797215799299.jpg';

export {
  coverAphpi,
  coverTitl,
  coverTkj,
  coverTkr,
  diagramTopologiJaringan,
};

const BUNDLED_ASSET_MAP: Record<string, string> = {
  'diagram_topologi_jaringan_1797215799299.jpg': diagramTopologiJaringan,
  'cover_tkj_network_1797216709457.jpg': coverTkj,
  'cover_tkr_automotive_1797216710823.jpg': coverTkr,
  'cover_titl_electrical_1797216712369.jpg': coverTitl,
  'cover_aphpi_aquaculture_1797216712542.jpg': coverAphpi,
};

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'drive.google.com' &&
      host !== 'docs.google.com' &&
      host !== 'lh3.googleusercontent.com'
    ) {
      return null;
    }
    const pathMatch =
      parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (pathMatch?.[1]) return pathMatch[1];

    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

export function resolveSchoolImageUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  // Map legacy raw /src/assets/images/* paths (which 404 in production Vite builds)
  for (const [filename, bundledUrl] of Object.entries(BUNDLED_ASSET_MAP)) {
    if (trimmed === filename || trimmed.endsWith(`/${filename}`)) {
      return bundledUrl;
    }
  }

  // Allow safe inline raster image data URIs and local object URLs
  if (/^data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('blob:')) {
    return trimmed;
  }

  // Convert Google Drive sharing links to direct image endpoints
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
  }

  // Safe HTTP(S) or root-relative assets
  if (/^https?:\/\/[^\s]+$/i.test(trimmed) || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }

  return undefined;
}

export function getImageFallbackCandidates(rawUrl?: string | null): string[] {
  const primary = resolveSchoolImageUrl(rawUrl);
  if (!primary) return [];

  const candidates = [primary];
  if (rawUrl) {
    const driveId = extractGoogleDriveFileId(rawUrl);
    if (driveId) {
      const altUrls = [
        `https://lh3.googleusercontent.com/d/${driveId}`,
        `https://drive.google.com/uc?export=view&id=${driveId}`,
      ];
      for (const alt of altUrls) {
        if (!candidates.includes(alt)) candidates.push(alt);
      }
    }
  }
  return candidates;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1400,
  quality = 0.85
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });

  // Skip canvas re-encoding for already compact files or animated GIFs
  if (file.size <= 350 * 1024 || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = Math.min(maxDimension / width, maxDimension / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      const compressed = canvas.toDataURL(outputMime, quality);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
