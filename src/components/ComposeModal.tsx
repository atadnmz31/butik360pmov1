import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Mail, Send, X } from 'lucide-react';
import type {
  BoutiqueLead,
  ConnectionStatus,
  EmailTemplate,
  SenderPreferences,
} from '../types';
import { renderEmailTemplate } from '../utils/template';

interface ComposeModalProps {
  lead: BoutiqueLead;
  templates: EmailTemplate[];
  preferences: SenderPreferences;
  connectionStatus: ConnectionStatus;
  initialSubject?: string;
  initialBody?: string;
  mode?: 'outreach' | 'reply';
  incomingMessage?: string;
  onClose: () => void;
  onSent: (result: { channel: 'smtp' | 'mailto' | 'manual'; deliveryStatus: string }) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ComposeModal: React.FC<ComposeModalProps> = ({
  lead,
  templates,
  preferences,
  connectionStatus,
  initialSubject,
  initialBody,
  mode = 'outreach',
  incomingMessage,
  onClose,
  onSent,
  onToast,
}) => {
  const defaultTemplate = templates.find((t) => t.isDefault) || templates[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    defaultTemplate?.id || ''
  );
  const [toEmail, setToEmail] = useState<string>(lead.email || '');
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [drafting, setDrafting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (initialSubject !== undefined || initialBody !== undefined) {
      setSubject(initialSubject || '');
      setBody(initialBody || '');
      return;
    }
    if (defaultTemplate) {
      const rendered = renderEmailTemplate(defaultTemplate, lead, preferences);
      setSubject(rendered.subject);
      setBody(rendered.body);
    }
  }, [defaultTemplate, initialBody, initialSubject, lead, preferences]);

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = templates.find((t) => t.id === templateId);
    if (tpl) {
      const rendered = renderEmailTemplate(tpl, lead, preferences);
      setSubject(rendered.subject);
      setBody(rendered.body);
      setError('');
    }
  };

  const handleAiDraft = async () => {
    setDrafting(true);
    setError('');
    try {
      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: lead.id,
          businessName: lead.businessName,
          instagramHandle: lead.instagramHandle,
          city: lead.city,
          category: lead.category,
          notes: lead.notes,
          mode,
          incomingMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Taslak oluşturulamadı.');
      if (data.subject) setSubject(data.subject);
      if (data.body) setBody(data.body);
      onToast('Mesaj taslağı işletmeye özel olarak güncellendi.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Taslak oluşturulamadı.';
      setError(msg);
    } finally {
      setDrafting(false);
    }
  };

  const sendViaApi = async (channel: 'smtp' | 'mailto' | 'manual') => {
    setError('');
    setSending(true);
    const tplName =
      mode === 'reply'
        ? 'Yanıt Mesajı'
        : templates.find((t) => t.id === selectedTemplateId)?.name || 'Özel Mesaj';
    try {
      const res = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: lead.id,
          businessName: lead.businessName,
          toEmail: toEmail.trim(),
          subject: subject.trim(),
          body: body.trim(),
          templateId: mode === 'reply' ? undefined : selectedTemplateId,
          templateName: tplName,
          channel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gönderim tamamlanamadı.');
      }
      if (channel === 'smtp') {
        onToast(`${lead.businessName} adresine e-posta gönderildi.`, 'success');
      } else {
        onToast(`${lead.businessName} için gönderim kaydı oluşturuldu.`, 'success');
      }
      onSent({ channel, deliveryStatus: data.log?.deliveryStatus || 'logged' });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gönderim başarısız.';
      setError(msg);
      onToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Konu: ${subject}\n\n${body}`);
      setCopied(true);
      onToast('Mesaj panoya kopyalandı.', 'info');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Kopyalama desteklenmiyor.', 'error');
    }
  };

  const mailtoHref = `mailto:${encodeURIComponent(toEmail.trim())}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="E-Posta Gönder"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900">
              {mode === 'reply' ? 'Müşteriye Yanıt Yaz' : 'Tanıtım E-Postası Gönder'}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {lead.businessName}
              {lead.instagramHandle ? ` · ${lead.instagramHandle}` : ''}
              {lead.city ? ` · ${lead.city}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                Alıcı E-Posta
              </label>
              <input
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="ornek@butik.com"
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
              />
            </div>

            {mode === 'outreach' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Mesaj Modeli
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleTemplateChange(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
                >
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Konu
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-600">
                Mesaj İçeriği
              </label>
              <button
                type="button"
                onClick={handleAiDraft}
                disabled={drafting || !connectionStatus.geminiConfigured}
                className="text-xs font-medium text-[#0F5132] transition-colors hover:text-[#0b3e26] disabled:cursor-not-allowed disabled:text-slate-400"
              >
                {drafting ? 'Hazırlanıyor...' : 'İşletmeye özel taslak yaz'}
              </button>
            </div>
            <textarea
              rows={9}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
            />
          </div>

          {!connectionStatus.smtpConfigured && (
            <p className="text-xs leading-relaxed text-slate-500">
              SMTP sunucusu henüz ortam değişkenlerine eklenmemiş. Aşağıdan mesajı doğrudan
              e-posta istemcinizde açıp gönderebilir ve Gönderilenler listesine kaydedebilirsiniz.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
            <a
              href={mailtoHref}
              onClick={() => {
                if (toEmail.trim()) {
                  void sendViaApi('mailto');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              E-Posta Uygulamasında Aç
            </a>
          </div>

          <div className="flex items-center gap-2">
            {!connectionStatus.smtpConfigured ? (
              <button
                type="button"
                disabled={sending || !toEmail.trim()}
                onClick={() => void sendViaApi('manual')}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                Gönderildi Olarak Kaydet
              </button>
            ) : (
              <button
                type="button"
                disabled={sending || !toEmail.trim()}
                onClick={() => void sendViaApi('smtp')}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                SMTP ile Gönder
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
