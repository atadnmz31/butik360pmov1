import React, { useMemo } from 'react';
import { ArrowRight, Mail, Search } from 'lucide-react';
import type {
  BoutiqueLead,
  ConnectionStatus,
  CustomerReply,
  NavSection,
  SentEmailLog,
} from '../types';
import {
  EMAIL_QUALITY_LABELS,
  formatDateTimeTR,
  LEAD_STATUS_LABELS,
  REPLY_SENTIMENT_LABELS,
} from '../utils/template';

interface OverviewPanelProps {
  leads: BoutiqueLead[];
  sentLogs: SentEmailLog[];
  replies: CustomerReply[];
  dailyLimit: number;
  connectionStatus: ConnectionStatus;
  onNavigate: (section: NavSection) => void;
  onComposeLead: (lead: BoutiqueLead) => void;
}

export const OverviewPanel: React.FC<OverviewPanelProps> = ({
  leads,
  sentLogs,
  replies,
  dailyLimit,
  connectionStatus,
  onNavigate,
  onComposeLead,
}) => {
  const stats = useMemo(() => {
    const highQuality = leads.filter((l) => l.emailQuality === 'high').length;
    const mediumQuality = leads.filter((l) => l.emailQuality === 'medium').length;
    const missingEmail = leads.filter((l) => l.emailQuality === 'missing').length;
    const withEmail = highQuality + mediumQuality;
    const sentCount = sentLogs.filter((s) => s.deliveryStatus !== 'failed').length;
    const today = new Date().toISOString().slice(0, 10);
    const todaySent = sentLogs.filter(
      (s) => s.sentAt.slice(0, 10) === today && s.deliveryStatus !== 'failed'
    ).length;
    const interestedReplies = replies.filter(
      (r) => r.sentiment === 'interested' || r.sentiment === 'info_requested'
    ).length;
    const unreadReplies = replies.filter((r) => !r.isRead).length;

    return {
      total: leads.length,
      highQuality,
      mediumQuality,
      missingEmail,
      withEmail,
      sentCount,
      todaySent,
      replyCount: replies.length,
      interestedReplies,
      unreadReplies,
    };
  }, [leads, sentLogs, replies]);

  const qualityLeads = useMemo(() => {
    return [...leads]
      .filter((l) => l.emailQuality !== 'missing')
      .sort((a, b) => {
        if (a.emailQuality !== b.emailQuality) {
          return a.emailQuality === 'high' ? -1 : 1;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 8);
  }, [leads]);

  const recentSent = sentLogs.slice(0, 5);
  const recentReplies = replies.slice(0, 4);

  const highPct = stats.total ? Math.round((stats.highQuality / stats.total) * 100) : 0;
  const medPct = stats.total ? Math.round((stats.mediumQuality / stats.total) * 100) : 0;
  const missPct = stats.total ? Math.max(0, 100 - highPct - medPct) : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
            Genel Bakış
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Butik360 için bulunan işletmelerin e-posta kalitesi, gönderim durumu ve gelen yanıtların özeti.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-slate-500 tabular-nums">
            SMTP: {connectionStatus.smtpConfigured ? 'Bağlı' : 'Yapılandırılmadı'} · IMAP:{' '}
            {connectionStatus.imapConfigured ? 'Bağlı' : 'Yapılandırılmadı'}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            Yeni İşletme Ara
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500">Toplam Butik</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.withEmail} tanesinde e-posta kayıtlı
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500">Kaliteli E-Posta</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-[#0F5132] tabular-nums">
            {stats.highQuality}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.mediumQuality} orta kalite · {stats.missingEmail} eksik
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500">Gönderilen Mesaj</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {stats.sentCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Bugün {stats.todaySent} / {dailyLimit} limit
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500">Gelen Yanıt</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {stats.replyCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.interestedReplies} ilgili / bilgi istedi · {stats.unreadReplies} okunmamış
          </p>
        </div>
      </div>

      {/* Email Quality Distribution Bar */}
      <section className="rounded-lg border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">E-Posta Kalite Dağılımı</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            Yüksek %{highPct} · Orta %{medPct} · Eksik %{missPct}
          </p>
        </div>
        <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          {stats.total > 0 ? (
            <>
              <div
                className="h-full bg-[#0F5132] transition-all"
                style={{ width: `${highPct}%` }}
                title={`Yüksek kalite: ${stats.highQuality}`}
              />
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${medPct}%` }}
                title={`Orta kalite: ${stats.mediumQuality}`}
              />
              <div
                className="h-full bg-slate-300 transition-all"
                style={{ width: `${missPct}%` }}
                title={`Eksik e-posta: ${stats.missingEmail}`}
              />
            </>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
          <span>Yüksek: Kurumsal alan adlı e-postalar (info@, iletisim@ vb.)</span>
          <span>Orta: Genel sağlayıcılar (@gmail.com, @hotmail.com vb.)</span>
          <span>Eksik: Henüz e-posta adresi bulunmayan adaylar</span>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Quality Email Leads Table */}
        <section className="rounded-lg border border-slate-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                İletişime Hazır Kaliteli E-Posta Listesi
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Doğrudan mesaj gönderilebilecek en güncel kayıtlar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:text-[#0b3e26] whitespace-nowrap"
            >
              Tümünü Gör
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {qualityLeads.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-700">
                Henüz kayıtlı butik işletmesi bulunmuyor.
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Instagram hashtag araştırması başlatarak potansiyel butiklerin açık e-posta
                adreslerini bulabilir ve doğrudan listeye ekleyebilirsiniz.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26]"
              >
                <Search className="h-3.5 w-3.5" />
                İşletme Bul Paneline Git
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                    <th className="px-6 py-2.5">İşletme</th>
                    <th className="px-4 py-2.5">E-Posta</th>
                    <th className="px-4 py-2.5">Kalite</th>
                    <th className="px-4 py-2.5">Durum</th>
                    <th className="px-6 py-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {qualityLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      className="h-11 transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-6 py-2.5">
                        <div className="font-medium text-slate-900">{lead.businessName}</div>
                        <div className="text-xs text-slate-500">
                          {[lead.instagramHandle, lead.city].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                        {lead.email}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium">
                        <span
                          className={
                            lead.emailQuality === 'high'
                              ? 'text-[#15803D]'
                              : 'text-[#B45309]'
                          }
                        >
                          {EMAIL_QUALITY_LABELS[lead.emailQuality]}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {LEAD_STATUS_LABELS[lead.status]}
                      </td>
                      <td className="px-6 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onComposeLead(lead)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:text-[#0b3e26] whitespace-nowrap"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Yaz
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Recent Replies & Sent Logs */}
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Son Yanıtlar</h2>
              <button
                type="button"
                onClick={() => onNavigate('replies')}
                className="text-xs font-medium text-[#0F5132] hover:text-[#0b3e26]"
              >
                Tümü
              </button>
            </div>
            {recentReplies.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                Henüz kayıtlı müşteri yanıtı yok.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentReplies.map((r) => (
                  <li key={r.id} className="px-5 py-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {r.businessName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeTR(r.receivedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {REPLY_SENTIMENT_LABELS[r.sentiment]} · {r.subject}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Son Gönderimler</h2>
              <button
                type="button"
                onClick={() => onNavigate('sent')}
                className="text-xs font-medium text-[#0F5132] hover:text-[#0b3e26]"
              >
                Tümü
              </button>
            </div>
            {recentSent.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                Henüz gönderilen e-posta kaydı yok.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentSent.map((log) => (
                  <li key={log.id} className="px-5 py-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {log.businessName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeTR(log.sentAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {log.deliveryStatus === 'sent'
                        ? 'Gönderildi'
                        : log.deliveryStatus === 'failed'
                        ? 'Başarısız'
                        : 'Kayıtlı'}{' '}
                      · {log.toEmail}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
