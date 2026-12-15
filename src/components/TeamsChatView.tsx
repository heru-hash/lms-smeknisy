import React, { useState, useRef } from 'react';
import { UserRole } from './Navbar';
import { useToast } from './ToastContext';
import {
  Search,
  Send,
  Smile,
  Paperclip,
  Video,
  Bell,
  BellOff,
  ArrowLeft,
  Users,
  X,
  Download,
  HardDrive,
  ExternalLink,
} from 'lucide-react';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import type { DriveFileItem } from '../services/googleWorkspace';
import { isValidHttpsUrl } from '../firebase';

interface ChatReaction {
  emoji: string;
  count: number;
  reacted?: boolean;
}

interface ChatMessage {
  id: number;
  sender: string;
  initials: string;
  isMe: boolean;
  time: string;
  text: string;
  attachment?: string | null;
  attachmentUrl?: string;
  reactions?: ChatReaction[];
}

interface ChatThread {
  id: string;
  name: string;
  initials: string;
  subtitle: string;
  isGroup?: boolean;
  muted?: boolean;
  unread: number;
  lastTime: string;
  messages: ChatMessage[];
}

const CHAT_EMOJIS = ['👍', '❤️', '👏', '🎉', '💡', '🔥', '✅', '😊', '🙏', '💻', '📚', '❓'];

interface TeamsChatViewProps {
  activeRole: UserRole;
  userName: string;
  userInitials: string;
  onStartVideoCall: (roomTitle: string) => void;
}

