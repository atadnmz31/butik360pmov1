import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AppDatabase,
  BoutiqueLead,
  CustomerReply,
  EmailTemplate,
  LeadStatus,
  ReplySentiment,
  SavedHashtag,
  SentEmailLog,
} from './src/types';
import {
  classifyEmailQuality,
  isValidEmail,
  normalizeHashtag,
  normalizeInstagramHandle,
} from './src/utils/template';
import {
  getConnectionStatus,
  sendSmtpEmail,
  syncImapReplies,
  verifySmtpConnection,
} from './server/email';
import { discoverBoutiquesByHashtag, generatePersonalizedDraft } from './server/gemini';
import { createId, loadDb, saveDb } from './server/store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

function cleanStr(val: unknown, maxLen = 500): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function getTodaySentCount(sentLogs: SentEmailLog[]): number {
  const today = new Date().toISOString().slice(0, 10);
  return sentLogs.filter(
    (log) => log.sentAt.slice(0, 10) === today && log.deliveryStatus === 'sent'
  ).length;
}

const VALID_LEAD_STATUSES: LeadStatus[] = [
  'new',
  'queued',
  'sent',
  'replied',
  'not_interested',
];
const VALID_SENTIMENTS: ReplySentiment[] = [
  'interested',
  'info_requested',
  'later',
  'not_interested',
  'unclassified',
];

// Bootstrap entire workspace state
app.get('/api/bootstrap', (_req: Request, res: Response) => {
  const db = loadDb();
  res.json({
    ...db,
    connectionStatus: getConnectionStatus(),
  });
});

// Email connection diagnostics (masked, no secrets returned)
app.get('/api/email/status', (_req: Request, res: Response) => {
  res.json(getConnectionStatus());
});

app.post('/api/email/verify', async (_req: Request, res: Response) => {
  try {
    const result = await verifySmtpConnection();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'SMTP bağlantısı doğrulanamadı.';
    res.status(502).json({ ok: false, message });
  }
});

// Real Gemini + Google Search boutique discovery by Instagram hashtag
app.post('/api/discover', async (req: Request, res: Response) => {
  try {
    const hashtag = cleanStr(req.body?.hashtag, 80);
    if (!hashtag) {
      res.status(400).json({ error: 'Lütfen bir hashtag girin.' });
      return;
    }
    const city = cleanStr(req.body?.city, 80);
    const category = cleanStr(req.body?.category, 80);
    const count = Number(req.body?.count) || 8;

    const result = await discoverBoutiquesByHashtag({
      hashtag,
      city,
      category,
      count,
    });

    // Update hashtag stats if saved
    const db = loadDb();
    const normTag = normalizeHashtag(hashtag);
    const existingTag = db.hashtags.find((h) => normalizeHashtag(h.tag) === normTag);
    if (existingTag) {
      existingTag.lastSearchedAt = new Date().toISOString();
      existingTag.foundCount += result.candidates.length;
      saveDb(db);
    }

    res.json(result);
  } catch (err) {
    console.error('Keşif hatası:', err);
    const message = err instanceof Error ? err.message : 'İşletme araştırması sırasında hata oluştu.';
    res.status(502).json({ error: message });
  }
});

// AI-personalized outreach / reply draft
app.post('/api/draft', async (req: Request, res: Response) => {
  try {
    const db = loadDb();
    const leadId = cleanStr(req.body?.leadId, 100);
    const mode = req.body?.mode === 'reply' ? 'reply' : 'outreach';
    const incomingMessage = cleanStr(req.body?.incomingMessage, 4000);
    const lead = db.leads.find((l) => l.id === leadId) || {
      businessName: cleanStr(req.body?.businessName, 160) || 'Değerli Butik Ekibi',
      instagramHandle: cleanStr(req.body?.instagramHandle, 120),
      city: cleanStr(req.body?.city, 80),
      category: cleanStr(req.body?.category, 80),
      notes: cleanStr(req.body?.notes, 400),
    };

    const draft = await generatePersonalizedDraft({
      lead,
      preferences: db.preferences,
      mode,
      incomingMessage,
    });
    res.json(draft);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Taslak oluşturulamadı.';
    res.status(502).json({ error: message });
  }
});

