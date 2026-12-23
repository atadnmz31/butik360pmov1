import type { BoutiqueLead, EmailQuality, EmailTemplate, SenderPreferences } from '../types';

export function normalizeInstagramHandle(value: string): string {
  const cleaned = value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '').replace(/^@+/, '');
  return cleaned ? `@${cleaned}` : '';
}

export function normalizeHashtag(value: string): string {
  const cleaned = value.trim().replace(/^#+/, '').replace(/\s+/g, '');
  return cleaned ? `#${cleaned.toLocaleLowerCase('tr-TR')}` : '';
}

const GENERIC_FREE_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com',
  'icloud.com',
  'yandex.com',
  'mail.com',
  'live.com',
  'hotmail.com.tr',
  'gmail.com.tr',
]);

export function classifyEmailQuality(email: string): EmailQuality {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return 'missing';
  }
  const domain = trimmed.split('@')[1] || '';
  if (GENERIC_FREE_DOMAINS.has(domain)) {
    return 'medium';
  }
  return 'high';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatSafeUrl(url: string): string {
  if (!url) return '';
  return url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
}

export function renderEmailTemplate(
  template: Pick<EmailTemplate, 'subject' | 'body'>,
  lead: Pick<BoutiqueLead, 'businessName' | 'instagramHandle' | 'city' | 'category'>,
  preferences: SenderPreferences
): { subject: string; body: string } {
  const vars: Record<string, string> = {
    '{isletme_adi}': lead.businessName || 'Değerli Butik Ekibi',
    '{instagram}': lead.instagramHandle || '',
    '{sehir}': lead.city || 'Türkiye',
    '{kategori}': lead.category || 'Butik Giyim',
    '{gonderen_adi}': preferences.senderName || 'Butik360 Ekibi',
    '{firma_adi}': preferences.companyName || 'Butik360',
    '{site_linki}': preferences.websiteUrl || 'https://butik360.com',
    '{telefon}': preferences.phone || '',
    '{imza}': preferences.signature || '',
  };

  let subject = template.subject;
  let body = template.body;

  for (const [key, val] of Object.entries(vars)) {
    subject = subject.split(key).join(val);
    body = body.split(key).join(val);
  }

  return { subject, body };
}

export function formatDateTimeTR(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDateTR(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export const EMAIL_QUALITY_LABELS: Record<EmailQuality, string> = {
  high: 'Yüksek',
  medium: 'Orta',
  missing: 'Eksik',
};

export const LEAD_STATUS_LABELS: Record<BoutiqueLead['status'], string> = {
  new: 'Yeni',
  queued: 'Sırada',
  sent: 'Gönderildi',
  replied: 'Yanıtladı',
  not_interested: 'İlgilenmiyor',
};

export const REPLY_SENTIMENT_LABELS: Record<
  'interested' | 'info_requested' | 'later' | 'not_interested' | 'unclassified',
  string
> = {
  interested: 'İlgili',
  info_requested: 'Bilgi İstedi',
  later: 'Sonra Bakalım',
  not_interested: 'İlgilenmiyor',
  unclassified: 'Değerlendirilmedi',
};

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
