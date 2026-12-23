import React, { useRef, useState } from 'react';
import { Download, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import type {
  ConnectionStatus,
  EmailTemplate,
  SavedHashtag,
  SenderPreferences,
} from '../types';
import { formatDateTimeTR } from '../utils/template';

interface SettingsPanelProps {
  hashtags: SavedHashtag[];
  templates: EmailTemplate[];
  preferences: SenderPreferences;
  connectionStatus: ConnectionStatus;
  onAddHashtag: (tag: string, cityHint: string) => Promise<void>;
  onToggleHashtag: (id: string, active: boolean) => Promise<void>;
  onDeleteHashtag: (id: string) => Promise<void>;
  onSaveTemplate: (
    tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string }
  ) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onSavePreferences: (prefs: Partial<SenderPreferences>) => Promise<void>;
  onRestoreBackup: (jsonContent: string) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type SettingsTab = 'hashtags' | 'templates' | 'preferences' | 'connection';

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  hashtags,
  templates,
  preferences,
  connectionStatus,
  onAddHashtag,
  onToggleHashtag,
  onDeleteHashtag,
  onSaveTemplate,
  onDeleteTemplate,
  onSavePreferences,
  onRestoreBackup,
  onToast,
}) => {
  const [tab, setTab] = useState<SettingsTab>('hashtags');

  // Hashtag state
  const [newTag, setNewTag] = useState<string>('');
  const [newCityHint, setNewCityHint] = useState<string>('Türkiye Geneli');

  // Template state
  const [editingTplId, setEditingTplId] = useState<string>(templates[0]?.id || '');
  const activeTpl = templates.find((t) => t.id === editingTplId) || templates[0];
  const [tplName, setTplName] = useState<string>(activeTpl?.name || '');
  const [tplSubject, setTplSubject] = useState<string>(activeTpl?.subject || '');
  const [tplBody, setTplBody] = useState<string>(activeTpl?.body || '');
  const [tplDefault, setTplDefault] = useState<boolean>(activeTpl?.isDefault || false);
  const [isCreatingTpl, setIsCreatingTpl] = useState<boolean>(false);

  // Preferences state
  const [prefs, setPrefs] = useState<SenderPreferences>({ ...preferences });
  const [savingPrefs, setSavingPrefs] = useState<boolean>(false);

  // Connection verify
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyMessage, setVerifyMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectTemplate = (tpl: EmailTemplate) => {
    setIsCreatingTpl(false);
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplSubject(tpl.subject);
    setTplBody(tpl.body);
    setTplDefault(tpl.isDefault);
  };

  const startNewTemplate = () => {
    setIsCreatingTpl(true);
    setEditingTplId('');
    setTplName('');
    setTplSubject('');
    setTplBody('');
    setTplDefault(false);
  };

  const handleSaveTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplSubject.trim() || !tplBody.trim()) {
      onToast('Şablon adı, konu ve içerik gerekli.', 'error');
      return;
    }
    await onSaveTemplate({
      id: isCreatingTpl ? undefined : editingTplId,
      name: tplName.trim(),
      subject: tplSubject.trim(),
      body: tplBody.trim(),
      isDefault: tplDefault,
    });
    setIsCreatingTpl(false);
    onToast('Mesaj modeli kaydedildi.', 'success');
  };

  const handleAddTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTag.trim()) return;
    await onAddHashtag(newTag.trim(), newCityHint.trim());
    setNewTag('');
  };

  const handleSavePrefsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await onSavePreferences(prefs);
      onToast('Gönderim tercihleri kaydedildi.', 'success');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifying(true);
    setVerifyMessage(null);
    try {
      const res = await fetch('/api/email/verify', { method: 'POST' });
      const data = await res.json();
      setVerifyMessage({
        ok: Boolean(res.ok && data.ok),
        text: data.message || (res.ok ? 'Bağlantı başarılı.' : 'Bağlantı başarısız.'),
      });
    } catch {
      setVerifyMessage({ ok: false, text: 'Sunucuya ulaşılamadı.' });
    } finally {
      setVerifying(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await onRestoreBackup(text);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
          Ayarlar
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Instagram hashtag listesi, mesaj modelleri, gönderim tercihleri ve Render e-posta bağlantısı.
        </p>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 w-fit">
        {(
          [
            ['hashtags', 'Hashtagler'],
            ['templates', 'Mesaj Modelleri'],
            ['preferences', 'Gönderim Tercihleri'],
            ['connection', 'E-Posta ve Yedek'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. Hashtags Tab */}
      {tab === 'hashtags' && (
        <section className="rounded-lg border border-slate-200 bg-white">
          <form
            onSubmit={(e) => void handleAddTagSubmit(e)}
            className="flex flex-col gap-3 border-b border-slate-200 p-6 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Yeni Hashtag
              </label>
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="#kayseributik"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div className="sm:w-52">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Şehir İpucu
              </label>
              <input
                type="text"
                value={newCityHint}
                onChange={(e) => setNewCityHint(e.target.value)}
                placeholder="Türkiye Geneli"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Ekle
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="px-6 py-2.5">Hashtag</th>
                  <th className="px-4 py-2.5">Şehir</th>
                  <th className="px-4 py-2.5">Bulunan</th>
                  <th className="px-4 py-2.5">Son Arama</th>
                  <th className="px-4 py-2.5">Durum</th>
                  <th className="px-6 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {hashtags.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900">
                      {h.tag}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{h.cityHint}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {h.foundCount}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateTimeTR(h.lastSearchedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void onToggleHashtag(h.id, !h.active)}
                        className={`text-xs font-medium ${
                          h.active ? 'text-[#15803D]' : 'text-slate-400'
                        }`}
                      >
                        {h.active ? 'Aktif' : 'Pasif'}
                      </button>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteHashtag(h.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2. Templates Tab */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Kayıtlı Modeller</h2>
              <button
                type="button"
                onClick={startNewTemplate}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:text-[#0b3e26]"
              >
                <Plus className="h-3.5 w-3.5" />
                Yeni Model
              </button>
            </div>
            <ul className="divide-y divide-slate-100">
              {templates.map((tpl) => (
                <li key={tpl.id}>
                  <button
                    type="button"
                    onClick={() => selectTemplate(tpl)}
                    className={`block w-full px-5 py-3.5 text-left transition-colors ${
                      !isCreatingTpl && tpl.id === editingTplId
                        ? 'bg-slate-50'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {tpl.name}
                      </span>
                      {tpl.isDefault && (
                        <span className="text-[11px] font-medium text-[#0F5132] shrink-0">
                          Varsayılan
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{tpl.subject}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={(e) => void handleSaveTemplateSubmit(e)}
            className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                {isCreatingTpl ? 'Yeni Mesaj Modeli' : 'Mesaj Modelini Düzenle'}
              </h2>
              {!isCreatingTpl && templates.length > 1 && editingTplId && (
                <button
                  type="button"
                  onClick={() => void onDeleteTemplate(editingTplId)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Sil
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Model Adı</label>
              <input
                type="text"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Örn. İlk Tanıtım"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Konu Satırı</label>
              <input
                type="text"
                required
                value={tplSubject}
                onChange={(e) => setTplSubject(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">İçerik</label>
              <textarea
                rows={10}
                required
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-[#0F5132]"
              />
              <p className="mt-2 font-mono text-[11px] text-slate-500">
                Değişkenler: {'{isletme_adi}'} · {'{instagram}'} · {'{sehir}'} · {'{kategori}'} ·{' '}
                {'{site_linki}'} · {'{imza}'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={tplDefault}
                  onChange={(e) => setTplDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
                />
                Varsayılan mesaj modeli olarak kullan
              </label>

              <button
                type="submit"
                className="rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26]"
              >
                Modeli Kaydet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. Sender Preferences Tab */}
      {tab === 'preferences' && (
        <form
          onSubmit={(e) => void handleSavePrefsSubmit(e)}
          className="rounded-lg border border-slate-200 bg-white p-6"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Gönderen Bilgileri ve Otomasyon Limitleri
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Bu bilgiler mesaj şablonlarında ve toplu gönderim sırasında kullanılır.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Gönderen Adı</label>
              <input
                type="text"
                value={prefs.senderName}
                onChange={(e) => setPrefs({ ...prefs, senderName: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Marka / Firma</label>
              <input
                type="text"
                value={prefs.companyName}
                onChange={(e) => setPrefs({ ...prefs, companyName: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Web Sitesi Linki
              </label>
              <input
                type="text"
                value={prefs.websiteUrl}
                onChange={(e) => setPrefs({ ...prefs, websiteUrl: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Yanıt Adresi (Reply-To)
              </label>
              <input
                type="email"
                value={prefs.replyToEmail}
                onChange={(e) => setPrefs({ ...prefs, replyToEmail: e.target.value })}
                placeholder="iletisim@butik360.com"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Telefon</label>
              <input
                type="text"
                value={prefs.phone}
                onChange={(e) => setPrefs({ ...prefs, phone: e.target.value })}
                placeholder="05xx xxx xx xx"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Günlük Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={prefs.dailyLimit}
                  onChange={(e) =>
                    setPrefs({ ...prefs, dailyLimit: Number(e.target.value) || 25 })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Bekleme (sn)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={prefs.sendDelaySeconds}
                  onChange={(e) =>
                    setPrefs({ ...prefs, sendDelaySeconds: Number(e.target.value) || 10 })
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                E-Posta İmzası
              </label>
              <textarea
                rows={4}
                value={prefs.signature}
                onChange={(e) => setPrefs({ ...prefs, signature: e.target.value })}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={prefs.autoStopOnReply}
                onChange={(e) =>
                  setPrefs({ ...prefs, autoStopOnReply: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
              />
              Yanıt veren işletmeye otomatik tekrar gönderim yapma
            </label>

            <button
              type="submit"
              disabled={savingPrefs}
              className="rounded-md bg-[#0F5132] px-5 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] disabled:opacity-50"
            >
              {savingPrefs ? 'Kaydediliyor...' : 'Tercihleri Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* 4. Connection & Backup Tab */}
      {tab === 'connection' && (
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  SMTP ve IMAP Bağlantı Durumu
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Güvenlik için e-posta şifreleri yalnızca sunucu ortam değişkenlerinde (.env / Render Environment) tutulur.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleVerifySmtp()}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                {verifying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                SMTP Bağlantısını Test Et
              </button>
            </div>

            <div className="mt-5 divide-y divide-slate-100 rounded-md border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-medium text-slate-700">Giden E-Posta (SMTP)</span>
                <span
                  className={`text-xs font-medium ${
                    connectionStatus.smtpConfigured ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  {connectionStatus.smtpConfigured
                    ? `Bağlı · ${connectionStatus.smtpHost} · ${connectionStatus.smtpUserMasked}`
                    : 'Tanımlanmadı'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-medium text-slate-700">Gelen Yanıtlar (IMAP)</span>
                <span
                  className={`text-xs font-medium ${
                    connectionStatus.imapConfigured ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  {connectionStatus.imapConfigured
                    ? `Bağlı · ${connectionStatus.imapHost} · ${connectionStatus.imapUserMasked}`
                    : 'Tanımlanmadı'}
                </span>
              </div>
            </div>

            {verifyMessage && (
              <p
                className={`mt-3 text-xs font-medium ${
                  verifyMessage.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {verifyMessage.text}
              </p>
            )}

            <div className="mt-5 rounded-md bg-slate-50 px-4 py-4">
              <p className="text-xs font-medium text-slate-700">
                Render.com Environment Variables Rehberi (Gmail örneği)
              </p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-600">
{`SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=sizinadresiniz@gmail.com
SMTP_PASS=gmail_uygulama_sifresi
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=sizinadresiniz@gmail.com
IMAP_PASS=gmail_uygulama_sifresi`}
              </pre>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">Veri Yedekleme ve Geri Yükleme</h2>
            <p className="mt-1 text-xs text-slate-500">
              Render ücretsiz planlarda sunucu yeniden başladığında yerel dosya sıfırlanabilir.
              Tüm butik listenizi, gönderilenleri, yanıtları ve şablonları tek tıkla JSON olarak yedekleyip geri yükleyebilirsiniz.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href="/api/backup"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Yedek İndir (.json)
              </a>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleRestoreFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Yedekten Geri Yükle
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