// Leads CRUD (single or batch)
app.post('/api/leads', (req: Request, res: Response) => {
  const db = loadDb();
  const incomingList = Array.isArray(req.body?.leads) ? req.body.leads : [req.body];
  const added: BoutiqueLead[] = [];
  let skippedDuplicates = 0;

  const existingKeys = new Set<string>();
  for (const l of db.leads) {
    if (l.email) existingKeys.add(`email:${l.email.toLowerCase()}`);
    if (l.instagramHandle) existingKeys.add(`ig:${l.instagramHandle.toLowerCase()}`);
    existingKeys.add(`name:${l.businessName.toLowerCase()}`);
  }

  for (const item of incomingList) {
    if (!item || typeof item !== 'object') continue;
    const businessName = cleanStr(item.businessName, 160);
    if (!businessName) continue;

    const instagramHandle = normalizeInstagramHandle(cleanStr(item.instagramHandle, 120));
    const rawEmail = cleanStr(item.email, 200).toLowerCase();
    const emailQuality = classifyEmailQuality(rawEmail);
    const email = emailQuality === 'missing' ? '' : rawEmail;

    const dupKeyEmail = email ? `email:${email}` : '';
    const dupKeyIg = instagramHandle ? `ig:${instagramHandle.toLowerCase()}` : '';
    const dupKeyName = `name:${businessName.toLowerCase()}`;

    if (
      (dupKeyEmail && existingKeys.has(dupKeyEmail)) ||
      (dupKeyIg && existingKeys.has(dupKeyIg)) ||
      existingKeys.has(dupKeyName)
    ) {
      skippedDuplicates += 1;
      continue;
    }

    const newLead: BoutiqueLead = {
      id: createId('lead'),
      businessName,
      instagramHandle,
      email,
      emailQuality,
      emailSource: cleanStr(item.emailSource, 300) || (email ? 'Manuel eklendi' : ''),
      city: cleanStr(item.city, 80),
      category: cleanStr(item.category, 80) || 'Butik Giyim',
      website: cleanStr(item.website, 300),
      phone: cleanStr(item.phone, 60),
      sourceHashtag: normalizeHashtag(cleanStr(item.sourceHashtag, 80)),
      notes: cleanStr(item.notes, 1000),
      status: VALID_LEAD_STATUSES.includes(item.status) ? item.status : 'new',
      createdAt: new Date().toISOString(),
    };

    db.leads.unshift(newLead);
    added.push(newLead);
    if (dupKeyEmail) existingKeys.add(dupKeyEmail);
    if (dupKeyIg) existingKeys.add(dupKeyIg);
    existingKeys.add(dupKeyName);
  }

  saveDb(db);
  res.status(201).json({ added, skippedDuplicates, leads: db.leads });
});

app.patch('/api/leads/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const lead = db.leads.find((l) => l.id === req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'İşletme bulunamadı.' });
    return;
  }

  if (req.body?.businessName !== undefined) {
    const name = cleanStr(req.body.businessName, 160);
    if (name) lead.businessName = name;
  }
  if (req.body?.instagramHandle !== undefined) {
    lead.instagramHandle = normalizeInstagramHandle(cleanStr(req.body.instagramHandle, 120));
  }
  if (req.body?.email !== undefined) {
    const rawEmail = cleanStr(req.body.email, 200).toLowerCase();
    lead.emailQuality = classifyEmailQuality(rawEmail);
    lead.email = lead.emailQuality === 'missing' ? '' : rawEmail;
  }
  if (req.body?.emailSource !== undefined) {
    lead.emailSource = cleanStr(req.body.emailSource, 300);
  }
  if (req.body?.city !== undefined) lead.city = cleanStr(req.body.city, 80);
  if (req.body?.category !== undefined) lead.category = cleanStr(req.body.category, 80);
  if (req.body?.website !== undefined) lead.website = cleanStr(req.body.website, 300);
  if (req.body?.phone !== undefined) lead.phone = cleanStr(req.body.phone, 60);
  if (req.body?.sourceHashtag !== undefined) {
    lead.sourceHashtag = normalizeHashtag(cleanStr(req.body.sourceHashtag, 80));
  }
  if (req.body?.notes !== undefined) lead.notes = cleanStr(req.body.notes, 1000);
  if (req.body?.status !== undefined && VALID_LEAD_STATUSES.includes(req.body.status)) {
    lead.status = req.body.status;
  }

  saveDb(db);
  res.json({ lead });
});

