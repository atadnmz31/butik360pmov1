import React, { useMemo, useState } from 'react';
import { Loader2, Plus, RefreshCw, Reply, Trash2, X } from 'lucide-react';
import type {
  BoutiqueLead,
  ConnectionStatus,
  CustomerReply,
  ReplySentiment,
} from '../types';
import { formatDateTimeTR, REPLY_SENTIMENT_LABELS } from '../utils/template';

interface RepliesPanelProps {
  replies: CustomerReply[];
  leads: BoutiqueLead[];
  connectionStatus: ConnectionStatus;
  onSyncReplies: () => Promise<void>;
  onAddReply: (payload: {
    businessName: string;
    fromEmail: string;
    subject: string;
    body: string;
    sentiment: ReplySentiment;
  }) => Promise<void>;
  onUpdateReply: (id: string, patch: Partial<CustomerReply>) => Promise<void>;
  onDeleteReply: (id: string) => Promise<void>;
  onComposeReply: (lead: BoutiqueLead, reply: CustomerReply) => void;
}

export const RepliesPanel: React.FC<RepliesPanelProps> = ({
  replies,
  leads,
  connectionStatus,
  onSyncReplies,
  onAddReply,
  onUpdateReply,
  onDeleteReply,
  onComposeReply,
}) => {
  const [selectedId, setSelectedId] = useState<string>(replies[0]?.id || '');
  const [sentimentFilter, setSentimentFilter] = useState<'all' | ReplySentiment>('all');
  const [syncing, setSyncing] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);

  // Manual reply form
  const [rBusiness, setRBusiness] = useState<string>('');
  const [rEmail, setREmail] = useState<string>('');
  const [rSubject, setRSubject] = useState<string>('');
  const [rBody, setRBody] = useState<string>('');
  const [rSentiment, setRSentiment] = useState<ReplySentiment>('interested');
  const [saving, setSaving] = useState<boolean>(false);

  const filteredReplies = useMemo(() => {
    return replies.filter(
      (r) => sentimentFilter === 'all' || r.sentiment === sentimentFilter
    );
  }, [replies, sentimentFilter]);

  const activeReply = useMemo(() => {
    return (
      filteredReplies.find((r) => r.id === selectedId) ||
      filteredReplies[0] ||
      null
    );
  }, [filteredReplies, selectedId]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncReplies();
    } finally {
      setSyncing(false);
    }
  };

  const handleSelectReply = (reply: CustomerReply) => {
    setSelectedId(reply.id);
    if (!reply.isRead) {
      void onUpdateReply(reply.id, { isRead: true });
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rEmail.trim() || !rBody.trim()) return;
    setSaving(true);
    try {
      await onAddReply({
        businessName: rBusiness.trim(),
        fromEmail: rEmail.trim(),
        subject: rSubject.trim() || 'Ynt: Butik360 Tanıtım',
        body: rBody.trim(),
        sentiment: rSentiment,
      });
      setRBusiness('');
      setREmail('');
      setRSubject('');
      setRBody('');
      setRSentiment('interested');
      setAddModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleReplyAction = (reply: CustomerReply) => {
    const matched =
      leads.find((l) => l.id === reply.leadId) ||
      leads.find((l) => l.email.toLowerCase() === reply.fromEmail.toLowerCase());
    const lead: BoutiqueLead = matched || {
      id: '',
      businessName: reply.businessName,
      instagramHandle: '',
      email: reply.fromEmail,
      emailQuality: 'medium',
      emailSource: '',
      city: '',
      category: 'Butik Giyim',
      website: '',
      phone: '',
      sourceHashtag: '',
      notes: '',
      status: 'replied',
      createdAt: reply.receivedAt,
    };
    onComposeReply(lead, reply);
  };

  const sentimentColor = (s: ReplySentiment) => {
    if (s === 'interested') return 'text-[#15803D]';
    if (s === 'info_requested') return 'text-[#0F5132]';
    if (s === 'later') return 'text-[#B45309]';
    if (s === 'not_interested') return 'text-[#B91C1C]';
    return 'text-slate-500';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
            Yanıtlar
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            E-postanıza gelen müşteri cevaplarını takip edin, ilgilileri işaretleyin ve doğrudan yanıtlayın.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            IMAP&apos;ten Çek
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Yanıt Kaydet
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
          {(
            [
              ['all', 'Tümü'],
              ['interested', 'İlgili'],
              ['info_requested', 'Bilgi İstedi'],
              ['later', 'Sonra Bakalım'],
              ['not_interested', 'İlgilenmiyor'],
              ['unclassified', 'Yeni'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSentimentFilter(key)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                sentimentFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500">
          IMAP Durumu: {connectionStatus.imapConfigured ? 'Bağlı' : 'Ortam değişkeni bekleniyor'}
        </span>
      </div>

      {/* Split Inbox View */}
      {replies.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-700">
            Henüz gelen müşteri yanıtı bulunmuyor.
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            IMAP ortam değişkenlerini Render paneline eklediğinizde &quot;IMAP&apos;ten Çek&quot;
            butonu yanıtları otomatik getirir. Dilerseniz &quot;Yanıt Kaydet&quot; ile gelen
            e-postaları hemen ekleyebilirsiniz.
          </p>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26]"
          >
            <Plus className="h-3.5 w-3.5" />
            İlk Yanıtı Kaydet
          </button>
        </div>
      ) : (
        <div className="grid min-h-[460px] grid-cols-1 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-12">
          {/* Left Message List */}
          <div className="divide-y divide-slate-100 border-b border-slate-200 lg:col-span-4 lg:border-b-0 lg:border-r">
            {filteredReplies.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-slate-500">
                Bu filtrede yanıt yok.
              </p>
            ) : (
              filteredReplies.map((reply) => {
                const isSelected = activeReply?.id === reply.id;
                return (
                  <button
                    key={reply.id}
                    type="button"
                    onClick={() => handleSelectReply(reply)}
                    className={`block w-full px-5 py-4 text-left transition-colors ${
                      isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          reply.isRead
                            ? 'font-medium text-slate-800'
                            : 'font-semibold text-slate-950'
                        }`}
                      >
                        {reply.businessName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeTR(reply.receivedAt)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-600">{reply.subject}</p>
                    <p className="mt-1 text-[11px] font-medium">
                      <span className={sentimentColor(reply.sentiment)}>
                        {REPLY_SENTIMENT_LABELS[reply.sentiment]}
                      </span>
                      <span className="text-slate-400">
                        {' '}
                        · {reply.source === 'imap' ? 'IMAP' : 'Manuel'}
                      </span>
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Reading Pane */}
          <div className="flex flex-col lg:col-span-8">
            {activeReply ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-slate-900">
                      {activeReply.subject}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeReply.businessName} ·{' '}
                      <span className="font-mono">{activeReply.fromEmail}</span> ·{' '}
                      {formatDateTimeTR(activeReply.receivedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={activeReply.sentiment}
                      onChange={(e) =>
                        void onUpdateReply(activeReply.id, {
                          sentiment: e.target.value as ReplySentiment,
                        })
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#0F5132]"
                    >
                      <option value="unclassified">Değerlendirilmedi</option>
                      <option value="interested">İlgili</option>
                      <option value="info_requested">Bilgi İstedi</option>
                      <option value="later">Sonra Bakalım</option>
                      <option value="not_interested">İlgilenmiyor</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleReplyAction(activeReply)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0b3e26] whitespace-nowrap"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      Yanıtla
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteReply(activeReply.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      title="Yanıtı sil"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 whitespace-pre-wrap px-6 py-6 text-sm leading-relaxed text-slate-800">
                  {activeReply.body}
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-10 text-sm text-slate-500">
                Okumak için soldan bir müşteri yanıtı seçin.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Reply Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleAddSubmit(e)}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Gelen Yanıtı Kaydet</h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    İşletme Adı
                  </label>
                  <input
                    type="text"
                    value={rBusiness}
                    onChange={(e) => setRBusiness(e.target.value)}
                    placeholder="Örn. Lina Butik"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Gönderen E-Posta *
                  </label>
                  <input
                    type="email"
                    required
                    value={rEmail}
                    onChange={(e) => setREmail(e.target.value)}
                    placeholder="info@linabutik.com"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Konu</label>
                  <input
                    type="text"
                    value={rSubject}
                    onChange={(e) => setRSubject(e.target.value)}
                    placeholder="Ynt: Butik360 Tanıtım"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Değerlendirme
                  </label>
                  <select
                    value={rSentiment}
                    onChange={(e) => setRSentiment(e.target.value as ReplySentiment)}
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                  >
                    <option value="interested">İlgili</option>
                    <option value="info_requested">Bilgi İstedi</option>
                    <option value="later">Sonra Bakalım</option>
                    <option value="not_interested">İlgilenmiyor</option>
                    <option value="unclassified">Değerlendirilmedi</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Müşteri Mesajı *
                </label>
                <textarea
                  rows={5}
                  required
                  value={rBody}
                  onChange={(e) => setRBody(e.target.value)}
                  placeholder="Gelen e-posta yanıtını buraya yapıştırın..."
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] disabled:opacity-50"
              >
                {saving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
