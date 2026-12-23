import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Pencil,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BoutiqueLead,
  ConnectionStatus,
  EmailQuality,
  EmailTemplate,
  LeadStatus,
  NavSection,
  SenderPreferences,
} from '../types';
import {
  csvEscape,
  EMAIL_QUALITY_LABELS,
  formatDateTimeTR,
  formatSafeUrl,
  isSafeHttpUrl,
  LEAD_STATUS_LABELS,
  renderEmailTemplate,
} from '../utils/template';

interface LeadsPanelProps {
  leads: BoutiqueLead[];
  templates: EmailTemplate[];
  preferences: SenderPreferences;
  connectionStatus: ConnectionStatus;
  onUpdateLead: (id: string, patch: Partial<BoutiqueLead>) => Promise<void>;
  onDeleteLead: (id: string) => Promise<void>;
  onComposeLead: (lead: BoutiqueLead) => void;
  onBatchSent: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const LeadsPanel: React.FC<LeadsPanelProps> = ({
  leads,
  templates,
  preferences,
  connectionStatus,
  onUpdateLead,
  onDeleteLead,
  onComposeLead,
  onBatchSent,
  onNavigate,
  onToast,
}) => {
  const [search, setSearch] = useState<string>('');
  const [qualityFilter, setQualityFilter] = useState<'all' | EmailQuality>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingLead, setEditingLead] = useState<BoutiqueLead | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [batchSending, setBatchSending] = useState<boolean>(false);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return leads.filter((lead) => {
      if (qualityFilter !== 'all' && lead.emailQuality !== qualityFilter) return false;
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (!q) return true;
      return [
        lead.businessName,
        lead.instagramHandle,
        lead.email,
        lead.city,
        lead.category,
        lead.sourceHashtag,
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR')
        .includes(q);
    });
  }, [leads, search, qualityFilter, statusFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (
      filteredLeads.length > 0 &&
      filteredLeads.every((l) => selectedIds.has(l.id))
    ) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLeads.map((l) => l.id)));
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'İşletme Adı',
      'Instagram',
      'E-Posta',
      'E-Posta Kalitesi',
      'Şehir',
      'Kategori',
      'Telefon',
      'Web Sitesi',
      'Kaynak Hashtag',
      'Durum',
      'Son İletişim',
      'Notlar',
    ];
    const rows = filteredLeads.map((l) => [
      csvEscape(l.businessName),
      csvEscape(l.instagramHandle),
      csvEscape(l.email),
      csvEscape(EMAIL_QUALITY_LABELS[l.emailQuality]),
      csvEscape(l.city),
      csvEscape(l.category),
      csvEscape(l.phone),
      csvEscape(l.website),
      csvEscape(l.sourceHashtag),
      csvEscape(LEAD_STATUS_LABELS[l.status]),
      csvEscape(formatDateTimeTR(l.lastContactedAt)),
      csvEscape(l.notes),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `butik360-potansiyel-musteriler-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`${filteredLeads.length} kayıt CSV olarak indirildi.`, 'success');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    setSavingEdit(true);
    try {
      await onUpdateLead(editingLead.id, {
        businessName: editingLead.businessName,
        instagramHandle: editingLead.instagramHandle,
        email: editingLead.email,
        city: editingLead.city,
        category: editingLead.category,
        phone: editingLead.phone,
        website: editingLead.website,
        notes: editingLead.notes,
        status: editingLead.status,
      });
      setEditingLead(null);
      onToast('İşletme bilgileri güncellendi.', 'success');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleBatchSend = async () => {
    const targetLeads = leads.filter(
      (l) => selectedIds.has(l.id) && l.emailQuality !== 'missing'
    );
    if (targetLeads.length === 0) {
      onToast('Seçili işletmeler arasında geçerli e-posta adresi bulunamadı.', 'error');
      return;
    }
    if (!connectionStatus.smtpConfigured) {
      onToast(
        'Toplu otomatik gönderim için SMTP ayarlarını tanımlayın veya tekli "Yaz" butonunu kullanın.',
        'info'
      );
      return;
    }

    const defaultTpl = templates.find((t) => t.isDefault) || templates[0];
    if (!defaultTpl) return;

    setBatchSending(true);
    let sentOk = 0;
    let failed = 0;
    for (const lead of targetLeads) {
      const rendered = renderEmailTemplate(defaultTpl, lead, preferences);
      try {
        const res = await fetch('/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            leadId: lead.id,
            businessName: lead.businessName,
            toEmail: lead.email,
            subject: rendered.subject,
            body: rendered.body,
            templateId: defaultTpl.id,
            templateName: defaultTpl.name,
            channel: 'smtp',
          }),
        });
        if (res.ok) sentOk += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
      if (preferences.sendDelaySeconds > 0 && targetLeads.length > 1) {
        await new Promise((r) => setTimeout(r, Math.min(preferences.sendDelaySeconds, 5) * 1000));
      }
    }
    setBatchSending(false);
    setSelectedIds(new Set());
    await onBatchSent();
    onToast(
      `Toplu gönderim tamamlandı: ${sentOk} başarılı${failed > 0 ? `, ${failed} başarısız` : ''}.`,
      failed > 0 ? 'info' : 'success'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
            Potansiyel Müşteriler
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bulunan tüm butik işletmelerinin listesi, e-posta kalitesi ve iletişim durumları.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLeads.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            CSV İndir
          </button>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => void handleBatchSend()}
              disabled={batchSending}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] disabled:opacity-50 whitespace-nowrap"
            >
              {batchSending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Seçilenlere Gönder ({selectedIds.size})
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="İşletme adı, Instagram, e-posta veya şehir ara..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
            {(
              [
                ['all', 'Tümü'],
                ['high', 'Yüksek'],
                ['medium', 'Orta'],
                ['missing', 'Eksik'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQualityFilter(key)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  qualityFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | LeadStatus)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#0F5132]"
          >
            <option value="all">Tüm Durumlar</option>
            <option value="new">Yeni</option>
            <option value="queued">Sırada</option>
            <option value="sent">Gönderildi</option>
            <option value="replied">Yanıtladı</option>
            <option value="not_interested">İlgilenmiyor</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        {leads.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-700">
              Potansiyel müşteri listeniz şu an boş.
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              İşletme Bul panelinden hashtag araştırması yapabilir veya manuel olarak butik
              ekleyebilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26]"
            >
              <Search className="h-3.5 w-3.5" />
              İşletme Bul
            </button>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Arama veya filtre kriterlerine uygun işletme bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="w-10 px-5 py-2.5">
                    <input
                      type="checkbox"
                      checked={
                        filteredLeads.length > 0 &&
                        filteredLeads.every((l) => selectedIds.has(l.id))
                      }
                      onChange={toggleAllVisible}
                      aria-label="Tümünü seç"
                      className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
                    />
                  </th>
                  <th className="px-3 py-2.5">İşletme</th>
                  <th className="px-3 py-2.5">E-Posta</th>
                  <th className="px-3 py-2.5">Kalite</th>
                  <th className="px-3 py-2.5">Kaynak</th>
                  <th className="px-3 py-2.5">Durum</th>
                  <th className="px-5 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                        aria-label={`${lead.businessName} seç`}
                        className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">{lead.businessName}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {[lead.instagramHandle, lead.city, lead.category]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700">
                      {lead.email || '—'}
                    </td>
                    <td className="px-3 py-3 text-xs font-medium">
                      <span
                        className={
                          lead.emailQuality === 'high'
                            ? 'text-[#15803D]'
                            : lead.emailQuality === 'medium'
                            ? 'text-[#B45309]'
                            : 'text-slate-400'
                        }
                      >
                        {EMAIL_QUALITY_LABELS[lead.emailQuality]}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-500">
                      {lead.sourceHashtag || '—'}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700">
                      {LEAD_STATUS_LABELS[lead.status]}
                      {lead.lastContactedAt ? (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatDateTimeTR(lead.lastContactedAt)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {lead.website && isSafeHttpUrl(lead.website) && (
                          <a
                            href={formatSafeUrl(lead.website)}
                            target="_blank"
                            rel="noreferrer"
                            title="Web sitesini aç"
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onComposeLead(lead)}
                          disabled={!lead.email}
                          title={lead.email ? 'E-posta yaz' : 'E-posta adresi eksik'}
                          className="rounded p-1.5 text-[#0F5132] transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLead({ ...lead })}
                          title="Düzenle"
                          className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteLead(lead.id)}
                          title="Sil"
                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Modal */}
      {editingLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">İşletme Bilgilerini Düzenle</h2>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">İşletme Adı</label>
                <input
                  type="text"
                  required
                  value={editingLead.businessName}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, businessName: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Instagram</label>
                <input
                  type="text"
                  value={editingLead.instagramHandle}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, instagramHandle: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">E-Posta</label>
                <input
                  type="email"
                  value={editingLead.email}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, email: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Şehir</label>
                <input
                  type="text"
                  value={editingLead.city}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, city: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Kategori</label>
                <input
                  type="text"
                  value={editingLead.category}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, category: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Telefon</label>
                <input
                  type="text"
                  value={editingLead.phone}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, phone: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Durum</label>
                <select
                  value={editingLead.status}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, status: e.target.value as LeadStatus })
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                >
                  <option value="new">Yeni</option>
                  <option value="queued">Sırada</option>
                  <option value="sent">Gönderildi</option>
                  <option value="replied">Yanıtladı</option>
                  <option value="not_interested">İlgilenmiyor</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Web Sitesi</label>
                <input
                  type="text"
                  value={editingLead.website}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, website: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Notlar</label>
                <textarea
                  rows={3}
                  value={editingLead.notes}
                  onChange={(e) =>
                    setEditingLead({ ...editingLead, notes: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] disabled:opacity-50"
              >
                {savingEdit ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