app.delete('/api/leads/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const idx = db.leads.findIndex((l) => l.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'İşletme bulunamadı.' });
    return;
  }
  db.leads.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

// Send email (real SMTP if configured, or log manual / mailto send)
app.post('/api/send', async (req: Request, res: Response) => {
  const db = loadDb();
  const leadId = cleanStr(req.body?.leadId, 100);
  const toEmail = cleanStr(req.body?.toEmail, 200).toLowerCase();
  const subject = cleanStr(req.body?.subject, 300);
  const body = cleanStr(req.body?.body, 10000);
  const templateId = cleanStr(req.body?.templateId, 100) || undefined;
  const templateName = cleanStr(req.body?.templateName, 160) || 'Özel Mesaj';
  const channel: 'smtp' | 'mailto' | 'manual' =
    req.body?.channel === 'mailto'
      ? 'mailto'
      : req.body?.channel === 'manual'
      ? 'manual'
      : 'smtp';

  if (!isValidEmail(toEmail)) {
    res.status(400).json({ error: 'Geçerli bir alıcı e-posta adresi girin.' });
    return;
  }
  if (!subject || !body) {
    res.status(400).json({ error: 'Konu ve mesaj içeriği boş olamaz.' });
    return;
  }

  const lead = db.leads.find((l) => l.id === leadId);
  const businessName =
    lead?.businessName || cleanStr(req.body?.businessName, 160) || toEmail;

  if (
    channel === 'smtp' &&
    db.preferences.autoStopOnReply &&
    lead?.status === 'replied'
  ) {
    res.status(400).json({
      error: 'Bu işletme daha önce yanıt verdi. Ayarlar gereği otomatik gönderim durduruldu.',
    });
    return;
  }

  if (channel === 'smtp') {
    const conn = getConnectionStatus();
    if (!conn.smtpConfigured) {
      res.status(400).json({
        error:
          'SMTP bağlantısı henüz tanımlanmadı. Render / .env ortam değişkenlerini ekleyin veya "E-Posta İstemcisinde Aç" seçeneğini kullanın.',
      });
      return;
    }

    const todaySent = getTodaySentCount(db.sentLogs);
    if (todaySent >= db.preferences.dailyLimit) {
      res.status(429).json({
        error: `Günlük gönderim limitine ulaşıldı (${db.preferences.dailyLimit}). Ayarlar bölümünden limiti güncelleyebilirsiniz.`,
      });
      return;
    }

    try {
      const sendRes = await sendSmtpEmail({
        to: toEmail,
        subject,
        text: body,
        senderName: db.preferences.senderName,
        replyTo: db.preferences.replyToEmail || undefined,
      });

      const log: SentEmailLog = {
        id: createId('sent'),
        leadId: lead?.id || '',
        businessName,
        toEmail,
        subject,
        body,
        templateId,
        templateName,
        sentAt: new Date().toISOString(),
        channel: 'smtp',
        deliveryStatus: 'sent',
        messageId: sendRes.messageId,
      };
      db.sentLogs.unshift(log);
      if (lead) {
        lead.status = lead.status === 'replied' ? 'replied' : 'sent';
        lead.lastContactedAt = log.sentAt;
      }
      saveDb(db);
      res.status(201).json({ log, lead });
      return;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'SMTP gönderimi başarısız oldu.';
      const failLog: SentEmailLog = {
        id: createId('sent'),
        leadId: lead?.id || '',
        businessName,
        toEmail,
        subject,
        body,
        templateId,
        templateName,
        sentAt: new Date().toISOString(),
        channel: 'smtp',
        deliveryStatus: 'failed',
        errorMessage,
      };
      db.sentLogs.unshift(failLog);
      saveDb(db);
      res.status(502).json({ error: errorMessage, log: failLog });
      return;
    }
  }

  // Manual / Mailto logged send
  const log: SentEmailLog = {
    id: createId('sent'),
    leadId: lead?.id || '',
    businessName,
    toEmail,
    subject,
    body,
    templateId,
    templateName,
    sentAt: new Date().toISOString(),
    channel,
    deliveryStatus: 'logged',
  };
  db.sentLogs.unshift(log);
  if (lead) {
    lead.status = lead.status === 'replied' ? 'replied' : 'sent';
    lead.lastContactedAt = log.sentAt;
  }
  saveDb(db);
  res.status(201).json({ log, lead });
});

