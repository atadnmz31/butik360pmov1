import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AppDatabase,
  EmailTemplate,
  SavedHashtag,
  SenderPreferences,
} from '../src/types';

function resolveDataFilePath(): string {
  const envPath = process.env.DATA_FILE_PATH?.trim();
  if (envPath) {
    const resolved = path.resolve(envPath);
    if (!resolved.endsWith('.json')) {
      throw new Error('DATA_FILE_PATH bir .json dosyası olmalıdır.');
    }
    return resolved;
  }
  const baseDir = path.resolve(process.cwd(), 'data');
  const target = path.resolve(baseDir, 'butik360mby.json');
  if (!target.startsWith(baseDir + path.sep)) {
    throw new Error('Geçersiz veri dosya yolu.');
  }
  return target;
}

const DEFAULT_TEMPLATES: EmailTemplate[] = [
  {
    id: 'tpl-tanitim',
    name: 'Butik360 İlk Tanıtım',
    subject: '{isletme_adi} için sipariş ve müşteri takibini kolaylaştırma önerisi',
    body: `Merhaba {isletme_adi} ekibi,

Instagram'daki {instagram} paylaşımlarınızı inceledik. {sehir} ve çevresindeki {kategori} koleksiyonlarınız gerçekten özenli görünüyor.

Butiklerin DM, WhatsApp ve telefon üzerinden gelen siparişleri tek ekranda toplamasını, müşteri geçmişini ve kargo süreçlerini düzenli takip etmesini sağlayan Butik360 platformunu geliştirdik.

Kısa bir özet paylaşmak veya ücretsiz deneme hesabı açmak istersek nasıl ilerleyebiliriz? Uygun olduğunuzda bu e-postayı yanıtlamanız yeterli.

Detaylı bilgi: {site_linki}

İyi çalışmalar dileriz,
{imza}`,
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl-takip',
    name: 'Kısa Hatırlatma',
    subject: '{isletme_adi} — Butik360 hakkında kısa hatırlatma',
    body: `Merhaba {isletme_adi},

Geçtiğimiz günlerde sipariş ve müşteri takibini tek panelde yönetmek için geliştirdiğimiz Butik360 hakkında kısa bir mesaj paylaşmıştık.

Yoğunluğunuz arasında gözden kaçmış olabilir diye tekrar yazmak istedik. İsterseniz 5 dakikalık kısa bir tanıtımla sistemin mağazanızda nasıl işleyeceğini gösterebiliriz.

İyi çalışmalar,
{imza}`,
    isDefault: false,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl-ozellik',
    name: 'Sipariş Yoğunluğu Odaklı',
    subject: '{isletme_adi} için DM siparişlerini düzene sokan pratik çözüm',
    body: `Merhaba {isletme_adi} ekibi,

Aktif büyüyen butiklerde Instagram ve WhatsApp mesajları arttıkça sipariş kaçırma veya müşteri bilgilerini kaybetme riski de büyüyor.

Butik360 ile:
• Gelen tüm siparişleri ve ödeme durumlarını tek listede görebilir,
• Müşterilerin önceki alışverişlerini anında hatırlayabilir,
• Günlük kargo ve hazırlık sürecini düzenli takip edebilirsiniz.

Kendi mağazanızda denemek isterseniz bize yanıt vermeniz yeterli: {site_linki}

Saygılarımızla,
{imza}`,
    isDefault: false,
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_HASHTAGS: SavedHashtag[] = [
  { id: 'tag-1', tag: '#istanbulbutik', cityHint: 'İstanbul', active: true, foundCount: 0 },
  { id: 'tag-2', tag: '#kadınbutik', cityHint: 'Türkiye Geneli', active: true, foundCount: 0 },
  { id: 'tag-3', tag: '#izmirbutik', cityHint: 'İzmir', active: true, foundCount: 0 },
  { id: 'tag-4', tag: '#bursabutik', cityHint: 'Bursa', active: true, foundCount: 0 },
  { id: 'tag-5', tag: '#ankarabutik', cityHint: 'Ankara', active: true, foundCount: 0 },
  { id: 'tag-6', tag: '#onlinebutik', cityHint: 'Türkiye Geneli', active: true, foundCount: 0 },
  { id: 'tag-7', tag: '#tesettürbutik', cityHint: 'Türkiye Geneli', active: true, foundCount: 0 },
  { id: 'tag-8', tag: '#antalyabutik', cityHint: 'Antalya', active: false, foundCount: 0 },
];

const DEFAULT_PREFERENCES: SenderPreferences = {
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

function createInitialDb(): AppDatabase {
  return {
    leads: [],
    sentLogs: [],
    replies: [],
    templates: DEFAULT_TEMPLATES,
    hashtags: DEFAULT_HASHTAGS,
    preferences: DEFAULT_PREFERENCES,
  };
}

let cachedDb: AppDatabase | null = null;

function ensureDirExists(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadDb(): AppDatabase {
  if (cachedDb) return cachedDb;
  const filePath = resolveDataFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      cachedDb = {
        leads: Array.isArray(parsed.leads) ? parsed.leads : [],
        sentLogs: Array.isArray(parsed.sentLogs) ? parsed.sentLogs : [],
        replies: Array.isArray(parsed.replies) ? parsed.replies : [],
        templates:
          Array.isArray(parsed.templates) && parsed.templates.length > 0
            ? parsed.templates
            : DEFAULT_TEMPLATES,
        hashtags:
          Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
            ? parsed.hashtags
            : createInitialDb().hashtags,
        preferences: {
          ...DEFAULT_PREFERENCES,
          ...(parsed.preferences ?? {}),
        },
      };
      return cachedDb;
    }
  } catch (err) {
    console.error('Veri dosyası okunamadı, yeni veri başlatılıyor:', err);
  }
  cachedDb = createInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: AppDatabase): void {
  const filePath = resolveDataFilePath();
  ensureDirExists(filePath);
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
  cachedDb = db;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}
