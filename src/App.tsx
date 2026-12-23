import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MailCheck,
  Menu,
  MessageSquareText,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { ComposeModal } from './components/ComposeModal';
import { DiscoverPanel } from './components/DiscoverPanel';
import { LeadsPanel } from './components/LeadsPanel';
import { OverviewPanel } from './components/OverviewPanel';
import { RepliesPanel } from './components/RepliesPanel';
import { SentPanel } from './components/SentPanel';
import { SettingsPanel } from './components/SettingsPanel';
import type {
  BootstrapResponse,
  BoutiqueLead,
  ConnectionStatus,
  CustomerReply,
  EmailTemplate,
  NavSection,
  ReplySentiment,
  SavedHashtag,
  SenderPreferences,
  SentEmailLog,
} from './types';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface ComposeState {
  lead: BoutiqueLead;
  mode: 'outreach' | 'reply';
  initialSubject?: string;
  initialBody?: string;
  incomingMessage?: string;
}

const DEFAULT_PREFS: SenderPreferences = {
  senderName: 'Butik360 Ekibi',
  companyName: 'Butik360',
  websiteUrl: 'https://butik360.com',
  replyToEmail: '',
  phone: '',
  signature: 'Butik360 Ekibi\nSipariş ve Müşteri Takip Platformu\nhttps://butik360.com',
  dailyLimit: 25,
  sendDelaySeconds: 10,
  autoStopOnReply: true,
};