// Replies CRUD + IMAP Sync
app.post('/api/replies', (req: Request, res: Response) => {
  const db = loadDb();
  const fromEmail = cleanStr(req.body?.fromEmail, 200).toLowerCase();
  const subject = cleanStr(req.body?.subject, 300) || '(Konusuz)';
  const body = cleanStr(req.body?.body, 8000);
  if (!isValidEmail(fromEmail) || !body) {
    res.status(400).json({ error: 'Geçerli e-posta adresi ve yanıt metni gerekli.' });
    return;
  }

  const matchedLead = db.leads.find(
    (l) => l.email.toLowerCase() === fromEmail || l.id === cleanStr(req.body?.leadId, 100)
  );
  const sentiment: ReplySentiment = VALID_SENTIMENTS.includes(req.body?.sentiment)
    ? req.body.sentiment
    : 'unclassified';

  const reply: CustomerReply = {
    id: createId('rep'),
    leadId: matchedLead?.id,
    businessName:
      cleanStr(req.body?.businessName, 160) ||
      matchedLead?.businessName ||
      fromEmail.split('@')[0],
    fromEmail,
    subject,
    body,
    receivedAt: cleanStr(req.body?.receivedAt, 60) || new Date().toISOString(),
    sentiment,
    isRead: false,
    source: 'manual',
    notes: cleanStr(req.body?.notes, 1000),
  };

  db.replies.unshift(reply);
  if (matchedLead) {
    matchedLead.status = sentiment === 'not_interested' ? 'not_interested' : 'replied';
  }
  saveDb(db);
  res.status(201).json({ reply, lead: matchedLead });
});

app.patch('/api/replies/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const reply = db.replies.find((r) => r.id === req.params.id);
  if (!reply) {
    res.status(404).json({ error: 'Yanıt kaydı bulunamadı.' });
    return;
  }

  if (req.body?.sentiment !== undefined && VALID_SENTIMENTS.includes(req.body.sentiment)) {
    reply.sentiment = req.body.sentiment;
    if (reply.leadId) {
      const lead = db.leads.find((l) => l.id === reply.leadId);
      if (lead) {
        lead.status =
          reply.sentiment === 'not_interested' ? 'not_interested' : 'replied';
      }
    }
  }
  if (typeof req.body?.isRead === 'boolean') reply.isRead = req.body.isRead;
  if (req.body?.notes !== undefined) reply.notes = cleanStr(req.body.notes, 1000);

  saveDb(db);
  res.json({ reply });
});

