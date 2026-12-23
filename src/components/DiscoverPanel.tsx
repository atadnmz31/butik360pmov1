import React, { useState } from 'react';
import { ExternalLink, Loader2, Plus, Search, UserPlus } from 'lucide-react';
import type {
  BoutiqueLead,
  DiscoveryCandidate,
  DiscoverySource,
  SavedHashtag,
} from '../types';
import {
  classifyEmailQuality,
  EMAIL_QUALITY_LABELS,
  formatSafeUrl,
  isSafeHttpUrl,
  normalizeHashtag,
  normalizeInstagramHandle,
} from '../utils/template';

interface DiscoverPanelProps {
  hashtags: SavedHashtag[];
  geminiConfigured: boolean;
  onAddLeads: (leads: Partial<BoutiqueLead>[]) => Promise<{ addedCount: number; skippedDuplicates: number }>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const DiscoverPanel: React.FC<DiscoverPanelProps> = ({
  hashtags,
  geminiConfigured,
  onAddLeads,
  onToast,
}) => {
  const [hashtag, setHashtag] = useState<string>(hashtags.find((h) => h.active)?.tag || '#istanbulbutik');
  const [city, setCity] = useState<string>('');
  const [category, setCategory] = useState<string>('Kadın Giyim');
  const [count, setCount] = useState<number>(8);
  const [searching, setSearching] = useState<boolean>(false);
  const [results, setResults] = useState<DiscoveryCandidate[]>([]);
  const [sources, setSources] = useState<DiscoverySource[]>([]);
  const [summary, setSummary] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [savingBatch, setSavingBatch] = useState<boolean>(false);

  // Manual quick-add form
  const [manualOpen, setManualOpen] = useState<boolean>(false);
  const [mName, setMName] = useState<string>('');
  const [mIg, setMIg] = useState<string>('');
  const [mEmail, setMEmail] = useState<string>('');
  const [mCity, setMCity] = useState<string>('');
  const [mCategory, setMCategory] = useState<string>('Kadın Giyim');
  const [mPhone, setMPhone] = useState<string>('');
  const [mWebsite, setMWebsite] = useState<string>('');
  const [mNotes, setMNotes] = useState<string>('');
  const [addingManual, setAddingManual] = useState<boolean>(false);

  const handleSearch = async (e?: React.FormEvent, overrideTag?: string) => {
    if (e) e.preventDefault();
    const targetTag = normalizeHashtag(overrideTag || hashtag);
    if (!targetTag) {
      setError('Lütfen aranacak bir hashtag yazın.');
      return;
    }
    setHashtag(targetTag);
    setSearching(true);
    setError('');
    setSummary('');
    setSelectedIndices(new Set());

    try {
      const res = await fetch('/api/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hashtag: targetTag,
          city: city.trim(),
          category: category.trim(),
          count,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Araştırma tamamlanamadı.');
      }
      const list: DiscoveryCandidate[] = Array.isArray(data.candidates)
        ? data.candidates
        : [];
      setResults(list);
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setSummary(data.summary || '');
      // Pre-select candidates that have a valid email
      const preSelected = new Set<number>();
      list.forEach((c, i) => {
        if (c.emailQuality !== 'missing') preSelected.add(i);
      });
      setSelectedIndices(preSelected.size > 0 ? preSelected : new Set(list.map((_, i) => i)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Arama başarısız oldu.';
      setError(msg);
      onToast(msg, 'error');
    } finally {
      setSearching(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIndices.size === results.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(results.map((_, i) => i)));
    }
  };

  const handleSaveSelected = async () => {
    const picked = results.filter((_, idx) => selectedIndices.has(idx));
    if (picked.length === 0) return;
    setSavingBatch(true);
    try {
      const { addedCount, skippedDuplicates } = await onAddLeads(picked);
      if (addedCount > 0) {
        onToast(
          `${addedCount} işletme Potansiyel Müşteriler listesine eklendi${
            skippedDuplicates > 0 ? ` (${skippedDuplicates} kayıt zaten vardı)` : ''
          }.`,
          'success'
        );
      } else {
        onToast('Seçili işletmeler zaten listede kayıtlı.', 'info');
      }
    } finally {
      setSavingBatch(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim()) {
      onToast('İşletme adı gerekli.', 'error');
      return;
    }
    setAddingManual(true);
    try {
      const emailQuality = classifyEmailQuality(mEmail);
      const { addedCount, skippedDuplicates } = await onAddLeads([
        {
          businessName: mName.trim(),
          instagramHandle: normalizeInstagramHandle(mIg),
          email: emailQuality === 'missing' ? '' : mEmail.trim().toLowerCase(),
          emailSource: mEmail.trim() ? 'Manuel eklendi' : '',
          city: mCity.trim(),
          category: mCategory.trim(),
          phone: mPhone.trim(),
          website: mWebsite.trim(),
          sourceHashtag: normalizeHashtag(hashtag),
          notes: mNotes.trim(),
          status: 'new',
        },
      ]);
      if (addedCount > 0) {
        onToast(`${mName.trim()} listeye eklendi.`, 'success');
        setMName('');
        setMIg('');
        setMEmail('');
        setMCity('');
        setMPhone('');
        setMWebsite('');
        setMNotes('');
        setManualOpen(false);
      } else if (skippedDuplicates > 0) {
        onToast('Bu işletme zaten kayıtlı.', 'info');
      }
    } finally {
      setAddingManual(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
            İşletme Bul
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Instagram hashtag&apos;leri ve web kaynakları üzerinden potansiyel butik işletmelerini ve açık e-posta bilgilerini araştırın.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setManualOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Manuel İşletme Ekle
        </button>
      </div>

      {/* Quick Manual Add */}
      {manualOpen && (
        <form
          onSubmit={handleManualAdd}
          className="rounded-lg border border-slate-200 bg-white p-6"
        >
          <h2 className="text-sm font-semibold text-slate-900">Yeni Butik Kaydı</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">İşletme Adı *</label>
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Örn. Moda Vera Butik"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Instagram Hesabı</label>
              <input
                type="text"
                value={mIg}
                onChange={(e) => setMIg(e.target.value)}
                placeholder="@modaverabutik"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">E-Posta</label>
              <input
                type="email"
                value={mEmail}
                onChange={(e) => setMEmail(e.target.value)}
                placeholder="info@modavera.com"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Şehir</label>
              <input
                type="text"
                value={mCity}
                onChange={(e) => setMCity(e.target.value)}
                placeholder="İstanbul"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Kategori</label>
              <input
                type="text"
                value={mCategory}
                onChange={(e) => setMCategory(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Telefon</label>
              <input
                type="text"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                placeholder="05xx xxx xx xx"
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Web Sitesi</label>
              <input
                type="text"
                value={mWebsite}
                onChange={(e) => setMWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Kısa Not</label>
              <input
                type="text"
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                placeholder="Instagram DM ile sipariş alıyor"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={addingManual}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b3e26] disabled:opacity-50"
            >
              {addingManual ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              Listeye Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Search Form */}
      <form
        onSubmit={(e) => void handleSearch(e)}
        className="rounded-lg border border-slate-200 bg-white p-6"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Instagram Hashtag
            </label>
            <input
              type="text"
              value={hashtag}
              onChange={(e) => setHashtag(e.target.value)}
              placeholder="#istanbulbutik"
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Şehir (Opsiyonel)
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="İstanbul, Bursa, İzmir..."
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0F5132] focus:ring-2 focus:ring-[#0F5132]/15"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Kategori
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0F5132]"
            >
              <option value="Kadın Giyim">Kadın Giyim</option>
              <option value="Tesettür">Tesettür</option>
              <option value="Karma Butik">Karma Butik</option>
              <option value="Erkek Giyim">Erkek Giyim</option>
              <option value="Aksesuar ve Takı">Aksesuar ve Takı</option>
              <option value="Ayakkabı ve Çanta">Ayakkabı ve Çanta</option>
            </select>
          </div>
          <div className="md:col-span-1">
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Adet
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-[#0F5132]"
            >
              <option value={5}>5</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={15}>15</option>
            </select>
          </div>
          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={searching || !geminiConfigured}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0b3e26] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {searching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Aranıyor...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Araştır
                </>
              )}
            </button>
          </div>
        </div>

        {/* Saved Hashtags Quick Select */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <span className="mr-1 text-xs font-medium text-slate-500">Kayıtlı hashtag&apos;ler:</span>
          {hashtags.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => {
                setHashtag(h.tag);
                if (h.cityHint && h.cityHint !== 'Türkiye Geneli') setCity(h.cityHint);
              }}
              className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap ${
                normalizeHashtag(hashtag) === normalizeHashtag(h.tag)
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {h.tag}
            </button>
          ))}
        </div>

        {!geminiConfigured && (
          <p className="mt-3 text-xs text-amber-800">
            Canlı web araştırması için sunucuda GEMINI_API_KEY tanımlı olmalıdır. Yine de yukarıdaki
            &quot;Manuel İşletme Ekle&quot; butonuyla kayıt ekleyebilirsiniz.
          </p>
        )}
      </form>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Results Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Araştırma Sonuçları</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {searching
                ? 'Kamuya açık Instagram ve web sayfaları taranıyor...'
                : summary || 'Henüz araştırma yapılmadı. Bir hashtag seçip Araştır butonuna tıklayın.'}
            </p>
          </div>
          {results.length > 0 && (
            <button
              type="button"
              onClick={() => void handleSaveSelected()}
              disabled={savingBatch || selectedIndices.size === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5132] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0b3e26] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {savingBatch ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              Seçilenleri Listeye Ekle ({selectedIndices.size})
            </button>
          )}
        </div>

        {searching ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex h-12 items-center gap-4 px-6">
                <div className="h-4 w-4 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-32 animate-pulse rounded bg-slate-100" />
                <div className="h-3.5 w-48 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            Yukarıdaki alandan hashtag araması başlatarak butik adaylarını burada görebilirsiniz.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="w-10 px-6 py-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIndices.size === results.length && results.length > 0}
                      onChange={toggleAll}
                      aria-label="Tümünü seç"
                      className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
                    />
                  </th>
                  <th className="px-3 py-2.5">İşletme Adı</th>
                  <th className="px-3 py-2.5">Instagram</th>
                  <th className="px-3 py-2.5">E-Posta</th>
                  <th className="px-3 py-2.5">Kalite</th>
                  <th className="px-3 py-2.5">Şehir / Kategori</th>
                  <th className="px-6 py-2.5">Kaynak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {results.map((item, idx) => (
                  <tr
                    key={`${item.businessName}-${idx}`}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-6 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIndices.has(idx)}
                        onChange={() => toggleIndex(idx)}
                        aria-label={`${item.businessName} seç`}
                        className="h-4 w-4 rounded border-slate-300 accent-[#0F5132]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">{item.businessName}</div>
                      {item.notes && (
                        <div className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                          {item.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700">
                      {item.instagramHandle ? (
                        <a
                          href={`https://instagram.com/${item.instagramHandle.replace(/^@/, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-[#0F5132] hover:underline"
                        >
                          {item.instagramHandle}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700">
                      {item.email || 'Bulunamadı'}
                    </td>
                    <td className="px-3 py-3 text-xs font-medium">
                      <span
                        className={
                          item.emailQuality === 'high'
                            ? 'text-[#15803D]'
                            : item.emailQuality === 'medium'
                            ? 'text-[#B45309]'
                            : 'text-slate-400'
                        }
                      >
                        {EMAIL_QUALITY_LABELS[item.emailQuality]}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      {[item.city, item.category].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-6 py-3 text-xs">
                      {item.website && isSafeHttpUrl(item.website) ? (
                        <a
                          href={formatSafeUrl(item.website)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F5132] hover:underline"
                        >
                          Site
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : item.emailSource && isSafeHttpUrl(item.emailSource) ? (
                        <a
                          href={formatSafeUrl(item.emailSource)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F5132] hover:underline"
                        >
                          Kaynak
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sources.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50/50 px-6 py-4">
            <p className="mb-2 text-xs font-medium text-slate-600">Doğrulanan Web Kaynakları</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {sources.slice(0, 10).map((src) => (
                <a
                  key={src.url}
                  href={formatSafeUrl(src.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-[260px] items-center gap-1 truncate text-[#0F5132] hover:underline"
                >
                  <span className="truncate">{src.title || src.url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