const NAV_ITEMS: Array<{
  id: NavSection;
  index: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', index: '01.', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'discover', index: '02.', label: 'İşletme Bul', icon: Search },
  { id: 'leads', index: '03.', label: 'Potansiyel Müşteriler', icon: Users },
  { id: 'sent', index: '04.', label: 'Gönderilenler', icon: MailCheck },
  { id: 'replies', index: '05.', label: 'Yanıtlar', icon: MessageSquareText },
  { id: 'settings', index: '06.', label: 'Ayarlar', icon: Settings },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  const [leads, setLeads] = useState<BoutiqueLead[]>([]);
  const [sentLogs, setSentLogs] = useState<SentEmailLog[]>([]);
  const [replies, setReplies] = useState<CustomerReply[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [hashtags, setHashtags] = useState<SavedHashtag[]>([]);
  const [preferences, setPreferences] = useState<SenderPreferences>(DEFAULT_PREFS);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    smtpConfigured: false,
    imapConfigured: false,
    geminiConfigured: false,
  });

  const [composeState, setComposeState] = useState<ComposeState | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now();
      setToast({ id, message, tone });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const fetchBootstrap = useCallback(async () => {
    try {
      setLoadError('');
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Sunucudan veriler alınamadı.');
      const data = (await res.json()) as BootstrapResponse;
      setLeads(data.leads || []);
      setSentLogs(data.sentLogs || []);
      setReplies(data.replies || []);
      setTemplates(data.templates || []);
      setHashtags(data.hashtags || []);
      setPreferences(data.preferences || DEFAULT_PREFS);
      setConnectionStatus(
        data.connectionStatus || {
          smtpConfigured: false,
          imapConfigured: false,
          geminiConfigured: false,
        }
      );
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Veriler yüklenirken hata oluştu.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBootstrap();
  }, [fetchBootstrap]);

  const handleNavigate = (section: NavSection) => {
    setActiveNav(section);
    setMobileMenuOpen(false);
  };

  // Leads mutations
  const handleAddLeads = async (
    newLeads: Partial<BoutiqueLead>[]
  ): Promise<{ addedCount: number; skippedDuplicates: number }> => {
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leads: newLeads }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'İşletmeler eklenemedi.', 'error');
      return { addedCount: 0, skippedDuplicates: 0 };
    }
    setLeads(data.leads || []);
    return {
      addedCount: Array.isArray(data.added) ? data.added.length : 0,
      skippedDuplicates: Number(data.skippedDuplicates) || 0,
    };
  };

  const handleUpdateLead = async (id: string, patch: Partial<BoutiqueLead>) => {
    const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Güncelleme başarısız.', 'error');
      return;
    }
    setLeads((prev) => prev.map((l) => (l.id === id ? data.lead : l)));
  };

  const handleDeleteLead = async (id: string) => {
    const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast('Kayıt silinemedi.', 'error');
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== id));
    showToast('İşletme listeden silindi.', 'info');
  };

  // Replies mutations
  const handleSyncReplies = async () => {
    const res = await fetch('/api/replies/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ onlyKnown: false }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'IMAP senkronizasyonu yapılamadı.', 'error');
      return;
    }
    setReplies(data.replies || []);
    if (data.leads) setLeads(data.leads);
    showToast(
      data.addedCount > 0
        ? `${data.addedCount} yeni yanıt içeri aktarıldı.`
        : `${data.scannedCount} mesaj tarandı, yeni yanıt yok.`,
      'success'
    );
  };

  const handleAddReply = async (payload: {
    businessName: string;
    fromEmail: string;
    subject: string;
    body: string;
    sentiment: ReplySentiment;
  }) => {
    const res = await fetch('/api/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Yanıt kaydedilemedi.', 'error');
      return;
    }
    setReplies((prev) => [data.reply, ...prev]);
    if (data.lead) {
      setLeads((prev) => prev.map((l) => (l.id === data.lead.id ? data.lead : l)));
    }
    showToast('Müşteri yanıtı kaydedildi.', 'success');
  };

  const handleUpdateReply = async (id: string, patch: Partial<CustomerReply>) => {
    const res = await fetch(`/api/replies/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Yanıt güncellenemedi.', 'error');
      return;
    }
    setReplies((prev) => prev.map((r) => (r.id === id ? data.reply : r)));
    if (patch.sentiment && data.reply?.leadId) {
      await fetchBootstrap();
    }
  };

  const handleDeleteReply = async (id: string) => {
    const res = await fetch(`/api/replies/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast('Yanıt silinemedi.', 'error');
      return;
    }
    setReplies((prev) => prev.filter((r) => r.id !== id));
    showToast('Yanıt kaydı silindi.', 'info');
  };

  // Hashtag mutations
  const handleAddHashtag = async (tag: string, cityHint: string) => {
    const res = await fetch('/api/hashtags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag, cityHint }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Hashtag eklenemedi.', 'error');
      return;
    }
    setHashtags(data.hashtags || []);
    showToast('Hashtag kaydedildi.', 'success');
  };

  const handleToggleHashtag = async (id: string, active: boolean) => {
    const res = await fetch(`/api/hashtags/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Durum güncellenemedi.', 'error');
      return;
    }
    setHashtags(data.hashtags || []);
  };

  const handleDeleteHashtag = async (id: string) => {
    const res = await fetch(`/api/hashtags/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('Hashtag silinemedi.', 'error');
      return;
    }
    setHashtags(data.hashtags || []);
  };

  // Template mutations
  const handleSaveTemplate = async (
    tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    const url = tpl.id
      ? `/api/templates/${encodeURIComponent(tpl.id)}`
      : '/api/templates';
    const method = tpl.id ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tpl),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Şablon kaydedilemedi.', 'error');
      return;
    }
    setTemplates(data.templates || []);
  };

  const handleDeleteTemplate = async (id: string) => {
    const res = await fetch(`/api/templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Şablon silinemedi.', 'error');
      return;
    }
    setTemplates(data.templates || []);
    showToast('Mesaj modeli silindi.', 'info');
  };

  // Preferences mutation
  const handleSavePreferences = async (patch: Partial<SenderPreferences>) => {
    const res = await fetch('/api/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Tercihler kaydedilemedi.', 'error');
      return;
    }
    setPreferences(data.preferences || preferences);
  };

  // Backup restore
  const handleRestoreBackup = async (jsonContent: string) => {
    try {
      const parsed = JSON.parse(jsonContent);
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Yedek yüklenemedi.');
      setLeads(data.leads || []);
      setSentLogs(data.sentLogs || []);
      setReplies(data.replies || []);
      setTemplates(data.templates || []);
      setHashtags(data.hashtags || []);
      setPreferences(data.preferences || DEFAULT_PREFS);
      showToast('Yedek dosyası başarıyla geri yüklendi.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Geçersiz yedek dosyası.',
        'error'
      );
    }
  };

  const getCountForNav = (id: NavSection): number | null => {
    if (id === 'leads') return leads.length;
    if (id === 'sent') return sentLogs.length;
    if (id === 'replies') return replies.filter((r) => !r.isRead).length || replies.length;
    return null;
  };

  const activeNavItem = NAV_ITEMS.find((i) => i.id === activeNav) || NAV_ITEMS[0];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#0F5132" />
            <path
              d="M8 9.5h5.5a3 3 0 0 1 0 6H8v-6Zm0 6h6.5a3 3 0 0 1 0 6H8v-6Z"
              stroke="#FFFFFF"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display truncate text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            BUTİK360MBY
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Menüyü kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Ana paneller">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          const count = getCountForNav(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm transition-colors ${
                active
                  ? 'bg-[#0F5132]/8 font-semibold text-[#0F5132]'
                  : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#0F5132]' : 'text-slate-400'
                  }`}
                />
                <span className="truncate whitespace-nowrap">
                  <span className="mr-1 font-mono text-[11px] opacity-60">
                    {item.index}
                  </span>
                  {item.label}
                </span>
              </span>
              {count !== null && count > 0 && (
                <span className="ml-2 font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
        <p className="font-medium text-slate-700">{preferences.companyName}</p>
        <p className="mt-0.5 truncate">{preferences.senderName}</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F7F8] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA on right */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-6 border-b border-slate-200 bg-white px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menüyü aç"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">
                BUTİK360MBY
              </span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900 whitespace-nowrap">
                {activeNavItem.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('discover')}
            className="rounded-md bg-[#0F5132] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] whitespace-nowrap shrink-0"
          >
            İşletme Bul
          </button>
        </header>

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-5 py-7 lg:px-8 lg:py-8">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
              <div className="h-28 w-full animate-pulse rounded-lg bg-slate-200/70" />
              <div className="h-64 w-full animate-pulse rounded-lg bg-slate-200/70" />
            </div>
          ) : loadError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
              <p className="font-medium">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchBootstrap()}
                className="mt-3 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50"
              >
                Tekrar Dene
              </button>
            </div>
          ) : (
            <>
              {activeNav === 'overview' && (
                <OverviewPanel
                  leads={leads}
                  sentLogs={sentLogs}
                  replies={replies}
                  dailyLimit={preferences.dailyLimit}
                  connectionStatus={connectionStatus}
                  onNavigate={handleNavigate}
                  onComposeLead={(lead) =>
                    setComposeState({ lead, mode: 'outreach' })
                  }
                />
              )}
              {activeNav === 'discover' && (
                <DiscoverPanel
                  hashtags={hashtags}
                  geminiConfigured={connectionStatus.geminiConfigured}
                  onAddLeads={handleAddLeads}
                  onToast={showToast}
                />
              )}
              {activeNav === 'leads' && (
                <LeadsPanel
                  leads={leads}
                  templates={templates}
                  preferences={preferences}
                  connectionStatus={connectionStatus}
                  onUpdateLead={handleUpdateLead}
                  onDeleteLead={handleDeleteLead}
                  onComposeLead={(lead) =>
                    setComposeState({ lead, mode: 'outreach' })
                  }
                  onBatchSent={fetchBootstrap}
                  onNavigate={handleNavigate}
                  onToast={showToast}
                />
              )}
              {activeNav === 'sent' && (
                <SentPanel
                  sentLogs={sentLogs}
                  leads={leads}
                  onFollowUp={(lead) =>
                    setComposeState({ lead, mode: 'outreach' })
                  }
                />
              )}
              {activeNav === 'replies' && (
                <RepliesPanel
                  replies={replies}
                  leads={leads}
                  connectionStatus={connectionStatus}
                  onSyncReplies={handleSyncReplies}
                  onAddReply={handleAddReply}
                  onUpdateReply={handleUpdateReply}
                  onDeleteReply={handleDeleteReply}
                  onComposeReply={(lead, reply) =>
                    setComposeState({
                      lead,
                      mode: 'reply',
                      initialSubject: reply.subject.startsWith('Re:')
                        ? reply.subject
                        : `Re: ${reply.subject}`,
                      initialBody: `Merhaba ${lead.businessName} ekibi,\n\nYanıtınız için teşekkür ederiz.\n\n\n\n${preferences.signature}`,
                      incomingMessage: reply.body,
                    })
                  }
                />
              )}
              {activeNav === 'settings' && (
                <SettingsPanel
                  hashtags={hashtags}
                  templates={templates}
                  preferences={preferences}
                  connectionStatus={connectionStatus}
                  onAddHashtag={handleAddHashtag}
                  onToggleHashtag={handleToggleHashtag}
                  onDeleteHashtag={handleDeleteHashtag}
                  onSaveTemplate={handleSaveTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                  onSavePreferences={handleSavePreferences}
                  onRestoreBackup={handleRestoreBackup}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Shared Compose Modal */}
      {composeState && (
        <ComposeModal
          lead={composeState.lead}
          templates={templates}
          preferences={preferences}
          connectionStatus={connectionStatus}
          mode={composeState.mode}
          initialSubject={composeState.initialSubject}
          initialBody={composeState.initialBody}
          incomingMessage={composeState.incomingMessage}
          onClose={() => setComposeState(null)}
          onSent={() => {
            void fetchBootstrap();
          }}
          onToast={showToast}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-md border px-4 py-3 text-sm shadow-lg ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-900'
              : toast.tone === 'error'
              ? 'border-red-200 bg-white text-red-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