app.delete('/api/replies/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const idx = db.replies.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Yanıt bulunamadı.' });
    return;
  }
  db.replies.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/replies/sync', async (req: Request, res: Response) => {
  try {
    const db = loadDb();
    const onlyKnown = req.body?.onlyKnown !== false;
    const knownEmails = new Set<string>();
    const leadNameByEmail = new Map<string, { leadId: string; businessName: string }>();

    for (const l of db.leads) {
      if (l.email) {
        const lower = l.email.toLowerCase();
        knownEmails.add(lower);
        leadNameByEmail.set(lower, { leadId: l.id, businessName: l.businessName });
      }
    }
    for (const s of db.sentLogs) {
      if (s.toEmail) {
        const lower = s.toEmail.toLowerCase();
        knownEmails.add(lower);
        if (!leadNameByEmail.has(lower)) {
          leadNameByEmail.set(lower, { leadId: s.leadId, businessName: s.businessName });
        }
      }
    }

    const existingUids = new Set(
      db.replies.map((r) => r.imapUid).filter((u): u is string => Boolean(u))
    );

    const { newReplies, scannedCount } = await syncImapReplies({
      knownEmails,
      existingUids,
      leadNameByEmail,
      onlyKnown,
    });

    if (newReplies.length > 0) {
      db.replies = [...newReplies, ...db.replies].sort(
        (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
      );
      for (const r of newReplies) {
        if (r.leadId) {
          const lead = db.leads.find((l) => l.id === r.leadId);
          if (lead) lead.status = 'replied';
        }
      }
      saveDb(db);
    }

    res.json({
      addedCount: newReplies.length,
      scannedCount,
      replies: db.replies,
      leads: db.leads,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'IMAP senkronizasyonu başarısız.';
    res.status(502).json({ error: message });
  }
});

// Templates CRUD
app.post('/api/templates', (req: Request, res: Response) => {
  const db = loadDb();
  const name = cleanStr(req.body?.name, 120);
  const subject = cleanStr(req.body?.subject, 300);
  const body = cleanStr(req.body?.body, 10000);
  if (!name || !subject || !body) {
    res.status(400).json({ error: 'Şablon adı, konu ve içerik gerekli.' });
    return;
  }

  const isDefault = Boolean(req.body?.isDefault);
  if (isDefault) {
    db.templates.forEach((t) => {
      t.isDefault = false;
    });
  }

  const template: EmailTemplate = {
    id: createId('tpl'),
    name,
    subject,
    body,
    isDefault,
    updatedAt: new Date().toISOString(),
  };
  db.templates.push(template);
  saveDb(db);
  res.status(201).json({ template, templates: db.templates });
});

app.patch('/api/templates/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const template = db.templates.find((t) => t.id === req.params.id);
  if (!template) {
    res.status(404).json({ error: 'Şablon bulunamadı.' });
    return;
  }

  if (req.body?.name !== undefined) {
    const name = cleanStr(req.body.name, 120);
    if (name) template.name = name;
  }
  if (req.body?.subject !== undefined) template.subject = cleanStr(req.body.subject, 300);
  if (req.body?.body !== undefined) template.body = cleanStr(req.body.body, 10000);
  if (req.body?.isDefault === true) {
    db.templates.forEach((t) => {
      t.isDefault = t.id === template.id;
    });
  }
  template.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ template, templates: db.templates });
});

app.delete('/api/templates/:id', (req: Request, res: Response) => {
  const db = loadDb();
  if (db.templates.length <= 1) {
    res.status(400).json({ error: 'En az bir mesaj modeli kalmalıdır.' });
    return;
  }
  const idx = db.templates.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Şablon bulunamadı.' });
    return;
  }
  const removedDefault = db.templates[idx].isDefault;
  db.templates.splice(idx, 1);
  if (removedDefault && db.templates.length > 0) {
    db.templates[0].isDefault = true;
  }
  saveDb(db);
  res.json({ templates: db.templates });
});

// Hashtags CRUD
app.post('/api/hashtags', (req: Request, res: Response) => {
  const db = loadDb();
  const tag = normalizeHashtag(cleanStr(req.body?.tag, 80));
  if (!tag) {
    res.status(400).json({ error: 'Geçerli bir hashtag girin.' });
    return;
  }
  if (db.hashtags.some((h) => normalizeHashtag(h.tag) === tag)) {
    res.status(409).json({ error: 'Bu hashtag zaten listede kayıtlı.' });
    return;
  }

  const hashtag: SavedHashtag = {
    id: createId('tag'),
    tag,
    cityHint: cleanStr(req.body?.cityHint, 80) || 'Türkiye Geneli',
    active: true,
    foundCount: 0,
  };
  db.hashtags.push(hashtag);
  saveDb(db);
  res.status(201).json({ hashtag, hashtags: db.hashtags });
});

