import { GoogleGenAI } from '@google/genai';
import type {
  BoutiqueLead,
  DiscoveryCandidate,
  DiscoverySource,
  SenderPreferences,
} from '../src/types';
import {
  classifyEmailQuality,
  normalizeHashtag,
  normalizeInstagramHandle,
} from '../src/utils/template';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY yapılandırılmamış. Ayarlar > Gizli Anahtarlar panelinden ekleyin.'
    );
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function extractCitations(steps: unknown): DiscoverySource[] {
  const sourcesMap = new Map<string, DiscoverySource>();
  if (!Array.isArray(steps)) return [];

  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown[] }).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          const annotations = (block as { annotations?: unknown[] }).annotations;
          if (!Array.isArray(annotations)) continue;
          for (const ann of annotations) {
            if (
              ann &&
              typeof ann === 'object' &&
              (ann as { type?: string }).type === 'url_citation' &&
              typeof (ann as { url?: string }).url === 'string'
            ) {
              const url = (ann as { url: string }).url;
              if (!sourcesMap.has(url)) {
                sourcesMap.set(url, {
                  url,
                  title:
                    typeof (ann as { title?: string }).title === 'string'
                      ? (ann as { title: string }).title
                      : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(sourcesMap.values());
}

function extractJsonArray(text: string): unknown[] {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const startIdx = candidate.indexOf('[');
  const endIdx = candidate.lastIndexOf(']');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return [];
  }
  try {
    const parsed = JSON.parse(candidate.slice(startIdx, endIdx + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function discoverBoutiquesByHashtag(params: {
  hashtag: string;
  city?: string;
  category?: string;
  count?: number;
}): Promise<{ candidates: DiscoveryCandidate[]; sources: DiscoverySource[]; summary: string }> {
  const ai = getAiClient();
  const normalizedTag = normalizeHashtag(params.hashtag) || '#turkiyebutik';
  const cityText = params.city?.trim() || 'Türkiye geneli';
  const categoryText = params.category?.trim() || 'kadın giyim / butik';
  const requestedCount = Math.min(Math.max(Number(params.count) || 8, 3), 15);

  const prompt = `Türkiye'de Instagram'da "${normalizedTag}" hashtag'i veya benzeri etiketlerle paylaşım yapan gerçek, aktif ${categoryText} butik işletmelerini web araması ile araştır. Hedef şehir/bölge: ${cityText}.

Toplam ${requestedCount} kadar gerçek butik işletmesi bulmaya çalış. Her işletme için yalnızca web sonuçlarında gerçekten gördüğün kamuya açık bilgileri yaz:
- İşletme adı
- Instagram kullanıcı adı (ör. @ornekbutik) — bulamadıysan boş bırak
- Kamuya açık iş e-posta adresi (ör. info@..., iletisim@..., @gmail.com) — ASLA e-posta uydurma, tahmin etme; webde açıkça yoksa boş string "" bırak!
- E-posta kaynağı (e-postayı gördüğün web sitesi veya sayfa URL'i; yoksa boş)
- Şehir
- Kategori (Kadın Giyim, Tesettür, Aksesuar, Erkek Giyim, Karma Butik vb.)
- Web sitesi URL'i (varsa)
- Telefon numarası (webde açıkça varsa, yoksa boş)
- Kısa Türkçe not (ne sattığı / neden Butik360 için uygun olduğu)

Yanıtını SADECE geçerli bir JSON dizisi olarak ver, başka açıklama ekleme:
[
  {
    "businessName": "string",
    "instagramHandle": "string",
    "email": "string",
    "emailSource": "string",
    "city": "string",
    "category": "string",
    "website": "string",
    "phone": "string",
    "notes": "string"
  }
]`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const outputText = interaction.output_text ?? '';
  const sources = extractCitations(interaction.steps);
  const rawItems = extractJsonArray(outputText);

  const candidates: DiscoveryCandidate[] = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const businessName = String(item.businessName ?? '').trim();
      const rawEmail = String(item.email ?? '').trim().toLowerCase();
      const emailQuality = classifyEmailQuality(rawEmail);
      return {
        businessName,
        instagramHandle: normalizeInstagramHandle(String(item.instagramHandle ?? '')),
        email: emailQuality === 'missing' ? '' : rawEmail,
        emailQuality,
        emailSource: String(item.emailSource ?? '').trim(),
        city: String(item.city ?? params.city ?? '').trim(),
        category: String(item.category ?? params.category ?? 'Butik Giyim').trim(),
        website: String(item.website ?? '').trim(),
        phone: String(item.phone ?? '').trim(),
        sourceHashtag: normalizedTag,
        notes: String(item.notes ?? '').trim(),
      };
    })
    .filter((c) => c.businessName.length > 0);

  const withEmailCount = candidates.filter((c) => c.emailQuality !== 'missing').length;
  const summary =
    candidates.length > 0
      ? `${candidates.length} aday bulundu, ${withEmailCount} tanesinde doğrulanmış/açık e-posta bilgisi yer alıyor.`
      : 'Bu hashtag için uygun kamuya açık işletme sonucu döndürülemedi. Farklı bir şehir veya hashtag deneyin.';

  return { candidates, sources, summary };
}

export async function generatePersonalizedDraft(params: {
  lead: Pick<BoutiqueLead, 'businessName' | 'instagramHandle' | 'city' | 'category' | 'notes'>;
  preferences: SenderPreferences;
  mode: 'outreach' | 'reply';
  incomingMessage?: string;
}): Promise<{ subject: string; body: string }> {
  const ai = getAiClient();

  const prompt =
    params.mode === 'outreach'
      ? `Aşağıdaki Türk butik işletmesi için Butik360 (butiklerin sipariş ve müşteri takibini kolaylaştıran web platformu) adına doğal, samimi, spam gibi durmayan kısa bir Türkçe tanıtım e-postası yaz.

İşletme Adı: ${params.lead.businessName}
Instagram: ${params.lead.instagramHandle || 'belirtilmedi'}
Şehir: ${params.lead.city || 'Türkiye'}
Kategori: ${params.lead.category || 'Butik Giyim'}
Notlar: ${params.lead.notes || '-'}

Gönderen: ${params.preferences.senderName} (${params.preferences.companyName})
Web Sitesi: ${params.preferences.websiteUrl}
İmza: ${params.preferences.signature}

Kurallar:
- Doğal, saygılı, profesyonel Türkçe kullan.
- En fazla 4 kısa paragraf olsun.
- Yapay süslemelerden kaçın, somut faydaya (DM/WhatsApp siparişlerini tek panelde toplama, müşteri geçmişi, kargo takibi) odaklan.
- Sadece JSON döndür: { "subject": "...", "body": "..." }`
      : `Aşağıdaki müşteri yanıtına Butik360 adına nazik, çözüm odaklı, kısa bir Türkçe yanıt taslağı yaz.

İşletme Adı: ${params.lead.businessName}
Gelen Mesaj: ${params.incomingMessage || ''}
Gönderen: ${params.preferences.senderName} (${params.preferences.companyName})
Web Sitesi: ${params.preferences.websiteUrl}
İmza: ${params.preferences.signature}

Sadece JSON döndür: { "subject": "...", "body": "..." }`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          subject: { type: 'string' },
          body: { type: 'string' },
        },
        required: ['subject', 'body'],
      },
    },
    store: false,
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    subject?: string;
    body?: string;
  };
  return {
    subject: String(parsed.subject ?? '').trim(),
    body: String(parsed.body ?? '').trim(),
  };
}
