import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import {
  Check,
  Download,
  FileText,
  ZoomIn,
  ZoomOut,
  X,
  Loader2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function isExternalDriveUrl(url?: string): boolean {
  if (!url) return false;
  return /^https:\/\/(drive|docs|sheets|slides)\.google\.com\//i.test(url.trim());
}

function toDriveEmbedUrl(url: string): string {
  const match = url.match(
    /\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d|d)\/([a-zA-Z0-9_\-]{10,120})/
  );
  if (match?.[1]) {
    if (url.includes('/spreadsheets/')) {
      return `https://docs.google.com/spreadsheets/d/${match[1]}/preview`;
    }
    if (url.includes('/presentation/')) {
      return `https://docs.google.com/presentation/d/${match[1]}/preview`;
    }
    if (url.includes('/document/')) {
      return `https://docs.google.com/document/d/${match[1]}/preview`;
    }
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  const idParam = url.match(/[?&]id=([a-zA-Z0-9_\-]{10,120})/);
  if (idParam?.[1]) {
    return `https://drive.google.com/file/d/${idParam[1]}/preview`;
  }
  return url;
}

export interface PreviewFallbackPage {
  heading: string;
  subtitle: string;
  paragraphs: string[];
  highlights: string[];
}

export interface PreviewDocumentItem {
  id: number | string;
  name: string;
  type: string;
  size?: string;
  uploadedBy?: string;
  date?: string;
  completed?: boolean;
  fileUrl?: string;
  fileMime?: string;
  courseLabel?: string;
  fallbackPages?: PreviewFallbackPage[];
}

interface DocumentViewerModalProps {
  documentItem: PreviewDocumentItem | null;
  onClose: () => void;
  onDownload: (item: PreviewDocumentItem) => void;
  onToggleComplete?: (id: number | string) => void;
}

const IMAGE_TYPES = ['PNG', 'JPG', 'JPEG', 'GIF', 'WEBP', 'SVG', 'BMP'];
const VIDEO_TYPES = ['MP4', 'WEBM', 'MOV', 'OGG'];
const AUDIO_TYPES = ['MP3', 'WAV', 'M4A', 'AAC'];
const TEXT_TYPES = ['TXT', 'CSV', 'MD', 'JSON', 'HTML', 'CSS', 'JS', 'TS', 'TSX', 'JSX', 'PY', 'SQL', 'XML', 'LOG'];

const renderSafeDomNode = (node: ChildNode, key: string): React.ReactNode => {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    renderSafeDomNode(child, `${key}-${idx}`)
  );

  switch (tag) {
    case 'h1':
      return <h1 key={key} className="text-xl font-extrabold text-slate-900 mt-4 mb-2">{children}</h1>;
    case 'h2':
      return <h2 key={key} className="text-lg font-bold text-slate-900 mt-4 mb-2">{children}</h2>;
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return <h3 key={key} className="text-base font-bold text-slate-900 mt-3 mb-1.5">{children}</h3>;
    case 'p':
      return <p key={key} className="text-sm text-slate-700 leading-relaxed mb-2.5">{children}</p>;
    case 'strong':
    case 'b':
      return <strong key={key} className="font-bold text-slate-900">{children}</strong>;
    case 'em':
    case 'i':
      return <em key={key} className="italic">{children}</em>;
    case 'u':
      return <u key={key}>{children}</u>;
    case 'br':
      return <br key={key} />;
    case 'ul':
      return <ul key={key} className="list-disc pl-5 space-y-1 text-sm text-slate-700 mb-3">{children}</ul>;
    case 'ol':
      return <ol key={key} className="list-decimal pl-5 space-y-1 text-sm text-slate-700 mb-3">{children}</ol>;
    case 'li':
      return <li key={key} className="leading-relaxed">{children}</li>;
    case 'blockquote':
      return (
        <blockquote key={key} className="pl-4 border-l-2 border-emerald-400 text-slate-600 italic my-3">
          {children}
        </blockquote>
      );
    case 'table':
      return (
        <div key={key} className="overflow-x-auto my-3 rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">{children}</table>
        </div>
      );
    case 'thead':
      return <thead key={key} className="bg-slate-50 font-semibold text-slate-800">{children}</thead>;
    case 'tbody':
      return <tbody key={key} className="divide-y divide-slate-100">{children}</tbody>;
    case 'tr':
      return <tr key={key} className="border-b border-slate-100">{children}</tr>;
    case 'th':
      return <th key={key} className="px-3 py-2 font-bold text-slate-900 border-r border-slate-100 last:border-r-0">{children}</th>;
    case 'td':
      return <td key={key} className="px-3 py-2 text-slate-700 border-r border-slate-100 last:border-r-0">{children}</td>;
    case 'a': {
      const href = el.getAttribute('href') || '';
      const safeHref = href.startsWith('http://') || href.startsWith('https://') ? href : undefined;
      return safeHref ? (
        <a
          key={key}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#047857] underline font-medium"
        >
          {children}
        </a>
      ) : (
        <span key={key}>{children}</span>
      );
    }
    default:
      return <span key={key}>{children}</span>;
  }
};

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  documentItem,
  onClose,
  onDownload,
  onToggleComplete,
}) => {
  const [zoom, setZoom] = useState(100);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // PDF.js state
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // DOCX & Text parsed state
  const [docxNodes, setDocxNodes] = useState<React.ReactNode[] | null>(null);
  const [plainTextContent, setPlainTextContent] = useState<string | null>(null);

  const normalizedType = (documentItem?.type || '').toUpperCase();
  const hasRealFile = Boolean(documentItem?.fileUrl);
  const isDriveEmbed = hasRealFile && isExternalDriveUrl(documentItem?.fileUrl);
  const isPdf = hasRealFile && !isDriveEmbed && normalizedType === 'PDF';
  const isDocx = hasRealFile && !isDriveEmbed && normalizedType === 'DOCX';
  const isImage = hasRealFile && !isDriveEmbed && IMAGE_TYPES.includes(normalizedType);
  const isVideo = hasRealFile && !isDriveEmbed && VIDEO_TYPES.includes(normalizedType);
  const isAudio = hasRealFile && !isDriveEmbed && AUDIO_TYPES.includes(normalizedType);
  const isText = hasRealFile && !isDriveEmbed && TEXT_TYPES.includes(normalizedType);

  useEffect(() => {
    setZoom(100);
    setPage(1);
    setTotalPages(1);
    setLoadError('');
    setPdfDoc(null);
    setDocxNodes(null);
    setPlainTextContent(null);

    if (!documentItem || !documentItem.fileUrl || isExternalDriveUrl(documentItem.fileUrl)) {
      if (documentItem?.fallbackPages?.length) {
        setTotalPages(documentItem.fallbackPages.length);
      }
      return;
    }

    let cancelled = false;
    const fileUrl = documentItem.fileUrl;

    if (isPdf) {
      setIsLoading(true);
      fetch(fileUrl)
        .then((res) => res.arrayBuffer())
        .then((buf) => pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise)
        .then((doc) => {
          if (cancelled) {
            void doc.cleanup();
            return;
          }
          setPdfDoc(doc);
          setTotalPages(doc.numPages || 1);
          setIsLoading(false);
        })
        .catch(() => {
          if (!cancelled) {
            setLoadError('Pratinjau PDF tidak dapat dirender langsung. Silakan unduh berkas asli.');
            setIsLoading(false);
          }
        });
    } else if (isDocx) {
      setIsLoading(true);
      fetch(fileUrl)
        .then((res) => res.arrayBuffer())
        .then((arrayBuffer) => mammoth.convertToHtml({ arrayBuffer }))
        .then((result) => {
          if (cancelled) return;
          const parsed = new DOMParser().parseFromString(result.value || '', 'text/html');
          const nodes = Array.from(parsed.body.childNodes).map((n, i) =>
            renderSafeDomNode(n, `docx-${i}`)
          );
          setDocxNodes(nodes);
          setIsLoading(false);
        })
        .catch(() => {
          if (!cancelled) {
            setLoadError('File DOCX tidak dapat dipratinjau di peramban. Silakan unduh berkas asli.');
            setIsLoading(false);
          }
        });
    } else if (isText) {
      setIsLoading(true);
      fetch(fileUrl)
        .then((res) => res.text())
        .then((txt) => {
          if (!cancelled) {
            setPlainTextContent(txt);
            setIsLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLoadError('Isi berkas teks tidak dapat dibaca.');
            setIsLoading(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [documentItem?.id, documentItem?.fileUrl, normalizedType]);

  // Render active PDF page onto canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    pdfDoc.getPage(Math.min(Math.max(1, page), pdfDoc.numPages)).then((pdfPageObj) => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const viewport = pdfPageObj.getViewport({ scale: 1.35 * (zoom / 100) });
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderTask = pdfPageObj.render({
        canvas,
        canvasContext: ctx,
        viewport,
      });
      renderTask.promise.catch(() => {
        // Ignore cancelled render
      });
    });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
    };
  }, [pdfDoc, page, zoom]);

  if (!documentItem) return null;

  const fallbackPages = documentItem.fallbackPages || [];
  const currentFallbackPage = fallbackPages[Math.min(page - 1, Math.max(0, fallbackPages.length - 1))];
  const showZoomControls = isPdf || isDocx || isImage || isText || (!hasRealFile && fallbackPages.length > 0);
  const showPageControls = isPdf || (!hasRealFile && fallbackPages.length > 1);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white space-y-3">
          {/* Top Row: Document Title + Standard Top-Right Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {documentItem.name}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {normalizedType}
                  {documentItem.size ? ` · ${documentItem.size}` : ''}
                  {documentItem.uploadedBy ? ` · ${documentItem.uploadedBy}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pembaca dokumen"
              title="Tutup"
              className="w-9 h-9 rounded-xl bg-slate-100/90 hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200/80 hover:border-rose-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Controls Row: Zoom, Page Navigation, Completion & Download */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {showZoomControls && (
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(70, z - 15))}
                    aria-label="Perkecil tampilan"
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 text-xs font-semibold text-slate-700 tabular-nums">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(160, z + 15))}
                    aria-label="Perbesar tampilan"
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {showPageControls && (
                <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-xl text-xs font-semibold text-slate-700">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-1.5 py-0.5 rounded-md hover:bg-white disabled:opacity-40 cursor-pointer"
                  >
                    &lsaquo;
                  </button>
                  <span className="tabular-nums px-1">
                    Hal {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-1.5 py-0.5 rounded-md hover:bg-white disabled:opacity-40 cursor-pointer"
                  >
                    &rsaquo;
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              {onToggleComplete && (
                <button
                  type="button"
                  onClick={() => onToggleComplete(documentItem.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    documentItem.completed
                      ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{documentItem.completed ? 'Selesai' : 'Tandai Selesai'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onDownload(documentItem)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-auto bg-slate-100 p-4 sm:p-6">
          {isLoading ? (
            <div className="h-72 flex flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="w-7 h-7 text-[#059669] animate-spin" />
              <p className="text-xs sm:text-sm font-medium">Memuat isi {documentItem.name}...</p>
            </div>
          ) : loadError ? (
            <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
              <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{documentItem.name}</p>
                <p className="text-xs text-slate-600">{loadError}</p>
              </div>
              <button
                type="button"
                onClick={() => onDownload(documentItem)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Berkas Asli</span>
              </button>
            </div>
          ) : isDriveEmbed && documentItem.fileUrl ? (
            <div className="space-y-3 h-full flex flex-col">
              <div className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">
                  Pratinjau langsung dari Google Drive (jika berkas disetel privat, klik Buka di Tab Baru).
                </span>
                <a
                  href={documentItem.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#047857] font-semibold hover:bg-emerald-100"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di Google Drive</span>
                </a>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex-1 min-h-[58vh]">
                <iframe
                  title={documentItem.name}
                  src={toDriveEmbedUrl(documentItem.fileUrl)}
                  className="w-full h-[62vh] border-0"
                  allow="autoplay"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                />
              </div>
            </div>
          ) : isPdf && pdfDoc ? (
            <div className="flex flex-col items-center gap-3">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden max-w-full">
                <canvas ref={canvasRef} className="block max-w-full h-auto" />
              </div>
            </div>
          ) : isDocx && docxNodes ? (
            <div
              className="mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 transition-all"
              style={{ maxWidth: `${Math.round((760 * zoom) / 100)}px` }}
            >
              {docxNodes.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  Dokumen Word ini kosong atau hanya berisi objek grafis. Gunakan tombol Unduh untuk membuka di Microsoft Word.
                </p>
              ) : (
                <div>{docxNodes}</div>
              )}
            </div>
          ) : isImage ? (
            <div className="flex items-center justify-center bg-white rounded-2xl border border-slate-200 p-4">
              <img
                src={documentItem.fileUrl}
                alt={documentItem.name}
                style={{ width: `${zoom}%`, maxWidth: 'none' }}
                className="max-h-[68vh] w-auto rounded-xl object-contain"
              />
            </div>
          ) : isVideo ? (
            <div className="bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center">
              <video src={documentItem.fileUrl} controls className="w-full max-h-[68vh]" />
            </div>
          ) : isAudio ? (
            <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
              <p className="text-sm font-bold text-slate-900">{documentItem.name}</p>
              <audio src={documentItem.fileUrl} controls className="w-full" />
            </div>
          ) : isText && plainTextContent !== null ? (
            <div
              className="mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8"
              style={{ maxWidth: `${Math.round((820 * zoom) / 100)}px` }}
            >
              {normalizedType === 'CSV' ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody className="divide-y divide-slate-100">
                      {plainTextContent
                        .split(/\r?\n/)
                        .filter((line) => line.trim().length > 0)
                        .slice(0, 100)
                        .map((row, rIdx) => (
                          <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-50 font-bold' : ''}>
                            {row.split(',').map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 border-r border-slate-100 last:border-r-0 text-slate-700"
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <pre className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-mono leading-relaxed break-words">
                  {plainTextContent}
                </pre>
              )}
            </div>
          ) : hasRealFile ? (
            <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857] flex items-center justify-center mx-auto">
                <FileText className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{documentItem.name}</p>
                <p className="text-xs text-slate-500">
                  Format {normalizedType}
                  {documentItem.size ? ` · ${documentItem.size}` : ''}
                </p>
                <p className="text-xs text-slate-600 pt-1">
                  Berkas lampiran asli siap diunduh dan dibuka menggunakan aplikasi terkait di perangkat Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDownload(documentItem)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Berkas ({normalizedType})</span>
              </button>
            </div>
          ) : currentFallbackPage ? (
            <div
              className="mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6 transition-all"
              style={{ maxWidth: `${Math.round((720 * zoom) / 100)}px` }}
            >
              <div className="border-b border-slate-200 pb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold text-[#047857]">
                    SMKN 1 SIDAYU GRESIK · MODUL PEMBELAJARAN
                  </p>
                  {documentItem.courseLabel && (
                    <p className="text-xs text-slate-500 mt-0.5">{documentItem.courseLabel}</p>
                  )}
                </div>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  Halaman {page}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                    {currentFallbackPage.heading}
                  </h4>
                  <p className="text-xs sm:text-sm font-medium text-[#047857] mt-1">
                    {currentFallbackPage.subtitle}
                  </p>
                </div>

                <div className="space-y-3 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                  {currentFallbackPage.paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
                  <p className="text-xs font-bold text-slate-900">Poin Penting &amp; Panduan Praktik</p>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-5">
                    {currentFallbackPage.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {(documentItem.uploadedBy || documentItem.date) && (
                <div className="pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                  <span>Pengampu: {documentItem.uploadedBy || '-'}</span>
                  <span>Diunggah: {documentItem.date || '-'}</span>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