app.patch('/api/hashtags/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const hashtag = db.hashtags.find((h) => h.id === req.params.id);
  if (!hashtag) {
    res.status(404).json({ error: 'Hashtag bulunamadı.' });
    return;
  }
  if (typeof req.body?.active === 'boolean') hashtag.active = req.body.active;
  if (req.body?.cityHint !== undefined) {
    hashtag.cityHint = cleanStr(req.body.cityHint, 80);
  }
  saveDb(db);
  res.json({ hashtag, hashtags: db.hashtags });
});

app.delete('/api/hashtags/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const idx = db.hashtags.findIndex((h) => h.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Hashtag bulunamadı.' });
    return;
  }
  db.hashtags.splice(idx, 1);
  saveDb(db);
  res.json({ hashtags: db.hashtags });
});

// Sender preferences
app.patch('/api/preferences', (req: Request, res: Response) => {
  const db = loadDb();
  const body = req.body ?? {};
  if (body.senderName !== undefined) db.preferences.senderName = cleanStr(body.senderName, 120);
  if (body.companyName !== undefined) db.preferences.companyName = cleanStr(body.companyName, 120);
  if (body.websiteUrl !== undefined) db.preferences.websiteUrl = cleanStr(body.websiteUrl, 300);
  if (body.replyToEmail !== undefined) {
    db.preferences.replyToEmail = cleanStr(body.replyToEmail, 200);
  }
  if (body.phone !== undefined) db.preferences.phone = cleanStr(body.phone, 60);
  if (body.signature !== undefined) db.preferences.signature = cleanStr(body.signature, 1500);
  if (body.dailyLimit !== undefined) {
    db.preferences.dailyLimit = Math.min(Math.max(Number(body.dailyLimit) || 25, 1), 500);
  }
  if (body.sendDelaySeconds !== undefined) {
    db.preferences.sendDelaySeconds = Math.min(
      Math.max(Number(body.sendDelaySeconds) || 5, 1),
      300
    );
  }
  if (typeof body.autoStopOnReply === 'boolean') {
    db.preferences.autoStopOnReply = body.autoStopOnReply;
  }
  saveDb(db);
  res.json({ preferences: db.preferences });
});

// JSON Backup / Restore (especially useful on Render free tier)
app.get('/api/backup', (_req: Request, res: Response) => {
  const db = loadDb();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="butik360mby-yedek-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(JSON.stringify(db, null, 2));
});

app.post('/api/backup/restore', (req: Request, res: Response) => {
  const payload = req.body as Partial<AppDatabase>;
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.leads)) {
    res.status(400).json({ error: 'Geçerli bir BUTİK360MBY yedek dosyası seçin.' });
    return;
  }
  const current = loadDb();
  const nextDb: AppDatabase = {
    leads: payload.leads,
    sentLogs: Array.isArray(payload.sentLogs) ? payload.sentLogs : current.sentLogs,
    replies: Array.isArray(payload.replies) ? payload.replies : current.replies,
    templates:
      Array.isArray(payload.templates) && payload.templates.length > 0
        ? payload.templates
        : current.templates,
    hashtags:
      Array.isArray(payload.hashtags) && payload.hashtags.length > 0
        ? payload.hashtags
        : current.hashtags,
    preferences: {
      ...current.preferences,
      ...(payload.preferences ?? {}),
    },
  };
  saveDb(nextDb);
  res.json({ ...nextDb, connectionStatus: getConnectionStatus() });
});

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Support running from both source (server.ts) and bundled dist-server/server.mjs
    const candidateDist1 = path.resolve(__dirname, 'dist');
    const candidateDist2 = path.resolve(__dirname, '..', 'dist');
    const distDir = fs.existsSync(candidateDist1) ? candidateDist1 : candidateDist2;

    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BUTİK360MBY sunucusu çalışıyor: http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});