export const TeamsChatView: React.FC<TeamsChatViewProps> = ({
  activeRole,
  userName,
  userInitials,
  onStartVideoCall,
}) => {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [threads, setThreads] = useState<ChatThread[]>([
    {
      id: 'chat-group-tkj',
      name: 'Grup Kelas X TKJ 1',
      initials: 'TKJ',
      subtitle: '36 Anggota · Pemrograman Web & Mobile',
      isGroup: true,
      muted: false,
      unread: 2,
      lastTime: '09:14',
      messages: [
        {
          id: 1,
          sender: 'Wahyu Wibowo, S.Pd.',
          initials: 'WW',
          isMe: activeRole === 'Guru',
          time: '08:40',
          text: 'Selamat pagi semuanya. Untuk praktikum HTML5 & Tailwind hari ini, silakan cek saluran # Diskusi Praktikum sebelum masuk lab.',
          reactions: [{ emoji: '👍', count: 12 }],
        },
        {
          id: 2,
          sender: 'Ahmad Fauzi',
          initials: 'AF',
          isMe: activeRole === 'Siswa',
          time: '09:05',
          text: 'Baik Pak, apakah laptop pribadi boleh dibawa ke ruang Lab TKJ 1?',
          reactions: [{ emoji: '💡', count: 2 }],
        },
        {
          id: 3,
          sender: 'Wahyu Wibowo, S.Pd.',
          initials: 'WW',
          isMe: activeRole === 'Guru',
          time: '09:14',
          text: 'Boleh sekali, silakan bawa untuk uji responsif bersama.',
          attachment: 'Panduan_Lab_TKJ_1.pdf',
        },
      ],
    },
    {
      id: 'chat-wali-kelas',
      name: 'Budi Santoso, M.T.',
      initials: 'BS',
      subtitle: 'Wali Kelas · Koordinator Jurusan TKJ',
      isGroup: false,
      muted: false,
      unread: 1,
      lastTime: 'Kemarin',
      messages: [
        {
          id: 11,
          sender: 'Budi Santoso, M.T.',
          initials: 'BS',
          isMe: activeRole === 'Wali Kelas',
          time: 'Kemarin, 15:20',
          text: 'Mohon pastikan presensi kehadiran dan kelengkapan portofolio UKK sudah diperiksa minggu ini ya.',
          reactions: [{ emoji: '✅', count: 1 }],
        },
      ],
    },
    {
      id: 'chat-osis-ukk',
      name: 'Tim Persiapan LKS & UKK',
      initials: 'UKK',
      subtitle: '8 Anggota · Lab Jaringan SMKN 1 Sidayu',
      isGroup: true,
      muted: false,
      unread: 0,
      lastTime: '14 Okt',
      messages: [
        {
          id: 21,
          sender: 'Citra Dewi',
          initials: 'CD',
          isMe: false,
          time: '14 Okt, 13:10',
          text: 'Topologi simulasi Mikrotik untuk latihan sore sudah diunggah di tab File.',
          reactions: [{ emoji: '🔥', count: 4 }],
        },
      ],
    },
    {
      id: 'chat-admin-it',
      name: 'Admin IT SMKN 1 Sidayu',
      initials: 'AD',
      subtitle: 'Layanan Teknis LMS & AKM CBT',
      isGroup: false,
      muted: false,
      unread: 0,
      lastTime: '12 Okt',
      messages: [
        {
          id: 31,
          sender: 'Administrator Sistem',
          initials: 'AD',
          isMe: activeRole === 'Admin' || activeRole === 'Superadmin',
          time: '12 Okt, 10:00',
          text: 'Server AKM CBT dan sinkronisasi Google Sheets semester ganjil sudah siap digunakan.',
        },
      ],
    },
  ]);

  const [selectedId, setSelectedId] = useState<string>('chat-group-tkj');
  const [mobileShowDetail, setMobileShowDetail] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [draftAttachment, setDraftAttachment] = useState<string | null>(null);
  const [draftAttachmentUrl, setDraftAttachmentUrl] = useState<string | undefined>(undefined);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);

  const activeThread = threads.find((t) => t.id === selectedId) || threads[0];

  const filteredThreads = threads.filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    return !q || t.name.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q);
  });

  const handleSelectThread = (id: string) => {
    setSelectedId(id);
    setMobileShowDetail(true);
    setShowEmojiPicker(false);
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unread: 0 } : t)));
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() && !draftAttachment) return;

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const newMsg: ChatMessage = {
      id: Date.now(),
      sender: userName,
      initials: userInitials,
      isMe: true,
      time: timeLabel,
      text: draft.trim() || 'Mengirim lampiran berkas.',
      attachment: draftAttachment,
      attachmentUrl: draftAttachmentUrl,
      reactions: [],
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, lastTime: timeLabel, messages: [...t.messages, newMsg] }
          : t
      )
    );
    setDraft('');
    setDraftAttachment(null);
    setDraftAttachmentUrl(undefined);
    setShowEmojiPicker(false);
  };

  const handleToggleMessageReaction = (msgId: number, emoji: string) => {
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== activeThread.id) return t;
        return {
          ...t,
          messages: t.messages.map((m) => {
            if (m.id !== msgId) return m;
            const current = m.reactions || [];
            const existing = current.find((r) => r.emoji === emoji);
            let next: ChatReaction[];
            if (existing) {
              const nextCount = existing.reacted ? existing.count - 1 : existing.count + 1;
              next =
                nextCount <= 0
                  ? current.filter((r) => r.emoji !== emoji)
                  : current.map((r) =>
                      r.emoji === emoji ? { ...r, count: nextCount, reacted: !r.reacted } : r
                    );
            } else {
              next = [...current, { emoji, count: 1, reacted: true }];
            }
            return { ...m, reactions: next };
          }),
        };
      })
    );
  };

  const handleToggleMute = () => {
    const nextMuted = !activeThread.muted;
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? { ...t, muted: nextMuted } : t))
    );
    showToast(
      nextMuted
        ? `Notifikasi obrolan "${activeThread.name}" dibisukan.`
        : `Notifikasi obrolan "${activeThread.name}" diaktifkan.`,
      'info'
    );
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[460px] lg:min-h-[560px]">
      {/* Left Pane: Teams Chat List */}
      <aside
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col ${
          mobileShowDetail ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-extrabold text-slate-900">Obrolan</h1>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {threads.length} Percakapan
            </span>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru, murid, atau grup..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
          {filteredThreads.map((thread) => {
            const isActive = thread.id === activeThread.id;
            const lastMsg = thread.messages[thread.messages.length - 1];
            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => handleSelectThread(thread.id)}
                className={`w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                  isActive ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    thread.isGroup
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#059669] text-white'
                  }`}
                >
                  {thread.isGroup ? <Users className="w-4 h-4" /> : thread.initials}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-sm truncate ${
                        isActive || thread.unread > 0
                          ? 'font-bold text-slate-900'
                          : 'font-semibold text-slate-800'
                      }`}
                    >
                      {thread.name}
                    </p>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {thread.lastTime}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-500 truncate">
                      {lastMsg ? lastMsg.text : thread.subtitle}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {thread.muted && <BellOff className="w-3.5 h-3.5 text-slate-400" />}
                      {thread.unread > 0 && (
                        <span className="text-[11px] font-bold text-[#047857] tabular-nums">
                          {thread.unread} baru
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Pane: Active Teams Conversation */}
      <section
        className={`lg:col-span-8 flex flex-col justify-between bg-slate-50/50 ${
          mobileShowDetail ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Chat Header */}
        <div className="bg-white px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileShowDetail(false)}
              aria-label="Kembali ke daftar obrolan"
              className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                activeThread.isGroup ? 'bg-[#0F172A] text-white' : 'bg-[#059669] text-white'
              }`}
            >
              {activeThread.isGroup ? <Users className="w-4 h-4" /> : activeThread.initials}
            </div>

            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {activeThread.name}
              </h2>
              <p className="text-xs text-slate-500 truncate">{activeThread.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={activeThread.muted ? 'Aktifkan notifikasi' : 'Bisukan obrolan'}
              title={activeThread.muted ? 'Aktifkan Notifikasi' : 'Bisukan Obrolan'}
              className={`p-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                activeThread.muted
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {activeThread.muted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => onStartVideoCall(activeThread.name)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Video className="w-4 h-4" />
              <span className="hidden sm:inline">Tatap Muka</span>
            </button>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[54dvh] sm:max-h-[420px]">
          {activeThread.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.isMe ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  msg.isMe ? 'bg-[#059669] text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {msg.initials}
              </div>

              <div className={`max-w-[82%] sm:max-w-[75%] space-y-1.5 ${msg.isMe ? 'items-end flex flex-col' : ''}`}>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">{msg.sender}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{msg.time}</span>
                </div>

                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed border ${
                    msg.isMe
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.attachment && (
                    msg.attachmentUrl && isValidHttpsUrl(msg.attachmentUrl) ? (
                      <a
                        href={msg.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                          msg.isMe
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : 'bg-slate-50 border border-slate-200 text-[#047857] hover:bg-emerald-50'
                        }`}
                      >
                        <HardDrive className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate max-w-[180px] sm:max-w-[240px]">{msg.attachment}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => showToast(`Mengunduh ${msg.attachment}...`, 'info')}
                        className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          msg.isMe
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : 'bg-slate-50 border border-slate-200 text-[#047857] hover:bg-emerald-50'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{msg.attachment}</span>
                      </button>
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(msg.reactions || []).map((r) => (
                    <button
                      key={r.emoji}
                      type="button"
                      onClick={() => handleToggleMessageReaction(msg.id, r.emoji)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border cursor-pointer transition-colors ${
                        r.reacted
                          ? 'bg-emerald-50 border-emerald-300 text-[#047857] font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{r.emoji}</span>
                      <span className="tabular-nums">{r.count}</span>
                    </button>
                  ))}
                  {['👍', '❤️', '👏'].map((quickEmoji) => {
                    const alreadyShown = (msg.reactions || []).some((r) => r.emoji === quickEmoji);
                    if (alreadyShown) return null;
                    return (
                      <button
                        key={quickEmoji}
                        type="button"
                        onClick={() => handleToggleMessageReaction(msg.id, quickEmoji)}
                        title={`Reaksi ${quickEmoji}`}
                        className="px-1.5 py-0.5 rounded-lg text-xs text-slate-400 hover:text-slate-700 hover:bg-white border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                      >
                        {quickEmoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Message Composer */}
        <form
          onSubmit={handleSendMessage}
          className="bg-white p-3.5 sm:p-4 border-t border-slate-200 space-y-2 relative"
        >
          {draftAttachment && (
            <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-[#047857]">
              <span className="truncate font-medium">
                {draftAttachmentUrl ? 'Google Drive: ' : 'Lampiran: '}
                {draftAttachment}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDraftAttachment(null);
                  setDraftAttachmentUrl(undefined);
                }}
                className="text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 relative">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setDraftAttachment(file.name);
                  setDraftAttachmentUrl(undefined);
                }
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Lampirkan berkas"
              title="Lampirkan Berkas"
              className="p-2 sm:p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#047857] cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsDrivePickerOpen(true)}
              aria-label="Lampirkan dari Google Drive"
              title="Lampirkan dari Google Drive"
              className="p-2 sm:p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-[#047857] hover:bg-emerald-100 cursor-pointer shrink-0"
            >
              <HardDrive className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                aria-label="Sisipkan emote"
                title="Sisipkan Emote"
                className={`p-2 sm:p-2.5 rounded-xl border cursor-pointer shrink-0 transition-colors ${
                  showEmojiPicker
                    ? 'bg-emerald-50 border-emerald-300 text-[#047857]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#047857]'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              {showEmojiPicker && (
                <div className="absolute left-0 bottom-full mb-2 z-20 w-56 max-w-[calc(100vw-2rem)] p-2 bg-white rounded-2xl border border-slate-200 shadow-lg grid grid-cols-6 gap-1">
                  {CHAT_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => `${prev}${emoji}`);
                        setShowEmojiPicker(false);
                      }}
                      className="h-8 rounded-xl hover:bg-emerald-50 text-base flex items-center justify-center cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Kirim pesan ke ${activeThread.name}...`}
              className="min-w-0 flex-1 px-3 sm:px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669] focus:bg-white"
            />

            <button
              type="submit"
              disabled={!draft.trim() && !draftAttachment}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </div>
        </form>
      </section>

      <GoogleDrivePickerModal
        isOpen={isDrivePickerOpen}
        onClose={() => setIsDrivePickerOpen(false)}
        title="Pilih atau Unggah Lampiran Chat ke Google Drive"
        initialFilter="all"
        onSelectFile={(file: DriveFileItem) => {
          setDraftAttachment(file.name);
          setDraftAttachmentUrl(file.webViewLink || file.previewUrl);
          showToast(`Berkas "${file.name}" dipilih dari Google Drive.`);
          setIsDrivePickerOpen(false);
        }}
      />
    </div>
  );
};
