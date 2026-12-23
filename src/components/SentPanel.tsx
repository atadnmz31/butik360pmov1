import React, { useMemo, useState } from 'react';
import { Eye, Mail, Search, X } from 'lucide-react';
import type { BoutiqueLead, SentEmailLog } from '../types';
import { formatDateTimeTR } from '../utils/template';

interface SentPanelProps {
  sentLogs: SentEmailLog[];
  leads: BoutiqueLead[];
  onFollowUp: (lead: BoutiqueLead) => void;
}

export const SentPanel: React.FC<SentPanelProps> = ({
  sentLogs,
  leads,
  onFollowUp,
}) => {
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'logged' | 'failed'>('all');
  const [activeLog, setActiveLog] = useState<SentEmailLog | null>(null);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return sentLogs.filter((log) => {
      if (statusFilter !== 'all' && log.deliveryStatus !== statusFilter) return false;
      if (!q) return true;
      return [log.businessName, log.toEmail, log.subject, log.templateName]
        .join(' ')
        .toLocaleLowerCase('tr-TR')
        .includes(q);
    });
  }, [sentLogs, search, statusFilter]);

  const handleFollowUpClick = (log: SentEmailLog) => {
    const existingLead =
      leads.find((l) => l.id === log.leadId) ||
      leads.find((l) => l.email.toLowerCase() === log.toEmail.toLowerCase());
    if (existingLead) {
      onFollowUp(existingLead);
      return;
    }
    onFollowUp({
      id: '',
      businessName: log.businessName,
      instagramHandle: '',
      email: log.toEmail,
      emailQuality: 'medium',
      emailSource: '',
      city: '',
      category: 'Butik Giyim',
      website: '',
      phone: '',
      sourceHashtag: '',
      notes: '',
      status: 'sent',
      createdAt: log.sentAt,
    });
  };

  const deliveryLabel = (status: SentEmailLog['deliveryStatus']) => {
    if (status === 'sent') return 'Gönderildi (SMTP)';
    if (status === 'failed') return 'Başarısız';
    return 'Kayıtlı (Manuel/İstemci)';
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
          Gönderilenler
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Hangi işletmeye, ne zaman, hangi mesaj modelinin gönderildiğinin kronolojik kaydı.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="İşletme, alıcı e-posta veya konu ara..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#0F5132]"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
          {(
            [
              ['all', 'Tümü'],
              ['sent', 'SMTP'],
              ['logged', 'Kayıtlı'],
              ['failed', 'Başarısız'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        {sentLogs.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-700">
              Henüz gönderilen e-posta kaydı yok.
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Potansiyel Müşteriler listesinden bir butiğe mesaj gönderdiğinizde tarih ve saat
              bilgisiyle burada listelenir.
            </p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Filtreye uygun gönderim kaydı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="px-6 py-2.5">Tarih / Saat</th>
                  <th className="px-4 py-2.5">İşletme / Alıcı</th>
                  <th className="px-4 py-2.5">Konu &amp; Model</th>
                  <th className="px-4 py-2.5">Durum</th>
                  <th className="px-6 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTimeTR(log.sentAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{log.businessName}</div>
                      <div className="font-mono text-xs text-slate-500">{log.toEmail}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-xs truncate text-slate-800">{log.subject}</div>
                      <div className="text-xs text-slate-500">{log.templateName}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          log.deliveryStatus === 'sent'
                            ? 'text-[#15803D]'
                            : log.deliveryStatus === 'failed'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                        }
                      >
                        {deliveryLabel(log.deliveryStatus)}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveLog(log)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          İncele
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFollowUpClick(log)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:text-[#0b3e26] whitespace-nowrap"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Takip Yaz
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

      {activeLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {activeLog.subject}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeLog.businessName} · {activeLog.toEmail} ·{' '}
                  {formatDateTimeTR(activeLog.sentAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLog(null)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 px-6 py-5">
              {activeLog.errorMessage && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  Hata: {activeLog.errorMessage}
                </div>
              )}
              <div className="whitespace-pre-wrap rounded-md border border-slate-100 bg-slate-50 px-4 py-4 text-sm leading-relaxed text-slate-800">
                {activeLog.body}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setActiveLog(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeLog;
                  setActiveLog(null);
                  handleFollowUpClick(target);
                }}
                className="rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26]"
              >
                Takip Mesajı Yaz
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
