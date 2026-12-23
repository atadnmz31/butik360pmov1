import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';
import type { ConnectionStatus, CustomerReply } from '../src/types';
import { isGeminiConfigured } from './gemini';
import { createId } from './store';

function maskEmail(email?: string): string | undefined {
  if (!email) return undefined;
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 1) return trimmed ? '***' : undefined;
  const name = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  return `${name.slice(0, 2)}***${domain}`;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;
  const configured = Boolean(host && user && pass);
  return { host, port, secure, user, pass, from, configured };
}

function getImapConfig() {
  const host = process.env.IMAP_HOST?.trim();
  const port = Number(process.env.IMAP_PORT || 993);
  const secure =
    process.env.IMAP_SECURE !== undefined
      ? process.env.IMAP_SECURE === 'true'
      : port === 993;
  const user = process.env.IMAP_USER?.trim();
  const pass = process.env.IMAP_PASS?.trim();
  const configured = Boolean(host && user && pass);
  return { host, port, secure, user, pass, configured };
}

export function getConnectionStatus(): ConnectionStatus {
  const smtp = getSmtpConfig();
  const imap = getImapConfig();
  return {
    smtpConfigured: smtp.configured,
    smtpHost: smtp.configured ? smtp.host : undefined,
    smtpUserMasked: smtp.configured ? maskEmail(smtp.user) : undefined,
    imapConfigured: imap.configured,
    imapHost: imap.configured ? imap.host : undefined,
    imapUserMasked: imap.configured ? maskEmail(imap.user) : undefined,
    geminiConfigured: isGeminiConfigured(),
  };
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      message: 'SMTP ortam değişkenleri (SMTP_HOST, SMTP_USER, SMTP_PASS) henüz tanımlanmamış.',
    };
  }
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 10000,
  });
  await transporter.verify();
  return { ok: true, message: `SMTP bağlantısı başarılı (${cfg.host}:${cfg.port}).` };
}

export async function sendSmtpEmail(params: {
  to: string;
  subject: string;
  text: string;
  senderName?: string;
  replyTo?: string;
}): Promise<{ messageId: string }> {
  const cfg = getSmtpConfig();
  if (!cfg.configured || !cfg.from) {
    throw new Error('SMTP sunucusu yapılandırılmamış.');
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15000,
  });

  const displayName = (params.senderName || 'Butik360').replace(/["\r\n]/g, '');
  const fromAddress = cfg.from.includes('<') ? cfg.from : `"${displayName}" <${cfg.from}>`;

  const info = await transporter.sendMail({
    from: fromAddress,
    to: params.to,
    replyTo: params.replyTo || undefined,
    subject: params.subject,
    text: params.text,
  });

  return { messageId: info.messageId || '' };
}

export async function syncImapReplies(params: {
  knownEmails: Set<string>;
  existingUids: Set<string>;
  leadNameByEmail: Map<string, { leadId: string; businessName: string }>;
  onlyKnown?: boolean;
}): Promise<{ newReplies: CustomerReply[]; scannedCount: number }> {
  const cfg = getImapConfig();
  if (!cfg.configured || !cfg.host || !cfg.user || !cfg.pass) {
    throw new Error(
      'IMAP ortam değişkenleri (IMAP_HOST, IMAP_USER, IMAP_PASS) henüz tanımlanmamış.'
    );
  }

  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false,
  });

  const newReplies: CustomerReply[] = [];
  let scannedCount = 0;

  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    const status = await client.status('INBOX', { messages: true });
    const total = status && typeof status === 'object' ? (status.messages ?? 0) : 0;
    if (total === 0) {
      return { newReplies: [], scannedCount: 0 };
    }
    const startSeq = Math.max(1, total - 39);
    for await (const msg of client.fetch(`${startSeq}:*`, {
      uid: true,
      envelope: true,
      source: true,
      internalDate: true,
    })) {
      scannedCount += 1;
      const uidStr = String(msg.uid);
      if (params.existingUids.has(uidStr)) continue;

      const parsed = await simpleParser(msg.source as Buffer);
      const fromAddr = parsed.from?.value?.[0]?.address?.toLowerCase().trim() || '';
      if (!fromAddr) continue;

      const matchedLead = params.leadNameByEmail.get(fromAddr);
      if (params.onlyKnown && params.knownEmails.size > 0 && !matchedLead) {
        continue;
      }

      const bodyText = (parsed.text || '').trim().slice(0, 6000);
      newReplies.push({
        id: createId('rep'),
        leadId: matchedLead?.leadId,
        businessName:
          matchedLead?.businessName ||
          parsed.from?.value?.[0]?.name ||
          fromAddr.split('@')[0],
        fromEmail: fromAddr,
        subject: (parsed.subject || '(Konusuz)').trim(),
        body: bodyText || '(Metin içeriği bulunamadı)',
        receivedAt: (parsed.date || new Date()).toISOString(),
        sentiment: 'unclassified',
        isRead: false,
        source: 'imap',
        imapUid: uidStr,
      });
    }
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }

  return { newReplies, scannedCount };
}
